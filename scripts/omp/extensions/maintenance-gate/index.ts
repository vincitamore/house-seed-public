/**
 * maintenance-gate
 *
 * Port of ~/.claude/hooks/stop-maintenance-check.py to omp. Uses the
 * `turn_end` event + `pi.sendUserMessage(...)` to synthesize a
 * continuation turn whenever a long session is about to yield control
 * without having captured its work. The synthesized turn becomes the
 * "block" — operator does not get the prompt back until the agent
 * either performs maintenance or explicitly states the override phrase.
 *
 * Paired with the `maintenance-vigilance` TTSR rule
 * (~/.omp/agent/rules/maintenance-vigilance.md) which provides a
 * mid-stream catch via the runtime's abort/inject/continue machinery.
 *
 * Routing:
 *   house    — session cwd contains /documents/<house>
 *   aether   — session cwd contains /documents/aether
 *   materia  — session cwd contains /documents/materia
 *   other    — extension is a no-op
 *
 * Side effects (only when routed):
 *   - On every turn_end: touches ${ORG_DIR}/instruments/mercury/mercury.wake
 *     to stimulate the Mercury daemon heartbeat (mirrors the Python version).
 *
 * Release conditions (aligned with ~/.claude/hooks/stop-maintenance-check.py
 * post-Fable opus branch, 2026-07-03):
 *   - Session entry count below TRIVIAL_ENTRY_THRESHOLD (always suppresses)
 *   - The assistant said the override phrase (NO_MAINT_PHRASE) recently
 *     — THIS IS THE ONLY CONTENT RELEASE for opus. Capture writes are a
 *     SOFT acknowledgment in the prompt, never a hard suppress. The old
 *     "captured anything ⇒ silent" gate conflated "wrote a file" with
 *     "did ALL maintenance" and current-state.md rotted for weeks.
 *   - The gate fired recently (self-cooldown so it doesn't nag every turn)
 *   - Once-per-operator-turn disk key + 5-min wall-clock throttle
 *     (OMP-specific; Claude Code's Stop is once-per-stop by harness)
 *
 * Capture observation still runs (write/edit into capture roots, regula
 * CLI write verbs) so the prompt can say "you already wrote — good, but
 * that is NOT a release". It does not suppress the fire on opus.
 *
 * Re-entry: the synthesized continuation turn is guarded by `firingNow`
 * so the gate cannot fire on the immediately-following turn_end.
 */

import type { ExtensionAPI } from "@oh-my-pi/pi-coding-agent";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  statSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { homedir } from "node:os";

type Profile = "opus" | "materia" | "aether" | "other";

const NO_MAINT_PHRASE = "No maintenance needed";

// A turn is the unit of cadence. Setting these conservatively — the
// operator's stated preference is to err toward firing too often over
// firing too rarely, because lost insights are unrecoverable while
// over-firing only costs attention.
//
// The constant was calibrated 2026-05-19 against real session shapes — a
// 43-turn GBA-emulator session (6.5h) and shorter conversational sessions.
// Settled on 4 as a balance: chatty enough to surface reminders near the
// tail end of long context walks, sparse enough not to nag when the
// operator is mid-flow. Tune up if it feels noisy; down if reminders
// are getting lost in long-context work.
const TRIVIAL_ENTRY_THRESHOLD = 10;       // branch entries below which the session is too short to nag
const STALENESS_TURNS = 4;                // see calibration note above
const BRANCH_SCAN_WINDOW = 50;            // last N branch entries that branchSaysOverride scans; keeps cost bounded and gives the same rolling-window semantics

// Wall-clock throttle: a hard upper bound on fire rate that does not depend
// on closure state. Stored in a small JSON file under the org's mercury
// directory; read fresh at each turn_end so it survives any closure
// recreation between events (which is what caused the 2026-05-20 incident
// where 21 follow-ups stacked up in the operator's prompt buffer during a
// single streaming assistant message — turn_end apparently fires multiple
// times per agent-loop step in some configurations, and the JS closure
// holding `lastFireAtTurn` was being recreated between them).
//
// 5 minutes is conservative on purpose. Real "wrap-up" boundaries in an
// active session are rare events (once per major milestone); the
// turn-based staleness logic handles the typical case, and this clock
// only triggers as a safety net when turn-based suppression isn't working.
// Operator-ratified 2026-07-06: KEEP this secondary 5-min cap (net behavior
// "<=1 per turn AND <=1 per 5 min") over strict fire-every-turn.
const FIRE_THROTTLE_MS = 5 * 60 * 1000;

// examen MCP retired 2026-07-03 — org writes are regula/vitrum CLI or direct
// file Write/Edit. Soft capture observation rides CAPTURE_PATH_RE +
// REGULATE_WRITE_RE; nothing here hard-suppresses the opus gate.
//
// Match paths whose first folder segment is a capture root. Anchored on
// start-of-string OR a slash/backslash so that relative paths (the omp
// harness's normal shape — `knowledge/practices/foo.md`) match the same as
// absolute paths (`C:/.../knowledge/practices/foo.md`). The trailing
// slash is mandatory so that `knowledge.md` (a file at root) doesn't
// trigger and `my-knowledge-app/foo.md` (folder name with substring) doesn't either.
//
// Includes `context` — Claude Code's detector does, and current-state.md is
// explicitly named in the prompt as a capture path. Separators are one-or-more
// so JSON-escaped Windows paths (`opus\\tasks`) still match (2026-06-11 fix).
const CAPTURE_PATH_RE =
  /(?:^|[\/\\"'\[`]+)(inbox|tasks|knowledge|queries|reminders|context|forge[\/\\]+(?:proposals|handles|output|sessions))[\/\\]+/i;

// regula/vitrum CLI write verbs (Bash tool). Soft capture observation only —
// mirrors stop-maintenance-check.py's cli_write_pattern (2026-07-03).
const REGULATE_WRITE_RE =
  /(?:^|[\s"'`])(?:vitrum|regula)(?:\.exe)?[\s\S]{0,160}\b(?:inbox\s+(?:capture|promote|resolve|archive|move)|task\s+(?:create|update|complete|pause|block)|knowledge\s+(?:create|update)|reminder\s+(?:create|update|complete|snooze|dismiss))\b/i;

interface GateState {
  // Soft capture observation only (opus). Never hard-suppresses the gate;
  // used to append the "you already wrote — good, but that is NOT a release"
  // note in the prompt. -1 = never observed this session.
  captureObservedAtTurn: number;
  // Hard release: assistant said NO_MAINT_PHRASE. Fresh for STALENESS_TURNS.
  overrideObservedAtTurn: number;
  // turnCount of the most recent fire; the gate self-suppresses for
  // STALENESS_TURNS after firing so it doesn't nag every other turn.
  lastFireAtTurn: number;
  firingNow: boolean;
  turnCount: number;
  lastEditedOpEntryId: string;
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

function detectProfile(cwd: string): { profile: Profile; orgDir: string | null } {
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

/**
 * Persisted state file path. Stored alongside other mercury sentinels.
 */
function gateStatePath(orgDir: string): string {
  return join(orgDir, "instruments", "mercury", "maintenance-gate-state.json");
}

interface GateDiskState {
  /** Wall-clock ms of the most recent fire attempt (not landing in branch). */
  lastFireMs: number;
  /** Count of REAL operator prompts (user-role or user-attributed custom_message, non-gate)
   *  present in the branch at the most recent fire (-1 when never fired). */
  lastFiredOpMsgCount: number;
  /** Entry ID of the most recent real operator prompt at the last fire. */
  lastFiredOpEntryId?: string;
  /** Session ID of the most recent fire so concurrent sessions do not collide on count. */
  lastFiredSessionId?: string;
}

/**
 * Read disk state. Returns safe defaults on any error / missing file.
 */
function readGateState(orgDir: string): GateDiskState {
  try {
    const path = gateStatePath(orgDir);
    if (!existsSync(path)) return { lastFireMs: 0, lastFiredOpMsgCount: -1 };
    const data = JSON.parse(readFileSync(path, "utf-8")) as Partial<GateDiskState>;
    return {
      lastFireMs: typeof data.lastFireMs === "number" ? data.lastFireMs : 0,
      lastFiredOpMsgCount:
        typeof data.lastFiredOpMsgCount === "number" ? data.lastFiredOpMsgCount : -1,
      ...(typeof data.lastFiredOpEntryId === "string"
        ? { lastFiredOpEntryId: data.lastFiredOpEntryId }
        : {}),
      ...(typeof data.lastFiredSessionId === "string"
        ? { lastFiredSessionId: data.lastFiredSessionId }
        : {}),
    };
  } catch {
    return { lastFireMs: 0, lastFiredOpMsgCount: -1 };
  }
}

/**
 * Persist gate state synchronously. Done before the `pi.sendUserMessage`
 * await so concurrent turn_end handlers reading the file see the update
 * immediately. Best-effort: swallow write errors (the throttle and
 * branch-length checks are safety nets, not correctness-critical).
 */
function writeGateState(orgDir: string, state: GateDiskState): void {
  try {
    const dir = join(orgDir, "instruments", "mercury");
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(gateStatePath(orgDir), JSON.stringify(state, null, 2));
  } catch {
    /* swallow */
  }
}

/**
 * Append a Mercury hook-exec.jsonl entry for governance visibility.
 * Mercury's analytics aggregate by hook name — we use the Claude Code
 * legacy name "stop-maintenance-check" so existing aggregations keep
 * working without changes. The `runtime: "omp"` field distinguishes
 * these from the original Python hook's entries.
 */
function logGateFire(orgDir: string, durationMs: number): void {
  const logPath = join(orgDir, "instruments", "mercury", "hook-exec.jsonl");
  const entry = {
    ts: new Date().toISOString().replace(/\.\d{3}Z$/, ""),
    hook: "stop-maintenance-check",
    event: "Stop",
    exit_code: 2, // 2 mirrors Claude Code's "block decision" exit
    duration_ms: durationMs,
    error: null,
    runtime: "omp",
  };
  try {
    const dir = join(orgDir, "instruments", "mercury");
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    appendFileSync(logPath, JSON.stringify(entry) + "\n");
  } catch {
    /* best effort */
  }
}

function stimulateMercury(orgDir: string): void {
  const wakePath = join(orgDir, "instruments", "mercury", "mercury.wake");
  try {
    writeFileSync(wakePath, new Date().toISOString());
  } catch {
    /* best effort — Mercury may not be installed in every tree */
  }
}

function getDocumentedCrossCutting(orgDir: string): Set<string> {
  try {
    const readme = readFileSync(
      join(orgDir, "knowledge", "README.md"),
      "utf-8",
    );
    const rootMatch = readme.match(/## Root Level\n([\s\S]*?)(?=\n## |$)/);
    if (!rootMatch) return new Set();
    const names = [...rootMatch[1].matchAll(/`([^`]+\.md)`/g)].map((m) => m[1]);
    return new Set(names);
  } catch {
    return new Set();
  }
}

function checkKbOrganization(orgDir: string): string[] {
  const knowledgeDir = join(orgDir, "knowledge");
  if (!existsSync(knowledgeDir)) return [];
  try {
    const documented = getDocumentedCrossCutting(orgDir);
    const entries = readdirSync(knowledgeDir, { withFileTypes: true });
    return entries
      .filter(
        (e) =>
          e.isFile() &&
          e.name.endsWith(".md") &&
          e.name !== "README.md" &&
          !documented.has(e.name),
      )
      .map((e) => e.name.replace(/\.md$/, ""));
  } catch {
    return [];
  }
}

function buildReminder(
  profile: Profile,
  orgDir: string,
  opts: { capturedThisSession?: boolean } = {},
): string {
  const rootKb = checkKbOrganization(orgDir);
  const kbWarning =
    rootKb.length > 0
      ? `\n\n**KB Organization Alert:** ${rootKb.length} file(s) at knowledge root — move to subfolder or document in knowledge/README.md under '## Root Level'. Files: ${rootKb.slice(0, 5).join(", ")}${rootKb.length > 5 ? "..." : ""}`
      : "";

  if (profile === "opus" || profile === "aether") {
    // Mirror ~/.claude/hooks/stop-maintenance-check.py opus branch (post-Fable):
    // reflection at every long stop IS the discipline. Capture writes are a
    // soft note, not a release. Only the literal phrase releases.
    const capturedNote = opts.capturedThisSession
      ? "\n\n(You already wrote to a capture path this session — good, but that is NOT a release: confirm `context/current-state.md` and any resolutions are handled too.)"
      : "";

    return `<maintenance-gate>
Maintenance vigilance check — this session ran long. Reflect before stopping.

Did this session produce any of these? Capture / maintain now if so:

- Reusable insight \u2192 \`knowledge/<subfolder>/<topic>.md\`
- New craft for a tool/skill we own (a gotcha, contract, workflow, design rule) \u2192 update its skill (Claude Code: \`.claude/skills/<skill>/SKILL.md\`; OMP: the matching \`skill://\` surface)
- Decision needing operator input \u2192 \`inbox/decisions/<item>.md\`
- Bug to investigate \u2192 \`inbox/investigations/<item>.md\`
- Feature idea \u2192 \`inbox/ideas/<item>.md\`
- Unsorted capture \u2192 \`inbox/captures/<item>.md\`
- New task \u2192 \`tasks/<name>.md\`
- Time-bound item \u2192 \`reminders/<item>.md\`
- **Project status / focus shift \u2192 update \`context/current-state.md\`** — the surface that rots; check it explicitly
- Resolved a decision/investigation/idea this session? \u2192 flip \`status\`, add \`resolution\`, move to \`inbox/<type>/resolved/\` (resolution happens in the same breath as the work that resolves it)

When maintenance is genuinely done — or none was needed — the literal phrase \`${NO_MAINT_PHRASE}\` releases this check.${capturedNote}${kbWarning}
</maintenance-gate>`;
  }

  return `<maintenance-gate>
MAINTENANCE VIGILANCE CHECK

Before stopping, evaluate this session:

| Signal | Action if Present |
|--------|-------------------|
| New reusable insight/pattern | \u2192 knowledge/<subfolder>/<topic>.md |
| Project status changed | \u2192 Update context/current-state.md, CLAUDE.md, project-map.md |
| New task identified | \u2192 tasks/<name>.md |
| Question worth preserving | \u2192 queries/<question>.md |
| Cross-project pattern | \u2192 Add instantiation to principle lattice |
| Feature idea / future project | \u2192 inbox/ideas/<item>.md |
| Decision needed | \u2192 inbox/decisions/<item>.md |
| Bug to investigate | \u2192 inbox/investigations/<item>.md |
| Quick unsorted capture | \u2192 inbox/captures/<item>.md |
| KB file needs organization | \u2192 Move to appropriate subfolder |

If ANY apply: perform the maintenance NOW.
If NONE apply: state "${NO_MAINT_PHRASE}" and stop.

Be aggressive about capture \u2014 lost insights are unrecoverable.${kbWarning}
</maintenance-gate>`;
}

/**
 * Recursively collect every `string` value reachable from `value`,
 * concatenated with newlines. Tolerant of the event-shape variations
 * the omp harness has shipped (content as nested array of text parts,
 * content as a flat string at the message level, etc).
 */
function collectStrings(value: unknown, out: string[], depth = 0): void {
  if (depth > 6) return; // guard against pathological cycles
  if (value == null) return;
  if (typeof value === "string") {
    out.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const v of value) collectStrings(v, out, depth + 1);
    return;
  }
  if (typeof value === "object") {
    for (const v of Object.values(value as Record<string, unknown>)) {
      collectStrings(v, out, depth + 1);
    }
  }
}

function flattenText(value: unknown): string {
  const parts: string[] = [];
  collectStrings(value, parts);
  return parts.join("\n");
}

/**
 * Extract the role of a branch entry or message_end event. Tries:
 * - `.role` (flat shape)
 * - `.message.role` (SessionMessageEntry / MessageEndEvent)
 * - `type === "custom_message"` with `attribution === "user"` or `customType === "skill-prompt"`
 *   (how OMP persists user prompts that begin with a `/skill:...` invocation; they carry
 *   no `.role` field, which previously caused `countRealOperatorMsgsAfter` to return 0
 *   and defeated the once-per-operator-turn guard).
 */
function extractRole(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  if ("role" in value && typeof value.role === "string") return value.role;
  if (
    "message" in value &&
    value.message &&
    typeof value.message === "object" &&
    "role" in value.message &&
    typeof value.message.role === "string"
  ) {
    return value.message.role;
  }
  if (
    "type" in value &&
    value.type === "custom_message" &&
    (("attribution" in value && value.attribution === "user") ||
      ("customType" in value && value.customType === "skill-prompt"))
  ) {
    return "user";
  }
  return null;
}

/**
 * True when a `turn_end` event is an intermediate tool-calling step (or an
 * aborted/errored turn) rather than a terminal assistant stop.
 *
 * In `@oh-my-pi/pi-coding-agent`, `turn_end` fires after EVERY individual LLM call +
 * tool execution cycle inside the agent loop (`TurnEndEvent = { turnIndex, message, toolResults }`),
 * while `sendUserMessage(..., { deliverAs: "followUp" })` queues messages until the entire
 * tool loop finishes (`agent_end`). Firing the maintenance gate on a `turn_end` where
 * `toolResults.length > 0` or `stopReason === "toolUse"` enqueues followUps mid-flight
 * that stack up and flush back-to-back when the agent finally stops.
 */
function isNonStoppingTurn(event: unknown, branch?: readonly unknown[]): boolean {
  if (event && typeof event !== "object") return false;
  if (event && typeof event === "object") {
    if (
      "toolResults" in event &&
      Array.isArray(event.toolResults) &&
      event.toolResults.length > 0
    ) {
      return true;
    }
    if ("message" in event && event.message && typeof event.message === "object") {
      const msg = event.message;
      if ("stopReason" in msg) {
        const sr = msg.stopReason;
        if (sr === "toolUse" || sr === "tool_use" || sr === "aborted" || sr === "error") {
          return true;
        }
      }
      if ("content" in msg && Array.isArray(msg.content)) {
        for (const block of msg.content) {
          if (block && typeof block === "object" && "type" in block) {
            if (block.type === "toolCall" || block.type === "tool_use") return true;
          }
        }
      }
    }
  }
  if (branch && branch.length > 0) {
    for (let i = branch.length - 1; i >= 0; i--) {
      const entry = branch[i];
      const role = extractRole(entry);
      if (!role) continue;
      if (role === "toolResult") return true;
      if (
        role === "assistant" &&
        entry &&
        typeof entry === "object" &&
        "message" in entry &&
        entry.message &&
        typeof entry.message === "object" &&
        "stopReason" in entry.message &&
        (entry.message.stopReason === "toolUse" || entry.message.stopReason === "tool_use")
      ) {
        return true;
      }
      break;
    }
  }
  return false;
}

/**
 * Return the `.id` of the most recent real operator prompt (user-role or
 * user-attributed `custom_message`, excluding `<maintenance-gate>` injections),
 * or `"__none__"` if none exists.
 */
function lastRealOperatorEntryId(branch: readonly unknown[]): string {
  for (let i = branch.length - 1; i >= 0; i--) {
    const entry = branch[i];
    if (extractRole(entry) !== "user") continue;
    const text = flattenText(entry);
    if (text.includes("<maintenance-gate>")) continue;
    if (entry && typeof entry === "object" && "id" in entry && typeof entry.id === "string" && entry.id.length > 0) {
      return entry.id;
    }
    return `idx:${i}`;
  }
  return "__none__";
}

/**
 * Walk backward through the branch until the most recent user-role
 * message. Return true iff that message is one of the gate's own
 * `<maintenance-gate>` injections (i.e. we have already fired since
 * the operator's last real prompt).
 *
 * This is the primary "once-per-operator-turn" suppression: it does
 * not depend on closure state and does not care how long the current
 * operator turn runs (or how many internal `turn_end` events fire
 * inside it). Once the gate's followUp lands in the branch, every
 * subsequent turn_end during the same operator turn sees the followUp
 * as the most-recent user message and bails.
 *
 * Scans the full branch (terminates as soon as it finds the first
 * user-role message, which is fast — typically a few iterations from
 * the tail).
 */
function gateFiredSinceLastOperatorTurn(branch: readonly unknown[]): boolean {
  for (let i = branch.length - 1; i >= 0; i--) {
    const entry = branch[i];
    if (extractRole(entry) !== "user") continue;
    const text = flattenText(entry);
    return text.includes("<maintenance-gate>");
  }
  return false;
}

/**
 * Count real operator messages (user-role entries that are not gate
 * follow-up injections) at or after the given branch index. Used to
 * decide whether a new fire is warranted: only the operator producing
 * a fresh prompt should "unlock" the gate.
 *
 * This is the load-bearing check for queued-followUp scenarios. The
 * omp harness queues `sendUserMessage` calls and flushes them later
 * (sometimes 20+ minutes later in observed sessions). Between attempt
 * and persistence, the branch does NOT show the pending fire. Using
 * "branch length at last fire attempt" stored on disk gives a stable
 * reference point that does not depend on the followUp landing.
 */
function countRealOperatorMsgsAfter(branch: readonly unknown[], fromIdx: number): number {
  let count = 0;
  for (let i = Math.max(0, fromIdx); i < branch.length; i++) {
    const entry = branch[i];
    if (extractRole(entry) !== "user") continue;
    const text = flattenText(entry);
    if (text.includes("<maintenance-gate>")) continue;
    count++;
  }
  return count;
}

/**
 * Branch-walk override check — scans assistant messages in the branch
 * and releases on first hit of the override phrase. The role filter
 * matters: the gate's own injected reminder text (a user-role message)
 * literally contains the phrase as instructional copy, and that text
 * must NOT count as the operator's release. Uses defensive content
 * flattening so the assistant-content extraction survives shape drift.
 */
function branchSaysOverride(branch: readonly unknown[]): boolean {
  // Only walk the most recent BRANCH_SCAN_WINDOW entries. Combined with
  // the per-observation staleness check in turn_end, this gives a rolling
  // window: a release said many turns ago no longer suppresses, so on
  // long-running sessions the gate continues to nag at task boundaries
  // rather than going silent for the rest of the session.
  const start = Math.max(0, branch.length - BRANCH_SCAN_WINDOW);
  for (let i = branch.length - 1; i >= start; i--) {
    const entry = branch[i];
    if (extractRole(entry) !== "assistant") continue;
    const text = flattenText(entry);
    if (text.includes(NO_MAINT_PHRASE)) return true;
  }
  return false;
}

/**
 * Extract text from a `message_end` event payload. Defensive across
 * event-shape variations but still role-gated to assistant messages
 * (same rationale as branchSaysOverride above).
 */
function messageEndText(event: unknown): string {
  if (extractRole(event) !== "assistant") return "";
  return flattenText(event);
}

/**
 * Strip harness wrapper prefixes from tool names.
 *
 * Some omp deployments run under an outer harness that registers omp's
 * built-in and MCP tools with a `proxy_` prefix (e.g. `proxy_edit`,
 * `proxy_mcp__examen__inbox_capture`). The maintenance-gate matches on
 * unprefixed names, so we normalize before comparison. This is a no-op
 * for direct omp sessions.
 */
function normalizeToolName(name: string): string {
  return name.startsWith("proxy_") ? name.slice("proxy_".length) : name;
}

function pathFromToolInput(input: unknown): string {
  if (!input || typeof input !== "object") return "";
  // Common shapes: { file_path }, { path }, { target }, omp Write/Edit input.
  const obj = input as Record<string, unknown>;
  const candidates = [obj.file_path, obj.path, obj.target, obj.filePath];
  for (const c of candidates) {
    if (typeof c === "string") return c;
  }
  // Fallback: stringify so the regex can still scan nested fields.
  try {
    return JSON.stringify(obj);
  } catch {
    return "";
  }
}

function readObjField(obj: unknown, key: string): unknown {
  if (obj && typeof obj === "object" && key in obj) {
    return obj[key as keyof typeof obj];
  }
  return undefined;
}

function extractEditedPathsFromTurnMessage(message: unknown, cwd: string): string[] {
  const content = readObjField(message, "content");
  if (!Array.isArray(content)) return [];
  const out = new Set<string>();
  for (const block of content) {
    const bType = readObjField(block, "type");
    if (bType !== "toolCall" && bType !== "tool_use") continue;
    const rawName = readObjField(block, "name");
    const tn = normalizeToolName(typeof rawName === "string" ? rawName : "").toLowerCase();
    const args = readObjField(block, "arguments") ?? readObjField(block, "input");
    if (!args || typeof args !== "object") continue;
    if (tn === "write") {
      const p =
        readObjField(args, "path") ??
        readObjField(args, "file_path") ??
        readObjField(args, "filePath");
      if (typeof p === "string" && p.trim()) {
        out.add(p.trim());
      }
    } else if (tn === "edit") {
      const rawPatch = readObjField(args, "input");
      const patch = typeof rawPatch === "string" ? rawPatch : "";
      const headerRe = /^\[([^\]#\r\n]+)#([0-9A-Fa-f]{4})\]/gm;
      let m: RegExpExecArray | null;
      while ((m = headerRe.exec(patch)) !== null) {
        if (m[1]?.trim()) out.add(m[1].trim());
      }
      const directPath =
        readObjField(args, "path") ??
        readObjField(args, "file_path") ??
        readObjField(args, "filePath");
      if (typeof directPath === "string" && directPath.trim()) {
        out.add(directPath.trim());
      }
    }
  }
  return Array.from(out).map((p) =>
    /^[a-zA-Z]:[\\/]/.test(p) || p.startsWith("/") ? p : join(cwd, p),
  );
}

function observeCaptureInTurnMessage(message: unknown): boolean {
  const content = readObjField(message, "content");
  if (!Array.isArray(content)) return false;
  for (const block of content) {
    const bType = readObjField(block, "type");
    if (bType !== "toolCall" && bType !== "tool_use") continue;
    const rawName = readObjField(block, "name");
    const tn = normalizeToolName(typeof rawName === "string" ? rawName : "").toLowerCase();
    const args = readObjField(block, "arguments") ?? readObjField(block, "input");
    if (tn === "write" || tn === "edit" || tn === "eval") {
      const target = pathFromToolInput(args);
      if (target && CAPTURE_PATH_RE.test(target)) return true;
    } else if (tn === "bash" || tn === "executebash" || tn === "shell") {
      const cmd = pathFromToolInput(args);
      if (cmd && REGULATE_WRITE_RE.test(cmd)) return true;
    }
  }
  return false;
}

async function runPostEditChecks(
  orgDir: string,
  editedAbsPaths: string[],
  pi: ExtensionAPI,
): Promise<void> {
  const findings: string[] = [];
  const skillLintScript = join(orgDir, "scripts", "skill-lint", "edit-check.ts");
  const hasSkillLint = existsSync(skillLintScript);

  for (const absPath of editedAbsPaths) {
    if (!existsSync(absPath)) continue;
    const norm = absPath.replace(/\\/g, "/");

    // 1. JSON syntax verification (mirrors scripts/hooks/post-edit-verify.py)
    if (norm.toLowerCase().endsWith(".json")) {
      try {
        const raw = readFileSync(absPath, "utf-8");
        if (raw.trim().length === 0) {
          findings.push(`post-edit-verify: ${norm} is empty after write`);
        } else {
          JSON.parse(raw);
        }
      } catch (err) {
        findings.push(
          `post-edit-verify: Invalid JSON in ${norm}: ${(err as Error)?.message ?? String(err)}`,
        );
      }
    }

    // 2. Prompt-surface skill-lint check (mirrors scripts/hooks/post-edit-skill-lint.py)
    const isPromptSurface =
      norm.endsWith("/SKILL.md") ||
      norm.endsWith("/CLAUDE.md") ||
      norm.endsWith("/MEMORY.md") ||
      norm.includes("/.claude/agents/") ||
      norm.includes("/claude-code/agents/");
    if (hasSkillLint && isPromptSurface) {
      try {
        const content = readFileSync(absPath, "utf-8");
        const payload = JSON.stringify({
          tool_name: "Write",
          tool_input: { file_path: absPath, content },
        });
        const p = Bun.spawn(["bun", skillLintScript], {
          cwd: orgDir,
          stdin: "pipe",
          stdout: "pipe",
          stderr: "ignore",
          timeout: 15_000,
        });
        p.stdin.write(payload);
        p.stdin.end();
        const out = await new Response(p.stdout).text();
        if ((await p.exited) === 0 && out.trim()) {
          findings.push(out.trim());
        }
      } catch {
        /* fail-soft */
      }
    }
  }

  if (findings.length > 0) {
    try {
      await pi.sendMessage(
        {
          customType: "post-edit-check",
          content: `<post-edit-check>\n${findings.join("\n\n")}\n</post-edit-check>`,
          display: true,
          attribution: "agent",
        },
        { deliverAs: "aside" },
      );
    } catch {
      /* best effort */
    }
  }
}
function hasFreshWatchModeSentinel(sessionId?: string): boolean {
  if (process.env.OPUS_RESIDENT || process.env.HOUSE_RESIDENT_WORKER === "1") {
    return true;
  }
  const id = sessionId || process.env.OMP_SESSION_ID;
  if (!id) return false;
  const sessionsRoot = join(
    process.env.PI_CODING_AGENT_DIR || join(homedir(), ".omp", "agent"),
    "sessions",
  );
  if (!existsSync(sessionsRoot)) return false;
  try {
    const now = Date.now();
    for (const bucket of readdirSync(sessionsRoot)) {
      const bPath = join(sessionsRoot, bucket);
      let files: string[] = [];
      try {
        files = readdirSync(bPath);
      } catch {
        continue;
      }
      for (const name of files) {
        if (
          name.endsWith(".watch-mode") &&
          (name === `${id}.watch-mode` || name.endsWith(`_${id}.watch-mode`))
        ) {
          const st = statSync(join(bPath, name));
          if (now - st.mtimeMs < 12 * 3600 * 1000) return true;
        }
      }
    }
  } catch {
    /* non-fatal */
  }
  return false;
}


export default function maintenanceGate(pi: ExtensionAPI): void {
  let profile: Profile = "other";
  let orgDir: string | null = null;

  const state: GateState = {
    captureObservedAtTurn: -1,
    overrideObservedAtTurn: -1,
    lastFireAtTurn: -1,
    firingNow: false,
    turnCount: 0,
    lastEditedOpEntryId: "",
  };

  pi.on("session_start", async (_event, ctx) => {
    if (ctx.agent?.kind === "sub") {
      profile = "other";
      orgDir = null;
      return;
    }
    ({ profile, orgDir } = detectProfile(ctx.cwd));
  });

  // Pure observability hook (does NOT register `tool_call` or `tool_result`,
  // preserving `task.speculativeLaunch` per omp://tools/task.md).
  pi.on("tool_execution_start", async (event) => {
    if (!orgDir) return;
    const tn = normalizeToolName(event.toolName).toLowerCase();
    const rawArgs = readObjField(event, "args") ?? readObjField(event, "input");
    if (tn === "write" || tn === "edit" || tn === "eval") {
      const target = pathFromToolInput(rawArgs);
      if (target && CAPTURE_PATH_RE.test(target)) {
        state.captureObservedAtTurn = state.turnCount;
      }
      return;
    }
    if (tn === "bash" || tn === "executebash" || tn === "shell") {
      const cmd = pathFromToolInput(rawArgs);
      if (cmd && REGULATE_WRITE_RE.test(cmd)) {
        state.captureObservedAtTurn = state.turnCount;
      }
    }
  });

  // Catch the override phrase the moment streaming ends, independent of
  // when the assistant message lands in the branch. This eliminates the
  // turn_end branch-read timing race.
  pi.on("message_end", async (event) => {
    if (!orgDir) return;
    const text = messageEndText(event);
    if (text && text.includes(NO_MAINT_PHRASE)) {
      state.overrideObservedAtTurn = state.turnCount;
    }
  });

  pi.on("turn_end", async (event, ctx) => {
    if (!orgDir || ctx.agent?.kind === "sub") return;

    // Every turn_end advances the closure clock and stimulates Mercury's
    // heartbeat, even on intermediate tool-calling steps.
    state.turnCount++;
    stimulateMercury(orgDir);

    // Observe capture writes and run post-edit verification on completed tool steps.
    const evMsg = readObjField(event, "message");
    if (observeCaptureInTurnMessage(evMsg)) {
      state.captureObservedAtTurn = state.turnCount;
    }
    const editedPaths = extractEditedPathsFromTurnMessage(evMsg, ctx.cwd);
    if (editedPaths.length > 0) {
      state.lastEditedOpEntryId = lastRealOperatorEntryId(ctx.sessionManager.getBranch());
      await runPostEditChecks(orgDir, editedPaths, pi);
    }

    // Re-entry guard: the very next turn_end after we synthesize is ours.
    if (state.firingNow) {
      state.firingNow = false;
      return;
    }

    const branch = ctx.sessionManager.getBranch();

    // CRITICAL: In OMP, `turn_end` fires after every single LLM call + tool
    // execution round inside the agent loop. Never evaluate or fire the
    // stop-time maintenance gate while the agent is mid-tool-loop; only
    // evaluate when the turn is actually stopping (no tool calls / toolResults).
    if (isNonStoppingTurn(event, branch)) return;

    if (branch.length < TRIVIAL_ENTRY_THRESHOLD) return;

    // Direct check on the just-completed assistant message in `event`: if the
    // assistant already stated the release phrase in this final message, record
    // and return immediately without relying on message_end / branch timing.
    if (flattenText(event).includes(NO_MAINT_PHRASE)) {
      state.overrideObservedAtTurn = state.turnCount;
      return;
    }

    // Read persisted state ONCE up top.
    const diskState = readGateState(orgDir);
    const now = Date.now();

    // SAFETY NET 1: wall-clock throttle.
    if (
      diskState.lastFireMs > 0 &&
      now - diskState.lastFireMs < FIRE_THROTTLE_MS
    ) {
      return;
    }

    // PRIMARY once-per-operator-turn cap — closure-independent.
    // Key on BOTH the most recent real operator entry ID (`lastOpEntryId`)
    // and the per-session operator-prompt count (`opMsgCount`, >= 0 so even
    // a 0-count edge case is suppressed after firing once).
    const opMsgCount = countRealOperatorMsgsAfter(branch, 0);
    const lastOpEntryId = lastRealOperatorEntryId(branch);
    const sessionId =
      typeof ctx.sessionManager.getSessionId === "function"
        ? ctx.sessionManager.getSessionId()
        : undefined;
    // Resident / Agora watch-mode suppression: on pure room-delivery / watch-rearm
    // turns that did not edit files, stay quiet so standing residents never burn
    // turns on maintenance nags.
    if (
      hasFreshWatchModeSentinel(sessionId) &&
      state.lastEditedOpEntryId !== lastOpEntryId
    ) {
      return;
    }

    if (
      diskState.lastFiredOpEntryId &&
      diskState.lastFiredOpEntryId === lastOpEntryId
    ) {
      return;
    }
    if (
      diskState.lastFiredOpMsgCount >= 0 &&
      opMsgCount === diskState.lastFiredOpMsgCount &&
      (!diskState.lastFiredSessionId ||
        !sessionId ||
        diskState.lastFiredSessionId === sessionId)
    ) {
      return;
    }

    // SAFETY NET 2: branch walk for most-recent user message.
    if (gateFiredSinceLastOperatorTurn(branch)) return;
    // HARD RELEASE (opus + materia): override phrase only.
    // Capture writes do NOT suppress — they only annotate the prompt
    // (buildReminder capturedNote). Matches Claude Code stop hook post-Fable:
    // "The reflection at every long stop IS the discipline."
    const overrideFresh =
      state.overrideObservedAtTurn >= 0 &&
      state.turnCount - state.overrideObservedAtTurn < STALENESS_TURNS;
    const recentlyFired =
      state.lastFireAtTurn >= 0 &&
      state.turnCount - state.lastFireAtTurn < STALENESS_TURNS;

    if (overrideFresh) return;
    if (recentlyFired) return;

    // Fallback: scan the rolling branch window for the override phrase
    // (handles the case where message_end's text extraction missed it).
    if (branchSaysOverride(branch)) return;

    // Soft: session ever observed a capture write? Annotate prompt only.
    const capturedThisSession = state.captureObservedAtTurn >= 0;

    const fireStart = Date.now();
    state.firingNow = true;
    const previousLastFireAtTurn = state.lastFireAtTurn;
    state.lastFireAtTurn = state.turnCount;
    // Persist the wall-clock timestamp, op-msg count, op-entry id, and session id
    // synchronously before the sendUserMessage await.
    writeGateState(orgDir, {
      lastFireMs: fireStart,
      lastFiredOpMsgCount: opMsgCount,
      lastFiredOpEntryId: lastOpEntryId,
      ...(sessionId ? { lastFiredSessionId: sessionId } : {}),
    });
    const reminder = buildReminder(profile, orgDir, { capturedThisSession });
    try {
      await pi.sendUserMessage(reminder, { deliverAs: "followUp" });
      logGateFire(orgDir, Date.now() - fireStart);
    } catch (err) {
      // If synthesis fails, surface but don't crash the runner. The gate
      // degrades to a logged miss; next turn_end can still re-evaluate.
      pi.logger?.warn?.(
        `maintenance-gate: sendUserMessage failed: ${(err as Error)?.message ?? String(err)}`,
      );
      state.firingNow = false;
      state.lastFireAtTurn = previousLastFireAtTurn;
      // Roll back the persisted state so the failed attempt doesn't
      // eat the throttle window or block the operator-message check.
      writeGateState(orgDir, diskState);
    }
  });
}
