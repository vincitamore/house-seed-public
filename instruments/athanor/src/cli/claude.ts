/**
 * Claude CLI Wrapper
 *
 * Spawns `claude -p` as a subprocess for headless orchestration.
 * Uses subscription billing (no ANTHROPIC_API_KEY env var).
 *
 * Moved from spike/lib/claude-cli.ts — validated in Phase 0.5 spikes.
 */

import { spawn } from "child_process";

/**
 * Pinned model ids for pipeline work. The bare "opus" alias — and an unset
 * --model, which inherits the operator's interactive CLI default — both float
 * with the environment; autonomous pipelines must spend a known, chosen quota,
 * never the operator's premium interactive model.
 *
 * Two tiers by trigger (ratified 2026-07-02): operator-directed pipelines run
 * Opus; Mercury dream pipelines run Sonnet 5 — capable enough for autonomous
 * maintenance/analysis at a fraction of the quota cost.
 */
export const PIPELINE_MODEL_ID = "claude-opus-4-8";
export const DREAM_PIPELINE_MODEL_ID = "claude-sonnet-5";

/** Resolve a model choice to an explicit id ("opus" / "inherit" / unset → pinned id). */
function resolveModelId(model?: string): string {
  if (!model || model === "opus" || model === "inherit") return PIPELINE_MODEL_ID;
  return model;
}

/**
 * Trigger-aware model resolution for pipeline agents: the "opus" default
 * resolves to the dream tier when the pipeline was triggered by Mercury,
 * to the operator tier otherwise. An explicit non-alias id passes through.
 */
export function pipelineModelFor(
  model: string | undefined,
  triggeredBy?: "operator" | "mercury-dream",
): string {
  const alias = !model || model === "inherit" ? "opus" : model;
  if (alias === "opus") {
    return triggeredBy === "mercury-dream" ? DREAM_PIPELINE_MODEL_ID : PIPELINE_MODEL_ID;
  }
  return alias;
}

/** Custom agent definition (passed via --agents flag) */
export interface AgentDefinition {
  /** When Claude should delegate to this agent */
  description: string;
  /** System prompt for the agent */
  prompt: string;
  /** Tools the agent can use */
  tools?: string[];
  /** Model for the subagent: a pinned model id, or 'sonnet' | 'opus' | 'haiku' | 'inherit' */
  model?: string;
  /** Permission mode */
  permissionMode?: "default" | "acceptEdits" | "bypassPermissions" | "plan";
  /** Max turns before stopping */
  maxTurns?: number;
}

export interface ClaudeOptions {
  /** Resume a previous session by ID */
  resume?: string;
  /** Continue the most recent session */
  continue?: boolean;
  /** Tools to auto-approve */
  allowedTools?: string[];
  /** Append to system prompt (keeps Claude Code defaults) */
  appendSystemPrompt?: string;
  /** Replace system prompt entirely */
  systemPrompt?: string;
  /** Working directory for the Claude process */
  cwd?: string;
  /** Timeout in ms (default: 120_000) */
  timeout?: number;
  /** Model override for the main session */
  model?: string;
  /** Max turns before stopping */
  maxTurns?: number;
  /** Custom agent definitions (passed via --agents flag) */
  agents?: Record<string, AgentDefinition>;
  /** Tools to explicitly disallow */
  disallowedTools?: string[];
  /** Permission mode for the main session */
  permissionMode?: string;
}

export interface ClaudeResult {
  result: string;
  session_id: string;
  is_error: boolean;
  cost_usd?: number;
  duration_ms?: number;
  duration_api_ms?: number;
  num_turns?: number;
  usage?: {
    input_tokens: number;
    output_tokens: number;
    cache_creation_input_tokens?: number;
    cache_read_input_tokens?: number;
  };
}

export interface StreamEvent {
  type: string;
  subtype?: string;
  session_id?: string;
  result?: string;
  event?: {
    delta?: {
      type?: string;
      text?: string;
    };
  };
  [key: string]: unknown;
}

/**
 * Run a single Claude query via CLI subprocess.
 * Returns structured JSON output.
 */
export async function claudeQuery(
  prompt: string,
  options: ClaudeOptions = {}
): Promise<ClaudeResult> {
  const args = buildArgs(prompt, options, "json");
  const timeout = options.timeout ?? 120_000;

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const errChunks: Buffer[] = [];

    const proc = spawn("claude", args, {
      cwd: options.cwd ?? process.cwd(),
      env: sanitizeEnv(),
      stdio: ["pipe", "pipe", "pipe"],
      timeout,
      windowsHide: true,
    });

    proc.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
    proc.stderr.on("data", (chunk: Buffer) => errChunks.push(chunk));

    proc.on("close", (code, signal) => {
      const stdout = Buffer.concat(chunks).toString("utf-8").trim();
      const stderr = Buffer.concat(errChunks).toString("utf-8").trim();

      if (signal) {
        reject(new Error(`claude killed by signal ${signal} (likely timeout). stderr: ${stderr.slice(0, 300)}`));
        return;
      }

      if (code !== 0 && code !== null) {
        reject(new Error(`claude exited with code ${code}: ${stderr || stdout}`));
        return;
      }

      if (!stdout) {
        reject(new Error(`claude produced no output. code=${code}, signal=${signal}, stderr: ${stderr.slice(0, 300)}`));
        return;
      }

      try {
        resolve(JSON.parse(stdout));
      } catch {
        reject(new Error(`Failed to parse JSON output: ${stdout.slice(0, 500)}`));
      }
    });

    proc.on("error", reject);

    // Close stdin immediately (no interactive input)
    proc.stdin.end();
  });
}

/**
 * Run a Claude query with streaming output.
 * Yields NDJSON events as they arrive.
 */
export async function* claudeStream(
  prompt: string,
  options: ClaudeOptions = {}
): AsyncGenerator<StreamEvent> {
  const args = buildArgs(prompt, options, "stream-json");
  args.push("--verbose", "--include-partial-messages");

  const proc = spawn("claude", args, {
    cwd: options.cwd ?? process.cwd(),
    env: sanitizeEnv(),
    stdio: ["pipe", "pipe", "pipe"],
    timeout: options.timeout ?? 300_000,
    windowsHide: true,
  });

  proc.stdin.end();

  let buffer = "";

  const iterator = proc.stdout[Symbol.asyncIterator]();

  try {
    for await (const chunk of { [Symbol.asyncIterator]: () => iterator }) {
      buffer += chunk.toString("utf-8");
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          yield JSON.parse(trimmed);
        } catch {
          // Skip unparseable lines (progress indicators, etc.)
        }
      }
    }

    // Flush remaining buffer
    if (buffer.trim()) {
      try {
        yield JSON.parse(buffer.trim());
      } catch {
        // ignore
      }
    }
  } finally {
    proc.kill();
  }
}

/**
 * Run multiple Claude queries, optionally sequential with delays.
 * Returns results in the same order as prompts.
 */
export async function claudeParallel(
  queries: Array<{ prompt: string; options?: ClaudeOptions }>,
  opts?: { sequential?: boolean; delayMs?: number }
): Promise<ClaudeResult[]> {
  if (opts?.sequential) {
    const results: ClaudeResult[] = [];
    for (const { prompt, options } of queries) {
      results.push(await claudeQuery(prompt, options));
      if (opts.delayMs) await sleep(opts.delayMs);
    }
    return results;
  }
  return Promise.all(
    queries.map(({ prompt, options }) => claudeQuery(prompt, options))
  );
}

/** Async sleep utility — exported for use by engine modules */
export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

// --- Helpers ---

function buildArgs(prompt: string, options: ClaudeOptions, outputFormat: string): string[] {
  const args = ["-p", prompt, "--output-format", outputFormat];

  if (options.resume) args.push("--resume", options.resume);
  if (options.continue) args.push("--continue");
  if (options.allowedTools?.length) args.push("--allowedTools", options.allowedTools.join(","));
  if (options.disallowedTools?.length) args.push("--disallowedTools", options.disallowedTools.join(","));
  if (options.appendSystemPrompt) args.push("--append-system-prompt", options.appendSystemPrompt);
  if (options.systemPrompt) args.push("--system-prompt", options.systemPrompt);
  // Always pass an explicit model: an absent --model would make the pipeline's
  // main session inherit the operator's interactive CLI default model.
  args.push("--model", resolveModelId(options.model));
  if (options.maxTurns) args.push("--max-turns", String(options.maxTurns));
  if (options.permissionMode) args.push("--permission-mode", options.permissionMode);

  // Custom agent definitions — JSON passed via --agents flag
  if (options.agents && Object.keys(options.agents).length > 0) {
    args.push("--agents", JSON.stringify(options.agents));
  }

  return args;
}

/**
 * Sanitize env for claude subprocess spawns:
 * - Remove ANTHROPIC_API_KEY to force subscription billing
 * - Remove CLAUDECODE to prevent "nested session" detection
 *   (Athanor agents are independent subprocesses, not nested sessions)
 */
function sanitizeEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.CLAUDECODE;
  return env;
}

// --- Forge Agent Presets ---

/**
 * Create forge agent definitions for use with --agents flag.
 * All forge agents default to Opus model for deep analytical work.
 */
export function forgeAgents(overrides?: {
  /** A pinned model id, or 'opus' | 'sonnet' | 'haiku' | 'inherit' (aliases resolve to the pinned operator tier). */
  model?: string;
}): Record<string, AgentDefinition> {
  const model = resolveModelId(overrides?.model);
  return {
    "forge-gatherer": {
      description: "Reads source files, compresses into forge handles. Use for reading and summarizing documents.",
      prompt: "You are a forge gatherer. Read source files thoroughly and produce two artifacts: a full detailed analysis (output) and a compressed handle (<500 words). The handle captures the irreducible essence for downstream agents. Always write handle first (survives turn exhaustion), then full output.",
      tools: ["Read", "Write", "Glob", "Grep"],
      model,
    },
    "forge-analyst": {
      description: "Reads handles from prior layers, applies an analytical lens, produces findings and recommendations.",
      prompt: "You are a forge analyst. Read the handles provided and apply your analytical lens. Produce findings with evidence, identify tensions and gaps, and make actionable recommendations. Write both a full analysis (output) and a compressed handle.",
      tools: ["Read", "Write", "Glob", "Grep"],
      model,
    },
    "forge-synthesizer": {
      description: "Reads multiple handles, finds convergence, tension, and emergence. Produces unified synthesis.",
      prompt: "You are a forge synthesizer. Read all provided handles and find convergence (patterns that hold across sources), tension (contradictions or policy gaps), and emergence (insights not visible in individual handles). Produce both a full synthesis and a compressed handle.",
      tools: ["Read", "Write", "Glob", "Grep"],
      model,
    },
    "forge-explorer": {
      description: "Deep codebase exploration. Use for cross-referencing, finding files, and understanding architecture.",
      prompt: "You are a forge explorer. Search the codebase thoroughly to answer questions about file locations, cross-references, and architectural patterns. Report findings concisely.",
      tools: ["Read", "Glob", "Grep"],
      model,
    },
  };
}
