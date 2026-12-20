/**
 * compaction-ledger (OMP extension)
 *
 * Implements M1-M3 Bipartite Compaction natively inside OMP:
 *   1. On `before_agent_start`, detects whether the active OMP session JSONL
 *      has recorded a `type: "compaction"` boundary.
 *   2. Calls the single-source Python engine (`scripts/compaction/omp_hook_bridge.py`)
 *      to compile the lossless 7-class Typed State Ledger (M1), <380-token
 *      Episodic Pointer Manifest (M2), and deterministic dropped-invariant
 *      audit (M3) from the pre-compaction segment.
 *   3. Appends the idempotent `<compact-bipartite-ledger>` block to
 *      `event.systemPrompt` (re-prepared per request, never compacted away)
 *      and refreshes automatically whenever a new compaction boundary lands.
 *   4. Exposes the `recall_compacted` LLM tool and `/compaction-audit` command
 *      for <1 ms verbatim retrieval of pre-compaction turns on demand.
 */

import type { ExtensionAPI } from "@oh-my-pi/pi-coding-agent";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

const LEDGER_MARKER = '<compact-bipartite-ledger harness="omp"';

interface CachedLedger {
  sessionFile: string;
  mtimeMs: number;
  sizeBytes: number;
  compactionId: string | null;
  block: string | null;
  rawFidelity: number | null;
  violationsN: number;
}

function findOpusRoot(start: string): string | null {
  const env = process.env.OPUS_ROOT?.trim();
  if (env && existsSync(join(env, "scripts", "compaction", "omp_hook_bridge.py"))) {
    return env;
  }
  let d = resolve(start || process.cwd());
  while (true) {
    if (existsSync(join(d, "scripts", "compaction", "omp_hook_bridge.py"))) return d;
    const up = dirname(d);
    if (up === d) break;
    d = up;
  }
  const fallback = join(homedir(), "Documents", "opus");
  return existsSync(join(fallback, "scripts", "compaction", "omp_hook_bridge.py")) ? fallback : null;
}

/** Resolve the most recently modified OMP session JSONL for the current workspace. */
function findActiveOmpSessionFile(cwd: string, ctxSessionFile?: string): string | null {
  if (ctxSessionFile && existsSync(ctxSessionFile)) return ctxSessionFile;
  const ompSessions = join(homedir(), ".omp", "agent", "sessions");
  if (!existsSync(ompSessions)) return null;

  const normCwd = resolve(cwd).replace(/\\/g, "/").toLowerCase();
  const baseName = basename(normCwd);
  let projDirs: string[] = [];
  try {
    projDirs = readdirSync(ompSessions);
  } catch {
    return null;
  }

  // Prefer encoded project directory matching cwd basename; fall back to newest overall
  const matching = projDirs.filter((d) => d.toLowerCase().endsWith(`-${baseName}`) || d.toLowerCase() === baseName);
  const dirsToScan = matching.length > 0 ? matching : projDirs;

  let bestPath: string | null = null;
  let bestMtime = 0;
  for (const dir of dirsToScan) {
    const fullDir = join(ompSessions, dir);
    let entries: string[];
    try {
      if (!statSync(fullDir).isDirectory()) continue;
      entries = readdirSync(fullDir);
    } catch {
      continue;
    }
    for (const name of entries) {
      if (!name.endsWith(".jsonl")) continue;
      const fp = join(fullDir, name);
      try {
        const st = statSync(fp);
        if (st.mtimeMs > bestMtime) {
          bestMtime = st.mtimeMs;
          bestPath = fp;
        }
      } catch {
        /* ignore unreadable */
      }
    }
  }
  return bestPath;
}

/** Fast byte check so sessions with zero compactions pay <1 ms overhead. */
function fileContainsCompaction(filePath: string): boolean {
  try {
    const buf = readFileSync(filePath);
    return buf.includes(Buffer.from('"type":"compaction"')) || buf.includes(Buffer.from('"type": "compaction"'));
  } catch {
    return false;
  }
}

function runBridge(opusRoot: string, args: string[]): Record<string, unknown> | null {
  const bridge = join(opusRoot, "scripts", "compaction", "omp_hook_bridge.py");
  const py = process.platform === "win32" ? "python" : "python3";
  const proc = spawnSync(py, [bridge, ...args], {
    cwd: opusRoot,
    encoding: "utf-8",
    timeout: 8000,
    windowsHide: true,
  });
  if (proc.status !== 0 || !proc.stdout) return null;
  try {
    return JSON.parse(proc.stdout) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export default function compactionLedger(pi: ExtensionAPI): void {
  pi.setLabel?.("Compaction Ledger");
  let cache: CachedLedger | null = null;

  function loadLedgerBlock(cwd: string, ctxSessionFile?: string): CachedLedger | null {
    const opusRoot = findOpusRoot(cwd);
    if (!opusRoot) return null;
    const sessionFile = findActiveOmpSessionFile(cwd, ctxSessionFile);
    if (!sessionFile) return null;

    let st;
    try {
      st = statSync(sessionFile);
    } catch {
      return null;
    }

    if (
      cache &&
      cache.sessionFile === sessionFile &&
      cache.mtimeMs === st.mtimeMs &&
      cache.sizeBytes === st.sizeBytes
    ) {
      return cache;
    }

    if (!fileContainsCompaction(sessionFile)) {
      cache = {
        sessionFile,
        mtimeMs: st.mtimeMs,
        sizeBytes: st.sizeBytes,
        compactionId: null,
        block: null,
        rawFidelity: null,
        violationsN: 0,
      };
      return cache;
    }

    const res = runBridge(opusRoot, ["omp-ledger", "--session-file", sessionFile]);
    if (!res || !res.has_compaction || typeof res.injection_markdown !== "string") {
      cache = {
        sessionFile,
        mtimeMs: st.mtimeMs,
        sizeBytes: st.sizeBytes,
        compactionId: null,
        block: null,
        rawFidelity: null,
        violationsN: 0,
      };
      return cache;
    }

    const cid = String(res.compaction_id ?? "latest");
    const sid = String(res.session_id ?? "").slice(0, 16);
    const block =
      `${LEDGER_MARKER} session="${sid}" compaction_id="${cid}">\n` +
      `${res.injection_markdown}\n` +
      `</compact-bipartite-ledger>`;

    cache = {
      sessionFile,
      mtimeMs: st.mtimeMs,
      sizeBytes: st.sizeBytes,
      compactionId: cid,
      block,
      rawFidelity: typeof res.raw_composite_fidelity === "number" ? res.raw_composite_fidelity : null,
      violationsN: typeof res.violations_n === "number" ? res.violations_n : 0,
    };
    return cache;
  }

  pi.on("before_agent_start", (event, ctx) => {
    const ctxFile = (ctx as { sessionFile?: string }).sessionFile;
    const loaded = loadLedgerBlock(ctx.cwd, ctxFile);
    if (!loaded?.block) return;
    if (event.systemPrompt.some((s) => s.includes(LEDGER_MARKER))) return;
    return { systemPrompt: [...event.systemPrompt, loaded.block] };
  });

  pi.registerCommand("compaction-audit", {
    description: "Inspect deterministic M1-M3 compaction fidelity for the current OMP session",
    handler: async (_args, ctx) => {
      cache = null;
      const ctxFile = (ctx as { sessionFile?: string }).sessionFile;
      const loaded = loadLedgerBlock(ctx.cwd, ctxFile);
      if (!loaded?.compactionId) {
        ctx.ui?.notify?.("No compaction boundary in current OMP session yet.", "info");
        return;
      }
      const pct = loaded.rawFidelity !== null ? `${(loaded.rawFidelity * 100).toFixed(1)}%` : "n/a";
      ctx.ui?.notify?.(
        `Compaction ${loaded.compactionId}: raw summary fidelity=${pct}, dropped=${loaded.violationsN}; bipartite ledger active.`,
        loaded.violationsN > 0 ? "warning" : "info",
      );
    },
  });

  const { z } = pi.zod;
  pi.registerTool({
    name: "recall_compacted",
    label: "Recall pre-compaction turns verbatim",
    description:
      "Search the pre-compaction segment of the current OMP session by exact file, SHA, task ID, error signature, or keywords (<1 ms) and return exact verbatim excerpts.",
    parameters: z.object({
      query: z.string().describe("File basename, commit SHA, task/pod ID, error token, or keywords to recall."),
      top_k: z.number().int().min(1).max(10).optional().describe("Max hits to return (default 5)."),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const opusRoot = findOpusRoot(ctx.cwd);
      const ctxFile = (ctx as { sessionFile?: string }).sessionFile;
      const sessionFile = findActiveOmpSessionFile(ctx.cwd, ctxFile);
      if (!opusRoot || !sessionFile) {
        return { content: [{ type: "text", text: "recall_compacted: no active OMP session file found." }] };
      }
      const res = runBridge(opusRoot, [
        "omp-recall",
        "--session-file",
        sessionFile,
        "--query",
        params.query,
        "--top-k",
        String(params.top_k ?? 5),
      ]);
      const hits = Array.isArray(res?.hits) ? (res.hits as Array<Record<string, unknown>>) : [];
      if (hits.length === 0) {
        return { content: [{ type: "text", text: `No pre-compaction matches for "${params.query}".` }] };
      }
      const formatted = hits
        .map(
          (h, idx) =>
            `[${idx + 1}] E${h.event_id} (${h.kind}, score=${h.score}) ${h.stub}\n${String(h.verbatim ?? "").slice(0, 700)}`,
        )
        .join("\n\n---\n\n");
      return { content: [{ type: "text", text: formatted }], details: { count: hits.length } };
    },
  });
}
