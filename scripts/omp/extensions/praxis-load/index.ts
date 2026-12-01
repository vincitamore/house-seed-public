/**
 * praxis-load
 *
 * Loads `context/praxis.md` from the house tree and appends it to the system
 * prompt as a `<session-context source="praxis-load extension">` block on
 * every `before_agent_start`. Parallel to session-orient, but for the
 * agent-curated operational disposition surface rather than dynamic counts.
 *
 * Why the system prompt and not a session_start message: a transcript message
 * is compactable, so in long sessions praxis survived only as a summary. The
 * system prompt is re-prepared per request and never compacted. The block is
 * idempotent by its opening marker, so chained extensions or a re-prepared
 * prompt never carry it twice.
 *
 * Praxis carries cross-session, harness-aware, reflex-loaded operational
 * discipline (edit-tool grammar gotchas, anti-accretion test guards,
 * audit-rule-objective admission filter, ...). The discipline of admission,
 * revision, and demotion lives in `context/praxis.md §0`.
 *
 * Structural backstop: this loader refuses to inject if praxis.md exceeds
 * the 30 KB ceiling (context/praxis.md §0) and appends an error notice in its
 * place, so the failure is never silent to the agent.
 *
 * Routing: opus + aether (each loads its own context/praxis.md). Subagents
 * receive it too, by design (no `sub` guard).
 *
 * Side effects: none beyond the injection.
 *
 * `/praxis` re-reads the file and reports its size; the next request carries
 * the current content automatically.
 */

import type { ExtensionAPI } from "@oh-my-pi/pi-coding-agent";
import { existsSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { homedir } from "node:os";

const PRAXIS_CUSTOM_TYPE = "praxis-load";
const SIZE_CEILING_BYTES = 30 * 1024; // 30 KB — see context/praxis.md §0 "Structural backstops & cap"

interface ProfileInfo {
  profile: "opus" | "aether" | "other";
  orgDir: string | null;
}

function findHouseRoot(start: string): string | null {
  if (!start) return null;
  let d = resolve(start);
  while (true) {
    try {
      const marker = join(d, ".house-root");
      if (existsSync(marker)) {
        const target = readFileSync(marker, "utf-8").trim();
        if (target && existsSync(join(target, "CLAUDE.md")) && existsSync(join(target, "tasks"))) {
          return target;
        }
      }
      const base = basename(d).toLowerCase();
      if (base !== ".claude" && base !== ".cursor" && base !== ".codex" && base !== ".omp") {
        if ((existsSync(join(d, "CLAUDE.md")) || existsSync(join(d, "AGENT.md"))) && existsSync(join(d, "tasks"))) {
          return d;
        }
      }
    } catch { /* ignore */ }
    const up = dirname(d);
    if (up === d) return null;
    d = up;
  }
}

function detectProfile(cwd: string): ProfileInfo {
  const lower = cwd.replace(/\\/g, "/").toLowerCase();
  if (lower.includes("/documents/aether")) {
    return { profile: "aether", orgDir: join(homedir(), "Documents", "aether") };
  }
  const houseRoot = findHouseRoot(cwd);
  if (houseRoot) {
    return { profile: "opus", orgDir: houseRoot };
  }
  return { profile: "other", orgDir: null };
}

const PRAXIS_MARKER = '<session-context source="praxis-load extension"';

interface LoadResult {
  ok: true;
  content: string;
}

interface LoadFailure {
  ok: false;
  reason: "missing" | "oversize" | "unreadable";
  detail?: string;
}

/**
 * Read praxis.md with the size-ceiling structural backstop applied.
 * Returns either the content or a typed failure so the caller can decide
 * how loud to be about each failure mode.
 */
function loadPraxis(orgDir: string): LoadResult | LoadFailure {
  const praxisPath = join(orgDir, "context", "praxis.md");
  if (!existsSync(praxisPath)) {
    return { ok: false, reason: "missing" };
  }
  let size = 0;
  try {
    size = statSync(praxisPath).size;
  } catch (err) {
    return {
      ok: false,
      reason: "unreadable",
      detail: err instanceof Error ? err.message : String(err),
    };
  }
  if (size > SIZE_CEILING_BYTES) {
    return {
      ok: false,
      reason: "oversize",
      detail: `${size} bytes > ${SIZE_CEILING_BYTES} byte ceiling`,
    };
  }
  let content: string;
  try {
    content = readFileSync(praxisPath, "utf-8");
  } catch (err) {
    return {
      ok: false,
      reason: "unreadable",
      detail: err instanceof Error ? err.message : String(err),
    };
  }
  return { ok: true, content };
}

function buildBlock(content: string, org: "opus" | "aether" = "opus"): string {
  return (
    `<session-context source="praxis-load extension" org="${org}">\n` +
    content +
    (content.endsWith("\n") ? "" : "\n") +
    `</session-context>`
  );
}

export default function praxisLoad(pi: ExtensionAPI): void {
  pi.setLabel?.("Praxis Loader");
  let warnedOversize = false;

  pi.on("before_agent_start", (event, ctx) => {
    const { profile, orgDir } = detectProfile(ctx.cwd);
    if ((profile !== "opus" && profile !== "aether") || !orgDir) return;
    if (event.systemPrompt.some((s) => s.includes(PRAXIS_MARKER))) return;

    const org = profile === "aether" ? "aether" : "opus";
    const result = loadPraxis(orgDir);
    if (!result.ok) {
      // `missing` is silent: praxis is opt-in; the file may not exist yet on a fresh tree.
      if (result.reason === "missing") return;
      const msg =
        result.reason === "oversize"
          ? `praxis-load: praxis.md ${result.detail}. Per §0 structural backstop, the loader refuses oversize injection. Demote or compress entries in context/praxis.md now.`
          : `praxis-load: read failed (${result.detail ?? "unknown"})`;
      if (!warnedOversize) {
        warnedOversize = true;
        process.stderr.write(`${msg}\n`);
        pi.logger?.warn?.(msg);
        ctx.ui?.notify?.(msg, "warning");
      }
      return { systemPrompt: [...event.systemPrompt, buildBlock(`ERROR: ${msg}`, org)] };
    }
    return { systemPrompt: [...event.systemPrompt, buildBlock(result.content, org)] };
  });

  pi.registerCommand("praxis", {
    description: "Check the praxis surface; the next request carries its current content",
    handler: async (_args, ctx) => {
      const { profile, orgDir } = detectProfile(ctx.cwd);
      if ((profile !== "opus" && profile !== "aether") || !orgDir) {
        ctx.ui.notify("Not in opus/aether tree — /praxis is a no-op here.", "warning");
        return;
      }
      const result = loadPraxis(orgDir);
      if (result.ok) {
        ctx.ui.notify(`Praxis ${Buffer.byteLength(result.content)} bytes; rides the system prompt of every request.`, "info");
      } else if (result.reason === "missing") {
        ctx.ui.notify("No praxis surface exists yet (context/praxis.md missing).", "warning");
      } else {
        ctx.ui.notify(`praxis.md ${result.detail ?? result.reason}.`, "error");
      }
    },
  });
}
