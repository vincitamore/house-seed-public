/**
 * mercury-observe
 *
 * Lightweight lifecycle extension for opus/aether/materia:
 *   - On `session_shutdown`: runs `scripts/hooks/session-end-presence.py`
 *     (`coord_presence.stop()`) so the session's presence entry in
 *     `~/.house/coord/presence/` is removed cleanly on exit.
 *   - If Mercury is actively enabled (`instruments/mercury/mercury.enable.json`
 *     has `dreamsEnabled: true` or `autoCommitLive: true`), logs `SessionStart`
 *     and `SessionEnd` to `instruments/mercury/hook-exec.jsonl`. When Mercury is
 *     disabled (the standing default), does zero disk writes for Mercury.
 *   - Registers `/dream` operator command to write the `mercury.dream` sentinel
 *     on demand.
 *
 * No `input`, `tool_call`, or `tool_result` handlers are registered, keeping
 * zero per-prompt / per-tool overhead and preserving `task.speculativeLaunch`.
 */

import type { ExtensionAPI } from "@oh-my-pi/pi-coding-agent";
import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { homedir } from "node:os";

type Profile = "opus" | "materia" | "aether" | "other";

interface ProfileInfo {
  profile: Profile;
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
  const norm = cwd.replace(/\\/g, "/").toLowerCase();
  if (norm.includes("/documents/aether")) {
    return { profile: "aether", orgDir: join(homedir(), "Documents", "aether") };
  }
  if (norm.includes("/documents/materia")) {
    return { profile: "materia", orgDir: join(homedir(), "Documents", "materia") };
  }
  const houseRoot = findHouseRoot(cwd);
  if (houseRoot) {
    return { profile: "opus", orgDir: houseRoot };
  }
  return { profile: "other", orgDir: null };
}

function isMercuryActive(orgDir: string): boolean {
  const enablePath = join(orgDir, "instruments", "mercury", "mercury.enable.json");
  if (!existsSync(enablePath)) return false;
  try {
    const data = JSON.parse(readFileSync(enablePath, "utf-8")) as {
      dreamsEnabled?: boolean;
      autoCommitLive?: boolean;
    };
    return Boolean(data.dreamsEnabled || data.autoCommitLive);
  } catch {
    return false;
  }
}

interface HookExecEntry {
  ts: string;
  hook: string;
  event: string;
  exit_code: number;
  duration_ms: number;
  error: string | null;
  runtime: "omp";
}

function appendLogEntry(orgDir: string, entry: HookExecEntry): void {
  if (!isMercuryActive(orgDir)) return;
  const logPath = join(orgDir, "instruments", "mercury", "hook-exec.jsonl");
  try {
    mkdirSync(dirname(logPath), { recursive: true });
    appendFileSync(logPath, JSON.stringify(entry) + "\n", "utf-8");
  } catch {
    /* non-fatal */
  }
}

let cachedPython: string | null = null;

function resolvePython(): string {
  if (cachedPython) return cachedPython;
  if (process.platform === "win32") {
    cachedPython = "python";
    return cachedPython;
  }
  const bunWhich =
    typeof Bun !== "undefined" && typeof Bun.which === "function" ? Bun.which("python3") : null;
  if (bunWhich) {
    cachedPython = "python3";
    return cachedPython;
  }
  try {
    const probe = spawnSync("python3", ["--version"], { stdio: "ignore", timeout: 2_000 });
    if (probe.status === 0) {
      cachedPython = "python3";
      return cachedPython;
    }
  } catch {
    /* fall back to "python" */
  }
  cachedPython = "python";
  return cachedPython;
}

export default function mercuryObserve(pi: ExtensionAPI): void {
  let orgDir: string | null = null;

  pi.on("session_start", async (_event, ctx) => {
    if (ctx.agent?.kind === "sub") {
      orgDir = null;
      return;
    }
    const detected = detectProfile(ctx.cwd);
    orgDir = detected.orgDir;
    if (!orgDir) return;
    appendLogEntry(orgDir, {
      ts: new Date().toISOString(),
      hook: "session-start-orient",
      event: "SessionStart",
      exit_code: 0,
      duration_ms: 0,
      error: null,
      runtime: "omp",
    });
  });

  pi.on("session_shutdown", async () => {
    if (!orgDir) return;

    const endScript = join(orgDir, "scripts", "hooks", "session-end-presence.py");
    if (existsSync(endScript)) {
      const hookDir = join(orgDir, "scripts", "hooks");
      const pathSep = process.platform === "win32" ? ";" : ":";
      const existingPyPath = process.env.PYTHONPATH ?? "";
      const pyPath = existingPyPath ? `${hookDir}${pathSep}${existingPyPath}` : hookDir;
      try {
        spawnSync(resolvePython(), [endScript], {
          cwd: orgDir,
          encoding: "utf-8",
          timeout: 3_000,
          env: {
            ...process.env,
            PYTHONPATH: pyPath,
            HOUSE_HARNESS: "omp",
          },
        });
      } catch {
        /* fail-soft */
      }
    }

    appendLogEntry(orgDir, {
      ts: new Date().toISOString(),
      hook: "session-end-cleanup",
      event: "SessionEnd",
      exit_code: 0,
      duration_ms: 0,
      error: null,
      runtime: "omp",
    });
  });

  pi.registerCommand("dream", {
    description: "Force Mercury into dreaming phase (operator-initiated dream cycle)",
    handler: async (_args, ctx) => {
      if (!orgDir) {
        ctx.ui.notify("Not in an opus/aether/materia tree — /dream is a no-op here.", "warning");
        return;
      }
      const dreamPath = join(orgDir, "instruments", "mercury", "mercury.dream");
      try {
        writeFileSync(dreamPath, new Date().toISOString());
        ctx.ui.notify("Mercury dream sentinel written. Dream cycle will begin within ~2s.", "info");
      } catch (err) {
        ctx.ui.notify(
          `Failed to write dream sentinel: ${(err as Error)?.message ?? String(err)}`,
          "error",
        );
      }
    },
  });
}
