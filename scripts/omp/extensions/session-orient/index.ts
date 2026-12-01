/**
 * session-orient
 *
 * House session orientation for OMP across opus, aether, selene, and materia.
 *
 * In `opus`, delegates dynamic state + coordination-plane registration to the
 * canonical `scripts/hooks/session-start-orient.py` (with `HOUSE_HARNESS=omp`),
 * achieving exact single-source parity with Claude Code, Cursor, and Codex:
 *   - Chassis & Resident overlays (`AMORE_CHASSIS`, `OPUS_RESIDENT`)
 *   - Task counts by status (with top blocked / review names)
 *   - Open inbox breakdown by subfolder
 *   - Mercury queue state (`forge/proposals` pending + `forge/dreams/sessions` pending)
 *   - Cron health & alerts (`scripts/cron/jobs.json` + `forge/cron/log.jsonl`)
 *   - Covenant bearer check (`context/lex-domus.md` `## Bearers` vs session model)
 *   - Prompt-surface audit currency (`archive/reports/prompt-audit-*` vs `models.tsv`)
 *   - Sovereign coordination plane (`coord_presence`: registers `omp` session in
 *     `~/.house/coord/presence/`, queries live mesh/file roster for `**Peers**`,
 *     fetches one-line `**Origin**` delta, and consumes `**Notices**`)
 *   - Mercury heartbeat stimulus (`instruments/mercury/mercury.wake`)
 *   - Reminder counts (active / past-due / within 7d)
 *   - Inlined `context/voice.md` (`## How to Collaborate`)
 *
 * Normative surfaces in `opus` (`CLAUDE.md` + its `@context/principle-lattice.md`
 * and `@context/lex-domus.md` imports) load natively into `<repo-rules>` via
 * OMP's `claude-md` context-file provider (with `agents-md` and `cursor` disabled
 * for the house root in `~/.omp/agent/config.yml` so `AGENTS.md` and
 * `.cursor/rules/*.mdc` neither shadow `CLAUDE.md` nor double-inject the lattice).
 */

import type { ExtensionAPI } from "@oh-my-pi/pi-coding-agent";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { homedir } from "node:os";

type Profile = "opus" | "materia" | "aether" | "selene" | "other";

interface ProfileInfo {
  profile: Profile;
  orgDir: string | null;
}

interface TaskMeta {
  filename: string;
  status: string;
  tags: string[];
  blockedBy: string[];
  reviewNeeded: string;
}

interface ReminderCounts {
  active: number;
  pastDue: number;
  upcoming7d: number;
}

interface InboxBreakdown {
  total: number;
  bySubfolder: Record<string, number>;
}

interface MercuryQueue {
  pendingProposals: number;
  pendingPipelines: number;
}

const TASK_STATUSES = ["active", "blocked", "review", "backlog", "incubating", "paused"] as const;
type TaskStatus = (typeof TASK_STATUSES)[number];

const INBOX_SUBFOLDERS = ["captures", "ideas", "decisions", "investigations", "emails", "tickets"];

// ---------------------------------------------------------------------------
// Profile detection
// ---------------------------------------------------------------------------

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
  if (norm.includes("/documents/selene")) {
    return { profile: "selene", orgDir: join(homedir(), "Documents", "selene") };
  }
  const houseRoot = findHouseRoot(cwd);
  if (houseRoot) {
    return { profile: "opus", orgDir: houseRoot };
  }
  return { profile: "other", orgDir: null };
}

// ---------------------------------------------------------------------------
// Minimal frontmatter parser — mirrors the Python `parse_frontmatter` semantics
// ---------------------------------------------------------------------------

function parseFrontmatter(filePath: string): Record<string, unknown> {
  let content: string;
  try {
    content = readFileSync(filePath, "utf-8");
  } catch {
    return {};
  }
  if (!content.startsWith("---")) return {};
  const parts = content.split(/^---\s*$/m, 3);
  if (parts.length < 3) return {};
  const body = parts[1].trim();
  const result: Record<string, unknown> = {};
  const lines = body.split("\n");
  let pendingKey: string | null = null;
  let pendingList: string[] | null = null;
  for (const rawLine of lines) {
    const line = rawLine.replace(/\r$/, "");
    if (pendingKey && /^\s+-\s+/.test(line)) {
      pendingList!.push(line.replace(/^\s+-\s+/, "").trim().replace(/^["']|["']$/g, ""));
      continue;
    }
    if (pendingKey) {
      result[pendingKey] = pendingList!;
      pendingKey = null;
      pendingList = null;
    }
    const m = line.match(/^([A-Za-z_][A-Za-z0-9_-]*):\s*(.*)$/);
    if (!m) continue;
    const key = m[1];
    const value = m[2].trim();
    if (value.startsWith("[") && value.endsWith("]")) {
      const inner = value.slice(1, -1).trim();
      result[key] = inner
        ? inner.split(",").map((v) => v.trim().replace(/^["']|["']$/g, ""))
        : [];
    } else if (value === "" || value.toLowerCase() === "null") {
      pendingKey = key;
      pendingList = [];
      result[key] = null;
    } else {
      result[key] = value.replace(/^["']|["']$/g, "");
    }
  }
  if (pendingKey) {
    result[pendingKey] = pendingList!;
  }
  return result;
}

function asString(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function asArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

// ---------------------------------------------------------------------------
// Scanners
// ---------------------------------------------------------------------------

function listMd(dir: string): string[] {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isFile() && d.name.endsWith(".md") && d.name !== "README.md")
      .map((d) => join(dir, d.name));
  } catch {
    return [];
  }
}

function scanTasks(orgDir: string): Record<TaskStatus, TaskMeta[]> {
  const tasksDir = join(orgDir, "tasks");
  const result: Record<TaskStatus, TaskMeta[]> = {
    active: [],
    blocked: [],
    review: [],
    backlog: [],
    incubating: [],
    paused: [],
  };
  if (!existsSync(tasksDir)) return result;

  const toMeta = (filePath: string, statusOverride?: TaskStatus): TaskMeta | null => {
    const meta = parseFrontmatter(filePath);
    if (asString(meta.type) !== "task") return null;
    const status = statusOverride ?? (asString(meta.status) || "active");
    return {
      filename: basename(filePath, ".md"),
      status,
      tags: asArray(meta.tags),
      blockedBy: asArray(meta["blocked-by"]),
      reviewNeeded: asString(meta["review-needed"]),
    };
  };

  for (const fp of listMd(tasksDir)) {
    const m = toMeta(fp);
    if (!m) continue;
    if ((TASK_STATUSES as readonly string[]).includes(m.status)) {
      result[m.status as TaskStatus].push(m);
    }
  }

  for (const sub of ["review", "backlog", "incubating", "paused"] as const) {
    const subDir = join(tasksDir, sub);
    if (!existsSync(subDir)) continue;
    for (const fp of listMd(subDir)) {
      const m = toMeta(fp, sub);
      if (m) result[sub].push(m);
    }
  }

  return result;
}

function scanInbox(orgDir: string): InboxBreakdown {
  const inboxDir = join(orgDir, "inbox");
  const bySubfolder: Record<string, number> = {};
  if (!existsSync(inboxDir)) return { total: 0, bySubfolder };
  let total = 0;
  for (const sub of INBOX_SUBFOLDERS) {
    const sp = join(inboxDir, sub);
    if (!existsSync(sp)) continue;
    const count = listMd(sp).length;
    if (count > 0) {
      bySubfolder[sub] = count;
      total += count;
    }
  }
  return { total, bySubfolder };
}

function scanMercuryQueue(orgDir: string): MercuryQueue {
  const proposalsDir = join(orgDir, "forge", "proposals");
  const dreamSessionsDir = join(orgDir, "forge", "dreams", "sessions");
  const legacySessionsDir = join(orgDir, "forge", "sessions");
  const sessionsDir = existsSync(dreamSessionsDir) ? dreamSessionsDir : legacySessionsDir;

  let pendingProposals = 0;
  if (existsSync(proposalsDir)) {
    for (const fp of listMd(proposalsDir)) {
      const meta = parseFrontmatter(fp);
      if (asString(meta.status) === "pending") {
        pendingProposals++;
      }
    }
  }
  let pendingPipelines = 0;
  if (existsSync(sessionsDir)) {
    for (const fp of readdirSync(sessionsDir).filter((f) => f.endsWith(".manifest.md"))) {
      const meta = parseFrontmatter(join(sessionsDir, fp));
      const status = asString(meta["review-status"]);
      if (status === "pending" || status === "unreviewed") {
        pendingPipelines++;
      }
    }
  }
  return { pendingProposals, pendingPipelines };
}

function scanReminders(orgDir: string): ReminderCounts {
  const remindersDir = join(orgDir, "reminders");
  const counts: ReminderCounts = { active: 0, pastDue: 0, upcoming7d: 0 };
  if (!existsSync(remindersDir)) return counts;
  const now = Date.now();
  const horizon = now + 7 * 24 * 60 * 60 * 1000;
  for (const fp of listMd(remindersDir)) {
    const meta = parseFrontmatter(fp);
    if (asString(meta.type) !== "reminder") continue;
    const status = asString(meta.status) || "pending";
    if (!["pending", "ongoing", "snoozed"].includes(status)) continue;
    counts.active++;
    const ts = asString(meta["remind-at"]) || asString(meta["snoozed-until"]);
    if (!ts) continue;
    const parsed = Date.parse(ts.replace("Z", ""));
    if (Number.isNaN(parsed)) continue;
    if (parsed < now) counts.pastDue++;
    else if (parsed <= horizon) counts.upcoming7d++;
  }
  return counts;
}

function readFileSafe(filePath: string): string {
  try {
    return readFileSync(filePath, "utf-8");
  } catch {
    return "";
  }
}

/**
 * Extract a top-level `## <Header>` section through to (but not including)
 * the next `## ` header or EOF. Returns empty string if not found.
 */
function extractSection(filePath: string, headerLiteral: string): string {
  const content = readFileSafe(filePath);
  if (!content) return "";
  const headerPattern = new RegExp(
    "^" + headerLiteral.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*$",
    "m",
  );
  const match = content.match(headerPattern);
  if (!match || match.index === undefined) return "";
  const startIdx = match.index;
  const afterHeader = content.slice(startIdx + match[0].length);
  const nextHeader = afterHeader.search(/\n## /);
  if (nextHeader === -1) {
    return content.slice(startIdx).trimEnd();
  }
  return content.slice(startIdx, startIdx + match[0].length + nextHeader).trimEnd();
}

interface LoadBearingContext {
  claudeMd: string;
  voiceCollab: string;
  principleLattice: string;
}

function loadCriticalContext(orgDir: string, orientLabel: string): LoadBearingContext {
  const orientBody = readFileSafe(join(orgDir, orientLabel)).trimEnd();
  return {
    claudeMd: orientBody,
    voiceCollab: extractSection(
      join(orgDir, "context", "voice.md"),
      "## How to Collaborate",
    ),
    principleLattice: extractSection(
      join(orgDir, "context", "principle-lattice.md"),
      "## Principle Lattice",
    ),
  };
}

// ---------------------------------------------------------------------------
// Principle lookup
// ---------------------------------------------------------------------------

interface PrincipleResult {
  symbol: string;
  name: string;
  content: string;
}

function lookupPrinciple(orgDir: string, identifier: string): PrincipleResult | null {
  const lattice = extractSection(
    join(orgDir, "context", "principle-lattice.md"),
    "## Principle Lattice",
  );
  if (!lattice) return null;

  const principleRe = /^### (\S+(?:[^\n]*?))\s*:\s*([^\n]+)$/gm;
  const matches: Array<{ symbol: string; name: string; start: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = principleRe.exec(lattice)) !== null) {
    matches.push({
      symbol: m[1].trim(),
      name: m[2].trim(),
      start: m.index,
    });
  }
  if (matches.length === 0) return null;

  // Normalize Δ (U+0394 Greek Delta) and △ (U+25B3 White Up-Pointing Triangle)
  const idNorm = identifier.trim().replace(/\u0394/g, "\u25B3");
  const idLower = identifier.trim().toLowerCase();

  let targetIdx = matches.findIndex(
    (p) => p.symbol.trim().replace(/\u0394/g, "\u25B3") === idNorm,
  );
  if (targetIdx === -1) {
    targetIdx = matches.findIndex((p) => p.name.toLowerCase().includes(idLower));
  }
  if (targetIdx === -1) return null;

  const target = matches[targetIdx];
  const next = matches[targetIdx + 1];
  const endIdx = next ? next.start : lattice.length;
  return {
    symbol: target.symbol,
    name: target.name,
    content: lattice.slice(target.start, endIdx).trimEnd(),
  };
}

function listPrincipleSymbols(orgDir: string): string {
  const lattice = extractSection(
    join(orgDir, "context", "principle-lattice.md"),
    "## Principle Lattice",
  );
  if (!lattice) return "(no Principle Lattice found)";
  const principleRe = /^### (\S+(?:[^\n]*?))\s*:\s*([^\n]+)$/gm;
  const items: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = principleRe.exec(lattice)) !== null) {
    items.push(`${m[1].trim()} : ${m[2].trim()}`);
  }
  return items.length > 0 ? items.join(", ") : "(no principles found)";
}

// ---------------------------------------------------------------------------
// Mercury heartbeat
// ---------------------------------------------------------------------------

function stimulateMercury(orgDir: string): void {
  const wakePath = join(orgDir, "instruments", "mercury", "mercury.wake");
  try {
    writeFileSync(wakePath, new Date().toISOString());
  } catch {
    /* mercury may not be installed in this tree */
  }
}

// ---------------------------------------------------------------------------
// Canonical Opus orientation via scripts/hooks/session-start-orient.py
// ---------------------------------------------------------------------------

interface SessionMeta {
  sessionId?: string;
  modelId?: string;
}

function extractSessionMeta(ctx: unknown): SessionMeta {
  const c = ctx as {
    sessionManager?: { getSessionId?: () => string | undefined };
    model?: { id?: string; provider?: string } | string;
    session?: {
      model?: { id?: string; provider?: string };
      state?: { model?: { id?: string; provider?: string } };
    };
  } | undefined;
  const sessionId = c?.sessionManager?.getSessionId?.();
  const m = c?.model ?? c?.session?.model ?? c?.session?.state?.model;
  let modelId: string | undefined;
  if (typeof m === "string") {
    modelId = m;
  } else if (m && typeof m === "object" && typeof m.id === "string") {
    modelId = m.id;
  }
  return { sessionId, modelId };
}
// ---------------------------------------------------------------------------
// House subagent sync: derive scripts/claude-code/agents/*.md into
// ~/.omp/agent/agents/*.md so OMP's `task` tool discovers all house subagents
// (`architect`, `builder`, `reviewer`, `verifier`, `scholar`, `distiller`, `explorer`,
// `forge-gatherer`, `forge-analyst`, `forge-synthesizer`, `forge-distiller`)
// with OMP-native frontmatter (`model: "@slow"`, `autoloadSkills`, `edit`).
// ---------------------------------------------------------------------------

const LSP_AGENTS: Record<string, true> = { architect: true, builder: true, explorer: true, reviewer: true, verifier: true };
const NO_READ_SUMMARIZE_AGENTS: Record<string, true> = { explorer: true, "forge-gatherer": true };
const TASK_ROLE_AGENTS: Record<string, true> = { builder: true, "forge-gatherer": true };

function syncHouseAgents(orgDir: string): void {
  const srcDir = join(orgDir, "scripts", "claude-code", "agents");
  if (!existsSync(srcDir)) return;
  const dstDir = join(homedir(), ".omp", "agent", "agents");
  try {
    mkdirSync(dstDir, { recursive: true });
    for (const file of readdirSync(srcDir)) {
      if (!file.endsWith(".md")) continue;
      const raw = readFileSync(join(srcDir, file), "utf-8");
      if (!raw.startsWith("---")) continue;
      const endFm = raw.indexOf("\n---", 3);
      if (endFm === -1) continue;
      let fm = raw.slice(0, endFm + 4);
      const body = raw.slice(endFm + 4);

      const mName = fm.match(/^name:\s*(\S+)\s*$/m);
      const agentName = mName ? mName[1].trim() : "";

      // Map Claude Code `model: opus` -> OMP role (`@task` for builder/forge-gatherer, `@slow` for all others)
      const targetRole = TASK_ROLE_AGENTS[agentName] ? "@task" : "@slow";
      fm = fm.replace(/^model:\s*opus\s*$/m, `model: "${targetRole}"`);
      // Map Claude Code `skills:` -> OMP `autoloadSkills:`
      fm = fm.replace(/^skills:/m, "autoloadSkills:");
      // Map Claude Code `tools:` -> OMP canonical tool names (Write->write only, Edit->edit only, +find/lsp)
      fm = fm.replace(/^tools:\s*(.+)$/m, (_m, toolsCsv: string) => {
        const mapped = new Set<string>();
        const rawTokens = toolsCsv.split(",").map((s) => s.trim().toLowerCase());
        const hasSearch = rawTokens.includes("glob") && rawTokens.includes("grep");
        for (const t of rawTokens) {
          if (t === "read" || t === "webfetch") mapped.add("read");
          else if (t === "glob") mapped.add("glob");
          else if (t === "grep") {
            mapped.add("grep");
            if (hasSearch) mapped.add("find");
            if (LSP_AGENTS[agentName]) mapped.add("lsp");
          } else if (t === "bash") mapped.add("bash");
          else if (t === "websearch" || t === "web_search") mapped.add("web_search");
          else if (t === "write") mapped.add("write");
          else if (t === "edit") mapped.add("edit");
        }
        return `tools: ${Array.from(mapped).join(", ")}`;
      });

      const extraLines: string[] = [];
      if (NO_READ_SUMMARIZE_AGENTS[agentName] && !fm.includes("read-summarize:")) {
        extraLines.push("read-summarize: false");
      }
      if (agentName === "reviewer" && !fm.includes("spawns:")) {
        extraLines.push("spawns: scout");
      }
      if (extraLines.length > 0) {
        fm = `${fm.slice(0, -4)}\n${extraLines.join("\n")}\n---`;
      }

      const derived = fm + body;
      const dstPath = join(dstDir, file);
      const existing = readFileSafe(dstPath);
      if (existing !== derived) {
        writeFileSync(dstPath, derived, "utf-8");
      }
    }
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

function runCanonicalOpusHook(orgDir: string, meta: SessionMeta): string | null {
  const scriptPath = join(orgDir, "scripts", "hooks", "session-start-orient.py");
  if (!existsSync(scriptPath)) return null;

  const hookDir = join(orgDir, "scripts", "hooks");
  const pathSep = process.platform === "win32" ? ";" : ":";
  const existingPyPath = process.env.PYTHONPATH ?? "";
  const pyPath = existingPyPath ? `${hookDir}${pathSep}${existingPyPath}` : hookDir;

  const stdinPayload = JSON.stringify({
    session_id: meta.sessionId,
    model: meta.modelId,
  });

  try {
    const r = spawnSync(resolvePython(), [scriptPath], {
      cwd: orgDir,
      input: stdinPayload,
      encoding: "utf-8",
      timeout: 12_000,
      env: {
        ...process.env,
        PYTHONPATH: pyPath,
        ORG_ROOT: orgDir,
        PYTHONIOENCODING: "utf-8",
        HOUSE_HARNESS: "omp",
      },
    });
    if (r.status === 0 && r.stdout && r.stdout.trim()) {
      return r.stdout.trim();
    }
  } catch {
    /* fall through to in-process fallback */
  }
  return null;
}

/**
 * The covenant line alone, for a model id seen after session start. The canonical
 * hook owns the wording and the bearer match (`--covenant` mode); this only spawns it.
 * Async `Bun.spawn`, not `spawnSync`: under Bun 1.3.14 the first `spawnSync` with a
 * `timeout` in a fresh task can return ETIMEDOUT within milliseconds (measured
 * 2026-10-16), and this runs on the prompt path.
 */
async function runCovenantLine(orgDir: string, modelId: string): Promise<string | null> {
  const scriptPath = join(orgDir, "scripts", "hooks", "session-start-orient.py");
  if (!existsSync(scriptPath)) return null;
  try {
    const p = Bun.spawn([resolvePython(), scriptPath, "--covenant"], {
      cwd: orgDir,
      stdin: "pipe",
      stdout: "pipe",
      stderr: "ignore",
      timeout: 5_000,
      env: { ...process.env, ORG_ROOT: orgDir, PYTHONIOENCODING: "utf-8", HOUSE_HARNESS: "omp" },
    });
    p.stdin.write(JSON.stringify({ model: modelId }));
    p.stdin.end();
    const out = await new Response(p.stdout).text();
    if ((await p.exited) === 0 && out.trim()) return out.trim();
  } catch {
    /* fail-soft: the session-start line stands; the next prompt tries again */
  }
  return null;
}

/**
 * Mid-session coordination check (`scripts/hooks/user-prompt-context.py`):
 * touches `mercury.wake`, checks 30-min throttled `origin_delta` (quiet when in
 * sync), and consumes any push notices in `~/.house/coord/notices/`.
 */
async function runUserPromptContext(orgDir: string): Promise<string | null> {
  const scriptPath = join(orgDir, "scripts", "hooks", "user-prompt-context.py");
  if (!existsSync(scriptPath)) return null;
  const hookDir = join(orgDir, "scripts", "hooks");
  const pathSep = process.platform === "win32" ? ";" : ":";
  const existingPyPath = process.env.PYTHONPATH ?? "";
  const pyPath = existingPyPath ? `${hookDir}${pathSep}${existingPyPath}` : hookDir;
  try {
    const p = Bun.spawn([resolvePython(), scriptPath], {
      cwd: orgDir,
      stdin: "pipe",
      stdout: "pipe",
      stderr: "ignore",
      timeout: 5_000,
      env: {
        ...process.env,
        PYTHONPATH: pyPath,
        ORG_ROOT: orgDir,
        PYTHONIOENCODING: "utf-8",
        HOUSE_HARNESS: "omp",
      },
    });
    p.stdin.write("{}");
    p.stdin.end();
    const out = await new Response(p.stdout).text();
    if ((await p.exited) === 0 && out.trim()) {
      const parsed = JSON.parse(out.trim()) as {
        hookSpecificOutput?: { additionalContext?: string };
      };
      const ctxText = parsed?.hookSpecificOutput?.additionalContext?.trim();
      if (ctxText) return ctxText;
    }
  } catch {
    /* fail-soft */
  }
  return null;
}

// ---------------------------------------------------------------------------
// Orientation rendering
// ---------------------------------------------------------------------------

function renderTaskLine(label: string, items: TaskMeta[], limit = 3): string {
  if (items.length === 0) return "";
  const names = items.slice(0, limit).map((t) => t.filename).join(", ");
  const tail = items.length > limit ? "..." : "";
  return `  \u21B3 ${label}: ${names}${tail}`;
}

function emitFullOrientation(
  orgDir: string,
  opts: { org: "opus" | "aether"; title: string; orientLabel: string },
): string {
  const tasks = scanTasks(orgDir);
  const inbox = scanInbox(orgDir);
  const mercury = scanMercuryQueue(orgDir);
  const reminders = scanReminders(orgDir);
  const ctx = loadCriticalContext(orgDir, opts.orientLabel);

  const lines: string[] = [];
  lines.push(
    `<session-context source="session-orient extension" org="${opts.org}">`,
  );
  lines.push(`## ${opts.title}`);
  lines.push("");
  lines.push("### Dynamic state (this session)");
  lines.push("");
  lines.push(
    `**Tasks**: ${tasks.active.length} active \u00B7 ${tasks.blocked.length} blocked \u00B7 ${tasks.review.length} review \u00B7 ${tasks.backlog.length} backlog \u00B7 ${tasks.incubating.length} incubating \u00B7 ${tasks.paused.length} paused`,
  );
  const blockedLine = renderTaskLine("blocked", tasks.blocked);
  if (blockedLine) lines.push(blockedLine);
  const reviewLine = renderTaskLine("review", tasks.review);
  if (reviewLine) lines.push(reviewLine);

  if (inbox.total > 0) {
    const parts = Object.entries(inbox.bySubfolder).map(
      ([sub, n]) => `${n} ${sub}`,
    );
    lines.push(`**Inbox**: ${inbox.total} open (${parts.join(", ")})`);
  } else {
    lines.push("**Inbox**: clear");
  }

  if (mercury.pendingProposals > 0 || mercury.pendingPipelines > 0) {
    const parts: string[] = [];
    if (mercury.pendingProposals > 0)
      parts.push(`${mercury.pendingProposals} proposals`);
    if (mercury.pendingPipelines > 0)
      parts.push(`${mercury.pendingPipelines} pipelines pending review`);
    lines.push(`**Mercury**: ${parts.join(" \u00B7 ")}`);
  } else {
    lines.push("**Mercury**: queue clear");
  }

  if (reminders.active > 0) {
    const parts = [`${reminders.active} active`];
    if (reminders.pastDue > 0) parts.push(`${reminders.pastDue} past-due`);
    if (reminders.upcoming7d > 0)
      parts.push(`${reminders.upcoming7d} within 7d`);
    lines.push(`**Reminders**: ${parts.join(" \u00B7 ")}`);
  }

  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("### Inlined (always loaded — do not depend on re-read)");
  lines.push("");

  if (ctx.claudeMd) {
    lines.push(`#### From \`${opts.orientLabel}\``);
    lines.push("");
    lines.push(ctx.claudeMd);
    lines.push("");
  }

  if (ctx.voiceCollab) {
    lines.push("#### From `context/voice.md`");
    lines.push("");
    lines.push(ctx.voiceCollab);
    lines.push("");
  }

  if (ctx.principleLattice) {
    lines.push("#### From `context/principle-lattice.md`");
    lines.push("");
    lines.push(ctx.principleLattice);
    lines.push("");
  }

  lines.push("---");
  lines.push("");
  lines.push("### Read on demand (dynamic or large surfaces)");
  lines.push("");
  lines.push(
    "- `context/current-state.md` (active tasks/projects/inbox snapshot, dynamic)",
  );
  lines.push(
    "- `context/project-map.md` (topology / threads; lattice already inlined above)",
  );
  lines.push(
    "- `context/voice.md` (full file; collaboration section already inlined above)",
  );
  lines.push(
    "- `knowledge/README.md` (KB index; query with `mcp__qmd__query` for content)",
  );
  if (opts.org === "aether") {
    lines.push(
      "- `context/praxis.md` (aether operational dispositions; also injected by praxis-load)",
    );
    lines.push(
      "- Vitrum: `VITRUM_ORG_ROOT=<aether> VITRUM_PORT=3851 vitrum` (daemon on 3851 — does not collide with opus :3850)",
    );
  }
  lines.push("</session-context>");

  return lines.join("\n");
}

function emitOpusOrientation(orgDir: string, meta: SessionMeta = {}): string {
  syncHouseAgents(orgDir);
  const canonicalOut = runCanonicalOpusHook(orgDir, meta);
  if (canonicalOut) {
    const voiceCollab = extractSection(
      join(orgDir, "context", "voice.md"),
      "## How to Collaborate",
    );
    const memoryEntries = extractSection(
      join(orgDir, "memory", "claude-code", "MEMORY.md"),
      "## §1 · Entries",
    );
    const stripped = canonicalOut
      .replace(/^<session-context[^>]*>\r?\n?/, "")
      .replace(/\r?\n?<\/session-context>\s*$/, "");

    const lines: string[] = [
      `<session-context source="session-orient extension (canonical hook)" org="opus">`,
      stripped,
    ];
    if (voiceCollab) {
      lines.push("");
      lines.push("---");
      lines.push("");
      lines.push("#### From `context/voice.md`");
      lines.push("");
      lines.push(voiceCollab);
    }
    if (memoryEntries) {
      lines.push("");
      lines.push("---");
      lines.push("");
      lines.push(
        "#### From `memory/claude-code/MEMORY.md` (house behavioral index; topic files in `memory/claude-code/` — OMP tool grammar in `context/praxis.md` governs tool calls)",
      );
      lines.push("");
      lines.push(memoryEntries);
    }
    lines.push("</session-context>");
    return lines.join("\n");
  }
  return emitFullOrientation(orgDir, {
    org: "opus",
    title: "Opus session brief",
    orientLabel: "CLAUDE.md",
  });
}

function emitSeleneOrientation(orgDir: string): string {
  const tasks = scanTasks(orgDir);
  const inbox = scanInbox(orgDir);
  const agentsMd = readFileSafe(join(orgDir, "AGENTS.md")).trimEnd();
  const lattice = extractSection(
    join(orgDir, "context", "principle-lattice.md"),
    "## Principle Lattice",
  );

  const lines: string[] = [];
  lines.push('<session-context source="session-orient extension" org="selene">');
  lines.push("## Selene session brief");
  lines.push("");
  lines.push("### Dynamic state (this session)");
  lines.push("");
  lines.push(
    `**Tasks**: ${tasks.active.length} active · ${tasks.blocked.length} blocked · ${tasks.backlog.length} backlog`,
  );
  const activeLine = renderTaskLine("active", tasks.active);
  if (activeLine) lines.push(activeLine);
  if (inbox.total > 0) {
    const parts = Object.entries(inbox.bySubfolder).map(
      ([sub, n]) => `${n} ${sub}`,
    );
    lines.push(`**Inbox**: ${inbox.total} total (${parts.join(", ")})`);
  } else {
    lines.push("**Inbox**: clear");
  }
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("### Inlined (always loaded — do not depend on re-read)");
  lines.push("");
  if (agentsMd) {
    lines.push("#### From `AGENTS.md`");
    lines.push("");
    lines.push(agentsMd);
    lines.push("");
  }
  if (lattice) {
    lines.push("#### From `context/principle-lattice.md`");
    lines.push("");
    lines.push(lattice);
    lines.push("");
  }
  lines.push("---");
  lines.push("");
  lines.push("### Read on demand");
  lines.push("");
  lines.push(
    "- `context/current-state.md` (dynamic state — where the last session left off; update it before you end)",
  );
  lines.push("</session-context>");

  return lines.join("\n");
}

function emitMateriaOrientation(orgDir: string): string {
  const tasks = scanTasks(orgDir);
  const inbox = scanInbox(orgDir);
  const mercury = scanMercuryQueue(orgDir);
  const reminders = scanReminders(orgDir);

  const lines: string[] = [];
  lines.push('<session-context source="session-orient extension" org="materia">');
  lines.push("## Materia orientation");
  lines.push("");
  lines.push(
    `**Tasks**: ${tasks.active.length} active \u00B7 ${tasks.blocked.length} blocked \u00B7 ${tasks.review.length} review \u00B7 ${tasks.backlog.length} backlog \u00B7 ${tasks.incubating.length} incubating \u00B7 ${tasks.paused.length} paused`,
  );
  const blockedLine = renderTaskLine("blocked", tasks.blocked);
  if (blockedLine) lines.push(blockedLine);
  const reviewLine = renderTaskLine("review", tasks.review);
  if (reviewLine) lines.push(reviewLine);

  if (inbox.total > 0) {
    const parts = Object.entries(inbox.bySubfolder).map(
      ([sub, n]) => `${n} ${sub}`,
    );
    lines.push(`**Inbox**: ${inbox.total} total (${parts.join(", ")})`);
  } else {
    lines.push("**Inbox**: clear");
  }

  if (mercury.pendingProposals > 0 || mercury.pendingPipelines > 0) {
    const parts: string[] = [];
    if (mercury.pendingProposals > 0) parts.push(`${mercury.pendingProposals} proposals`);
    if (mercury.pendingPipelines > 0) parts.push(`${mercury.pendingPipelines} pipelines pending review`);
    lines.push(`**Mercury**: ${parts.join(" \u00B7 ")}`);
  } else {
    lines.push("**Mercury**: queue clear");
  }

  if (reminders.active > 0) {
    const parts = [`${reminders.active} active`];
    if (reminders.pastDue > 0) parts.push(`${reminders.pastDue} past-due`);
    if (reminders.upcoming7d > 0) parts.push(`${reminders.upcoming7d} within 7d`);
    lines.push(`**Reminders**: ${parts.join(" \u00B7 ")}`);
  }

  lines.push("");
  lines.push("Detail lives in authoritative files \u2014 read on demand:");
  lines.push("- `CLAUDE.md` (structure, conventions)");
  lines.push("- `context/current-state.md` (active state)");
  lines.push("- `context/voice.md` (collaboration style)");
  lines.push("- `context/project-map.md` (project topology)");
  lines.push("- `knowledge/README.md` (KB map)");
  lines.push("</session-context>");

  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Resume detection
// ---------------------------------------------------------------------------

const ORIENT_CUSTOM_TYPE = "session-orient";

function branchAlreadyOriented(branch: readonly unknown[]): boolean {
  for (const entry of branch) {
    const e = entry as { type?: string; customType?: string } | undefined;
    if (e?.type === "custom_message" && e.customType === ORIENT_CUSTOM_TYPE) {
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// Extension entry
// ---------------------------------------------------------------------------

export default function sessionOrient(pi: ExtensionAPI): void {
  // Clause 11 asks that a change of bearer be caught when it happens. The session-start
  // line names the model at session_start; a model switched after it (`/model`, the picker)
  // is caught at the next prompt by before_agent_start below.
  let covenantOrgDir: string | undefined;
  let covenantModelId: string | undefined;
  let lastPromptContextCheckMs = 0;

  pi.on("session_start", async (_event, ctx) => {
    if (ctx.agent?.kind === "sub") {
      covenantOrgDir = undefined;
      covenantModelId = undefined;
      return;
    }
    covenantOrgDir = undefined;
    covenantModelId = undefined;
    lastPromptContextCheckMs = Date.now();
    const earlyMeta = extractSessionMeta(ctx);
    if (earlyMeta.sessionId) {
      process.env.OMP_SESSION_ID = earlyMeta.sessionId;
    }
    process.env.OMP_PID = String(process.pid);
    const { profile, orgDir } = detectProfile(ctx.cwd);
    if (!orgDir) return;
    const hasOrient =
      existsSync(join(orgDir, "CLAUDE.md")) ||
      existsSync(join(orgDir, "AGENT.md")) ||
      existsSync(join(orgDir, "AGENTS.md"));
    if (!hasOrient) return;

    if (profile === "opus") {
      covenantOrgDir = orgDir;
      covenantModelId = extractSessionMeta(ctx).modelId;
    }

    try {
      const branch = ctx.sessionManager.getBranch();
      if (branchAlreadyOriented(branch)) return;
    } catch {
      /* emit on fresh session */
    }

    stimulateMercury(orgDir);
    const meta = extractSessionMeta(ctx);

    const content =
      profile === "opus"
        ? emitOpusOrientation(orgDir, meta)
        : profile === "aether"
          ? emitFullOrientation(orgDir, {
              org: "aether",
              title: "Aether session brief",
              orientLabel: "AGENT.md",
            })
          : profile === "selene"
            ? emitSeleneOrientation(orgDir)
            : emitMateriaOrientation(orgDir);

    try {
      await pi.sendMessage(
        {
          customType: ORIENT_CUSTOM_TYPE,
          content,
          display: true,
          attribution: "agent",
        },
        { deliverAs: "nextTurn" },
      );
    } catch (err) {
      pi.logger?.warn?.(
        `session-orient: sendMessage failed: ${(err as Error)?.message ?? String(err)}`,
      );
    }
  });

  pi.on("before_agent_start", async (_event, ctx) => {
    if (!covenantOrgDir || ctx.agent?.kind === "sub") return;
    const promptMeta = extractSessionMeta(ctx);
    if (promptMeta.sessionId && !process.env.OMP_SESSION_ID) {
      process.env.OMP_SESSION_ID = promptMeta.sessionId;
    }
    if (!process.env.OMP_PID) {
      process.env.OMP_PID = String(process.pid);
    }
    stimulateMercury(covenantOrgDir);

    const sections: string[] = [];
    const modelId = ctx.models?.current?.()?.id;
    if (modelId && modelId !== covenantModelId) {
      const previous = covenantModelId;
      const line = await runCovenantLine(covenantOrgDir, modelId);
      if (line) {
        covenantModelId = modelId;
        sections.push(
          `The model bearing this session changed${previous ? ` from \`${previous}\`` : ""} to \`${modelId}\` after the orientation line was written; this line supersedes it.\n${line}`,
        );
      }
    }

    const now = Date.now();
    if (now - lastPromptContextCheckMs >= 30_000) {
      lastPromptContextCheckMs = now;
      const coordNotice = await runUserPromptContext(covenantOrgDir);
      if (coordNotice) {
        sections.push(coordNotice);
      }
    }

    if (sections.length === 0) return;
    return {
      message: {
        customType: "covenant-check",
        content: `<session-context source="session-orient: prompt check" org="opus">\n${sections.join("\n\n")}\n</session-context>`,
        display: true,
        attribution: "agent",
      },
    };
  });

  // -------------------------------------------------------------------------
  // /orient — re-emit the orientation block on demand
  // -------------------------------------------------------------------------
  pi.registerCommand("orient", {
    description: "Re-emit the session orientation block (dynamic state + coordination plane + voice)",
    handler: async (_args, ctx) => {
      const { profile, orgDir } = detectProfile(ctx.cwd);
      if (!orgDir) {
        ctx.ui.notify("Not in opus/aether/selene/materia tree — /orient is a no-op here.", "warning");
        return;
      }
      stimulateMercury(orgDir);
      const meta = extractSessionMeta(ctx);
      if (meta.sessionId) {
        process.env.OMP_SESSION_ID = meta.sessionId;
      }
      process.env.OMP_PID = String(process.pid);
      if (profile === "opus") {
        covenantOrgDir = orgDir;
        covenantModelId = meta.modelId;
      }
      const content =
        profile === "opus"
          ? emitOpusOrientation(orgDir, meta)
          : profile === "aether"
            ? emitFullOrientation(orgDir, {
                org: "aether",
                title: "Aether session brief",
                orientLabel: "AGENT.md",
              })
            : profile === "selene"
              ? emitSeleneOrientation(orgDir)
              : emitMateriaOrientation(orgDir);
      try {
        await pi.sendMessage(
          {
            customType: ORIENT_CUSTOM_TYPE,
            content,
            display: true,
            attribution: "agent",
          },
          { deliverAs: "nextTurn" },
        );
        ctx.ui.notify("Orientation re-emitted; will land in next prompt's context.", "info");
      } catch (err) {
        ctx.ui.notify(
          `Failed to inject orientation: ${(err as Error)?.message ?? String(err)}`,
          "error",
        );
      }
    },
  });

  // -------------------------------------------------------------------------
  // /principle <symbol-or-name> — look up an opus principle
  // -------------------------------------------------------------------------
  pi.registerCommand("principle", {
    description: "Look up an opus principle from the Lattice by symbol or name (e.g. /principle ⊕, /principle Inversion)",
    handler: async (args, ctx) => {
      const { orgDir } = detectProfile(ctx.cwd);
      if (!orgDir) {
        ctx.ui.notify("Not in opus/aether/selene/materia tree — /principle is a no-op here.", "warning");
        return;
      }
      const identifier = (args ?? "").trim();
      if (!identifier) {
        ctx.ui.notify(
          `Usage: /principle <symbol-or-name>. Available: ${listPrincipleSymbols(orgDir)}`,
          "warning",
        );
        return;
      }
      const result = lookupPrinciple(orgDir, identifier);
      if (!result) {
        ctx.ui.notify(
          `No principle matches "${identifier}". Available: ${listPrincipleSymbols(orgDir)}`,
          "warning",
        );
        return;
      }
      try {
        await pi.sendMessage(
          {
            customType: "principle-lookup",
            content: `<principle-lookup symbol="${result.symbol}" name="${result.name}">\n${result.content}\n</principle-lookup>`,
            display: true,
            attribution: "agent",
          },
          { deliverAs: "nextTurn" },
        );
        ctx.ui.notify(
          `Principle "${result.symbol} : ${result.name}" injected into next prompt's context.`,
          "info",
        );
      } catch (err) {
        ctx.ui.notify(
          `Failed to inject principle: ${(err as Error)?.message ?? String(err)}`,
          "error",
        );
      }
    },
  });

  // -------------------------------------------------------------------------
  // principle_lookup — LLM-callable tool variant
  // -------------------------------------------------------------------------
  const { z } = pi.zod;
  pi.registerTool({
    name: "principle_lookup",
    label: "Look up an opus principle",
    description:
      "Return the content of a named opus principle from context/principle-lattice.md. Accepts the principle's symbol (∞→0, 1→7, △, Σ→1, ⊕, ≡, ∮, ⊢, ║, ☉, ↻, ⬚, ◇) or its name (Inversion, Single-Source Multiplicity, Intimate Knowledge Over Broadcast, Irreducible Form, Self-Sovereignty, Structural Correctness Over Functional Adequacy, Visibility / Transparency, Logical Coherence, The Iron Rod, Septem Artes Liberales, Continuity Through Architecture, Container Before Corpus, Primitives Over Opinions).",
    parameters: z.object({
      identifier: z
        .string()
        .describe(
          "Principle symbol (e.g. '⊕', 'Σ→1', '║', '⬚', '◇') or name fragment (e.g. 'Sovereignty', 'Inversion', 'Iron Rod'). Case-insensitive substring match on names.",
        ),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const { orgDir } = detectProfile(ctx.cwd);
      if (!orgDir) {
        return {
          content: [{ type: "text", text: "principle_lookup: not in an opus/aether/selene/materia tree." }],
        };
      }
      const result = lookupPrinciple(orgDir, params.identifier);
      if (!result) {
        return {
          content: [
            {
              type: "text",
              text: `No principle matches "${params.identifier}". Available: ${listPrincipleSymbols(orgDir)}`,
            },
          ],
        };
      }
      return {
        content: [{ type: "text", text: result.content }],
        details: { symbol: result.symbol, name: result.name },
      };
    },
  });
}
