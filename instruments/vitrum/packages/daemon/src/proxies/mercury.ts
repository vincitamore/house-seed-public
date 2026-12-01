// ─────────────────────────────────────────────────────────────────────────────
// proxies/mercury.ts — the Mercury state-file proxy. Byte-faithful port of the
// legacy Rust handlers (src-tauri/src/server/mercury.rs): READ Mercury's state
// files under <orgRoot>/instruments/mercury/ (health / state / log) and WRITE its
// control surface (halt / sleep / wake sentinels, engine field in state.json).
//
// File map (path → concern):
//   mercury.health.json  → readHealth        (heartbeat probe + staleness)
//   mercury.state.json   → readStatus / setEngine
//   package.json         → readStatus (version)
//   mercury.log          → readLog
//   mercury.halt         ← writeHalt         (sovereign halt sentinel)
//   mercury.wake         ← toggleSleep       (when dreaming → wake)
//                        ← writeWake         (UNCONDITIONAL wake, regardless of phase)
//   mercury.sleep        ← toggleSleep       (when awake → force sleep)
//                        ← writeDream        (UNCONDITIONAL force-dream, recipe-guarded)
//
// The wake/dream additions are the examen mercury_wake / mercury_dream successors
// (tranche 2). Unlike toggleSleep (a phase-dependent /sleep toggle), these write
// their sentinel REGARDLESS of phase — examen wrote both unconditionally
// (examen/src/index.ts handleMercuryWake:2027 / handleMercuryDream:2039). Mercury's
// readers (loop.ts checkWake:228 / checkSleep:252) test only file EXISTENCE and
// immediately rmSync — the payload byte content is never read, so the fixed
// "…from vitrum" payloads here are a convention (matching writeHalt/toggleSleep),
// not a behavior contract. See the tranche-2 dream-recipe caveat on writeDream.
//
// Every function returns a WIRE-SHAPED object whose key ORDER matches the Rust
// serde struct field order, using `undefined` for `skip_serializing_if =
// "Option::is_none"` fields (JSON.stringify omits them) and `null` for Option
// fields WITHOUT that attribute (serialized as null). The routes wrap the result
// in json() — the object here is exactly what serde_json::to_vec would emit.
// ─────────────────────────────────────────────────────────────────────────────

import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';

// ── coercions mirroring serde Option<T>::unwrap_or / skip_serializing_if ──────
const numOr = (v: unknown, d: number): number => (typeof v === 'number' ? v : d);
const strOr = (v: unknown, d: string): string => (typeof v === 'string' ? v : d);
const boolOr = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);
const numOrU = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined);
const strOrU = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
const boolOrU = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined);
const strOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/** A non-null, non-array object (serde would deserialize a struct only from this;
 *  anything else fails the whole parse → the parse-fail branch). */
function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function mercuryDir(orgRoot: string): string {
  return join(orgRoot, 'instruments', 'mercury');
}

// ── health ────────────────────────────────────────────────────────────────────

export interface MercuryHealthWire {
  available: boolean;
  healthy: boolean;
  phase?: string;
  timestamp?: string;
  staleSec: number | null; // NO skip_serializing_if → always present (null when absent)
  bpm?: number;
  dreaming?: boolean;
  pipelineRunning?: boolean;
  sleeping: boolean;
  startedAt?: string;
  delta?: MercuryDeltaWire;
  git?: MercuryGitWire;
}
interface MercuryDeltaWire {
  newInbox: number;
  modifiedTasks: number;
  newKB: number;
  newPipelines: number;
  hoursSinceLastCycle: number;
  meaningful: boolean;
}
interface MercuryGitWire {
  branch: string;
  dirty: number;
  ahead: number;
  behind: number;
  lastCommitSubject: string;
  lastCommitTime: string;
}

/** RFC3339 with a mandatory timezone (Z or ±HH:MM), the shape chrono's
 *  parse_from_rfc3339 accepts. Fractional seconds optional. */
const RFC3339_TZ = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
/** Naive local datetime, chrono format "%Y-%m-%dT%H:%M:%S" (no tz, no fraction). */
const NAIVE_DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;

/**
 * Seconds elapsed since `ts`, replicating mercury.rs's two-branch parse: try
 * RFC3339 (with tz) first, then a naive local datetime; else null. JS `Date`
 * parses a tz-less "YYYY-MM-DDTHH:MM:SS" as LOCAL time — matching chrono's
 * NaiveDateTime + Local::now() comparison. Value is a parity-IGNORE path (wall
 * clock); the null-vs-number DISTINCTION is what the health card depends on.
 */
export function computeStaleSec(ts: unknown, nowMs: number = Date.now()): number | null {
  if (typeof ts !== 'string') return null;
  if (RFC3339_TZ.test(ts)) {
    const ms = Date.parse(ts);
    if (!Number.isNaN(ms)) return (nowMs - ms) / 1000;
  }
  if (NAIVE_DT.test(ts)) {
    const ms = new Date(ts).getTime(); // tz-less → local
    if (!Number.isNaN(ms)) return (nowMs - ms) / 1000;
  }
  return null;
}

const HEALTH_MISSING: MercuryHealthWire = { available: false, healthy: false, staleSec: null, sleeping: false };
const HEALTH_PARSE_FAIL: MercuryHealthWire = { available: true, healthy: false, staleSec: null, sleeping: false };

export function readHealth(orgRoot: string, nowMs: number = Date.now()): MercuryHealthWire {
  const path = join(mercuryDir(orgRoot), 'mercury.health.json');
  let content: string;
  try {
    content = readFileSync(path, 'utf8');
  } catch {
    return { ...HEALTH_MISSING };
  }
  let h: unknown;
  try {
    h = JSON.parse(content);
  } catch {
    return { ...HEALTH_PARSE_FAIL };
  }
  if (!isObj(h)) return { ...HEALTH_PARSE_FAIL };

  const staleSec = computeStaleSec(h.timestamp, nowMs);
  const intervalSec = numOr(h.intervalMs, 0) / 1000;
  const threshold = Math.max(120, intervalSec * 2.5);
  const healthy = staleSec !== null ? staleSec < threshold : false;
  const sleeping = h.phase === 'dreaming' || h.phase === 'drowsy';

  const delta: MercuryDeltaWire | undefined = isObj(h.delta)
    ? {
        newInbox: numOr(h.delta.newInbox, 0),
        modifiedTasks: numOr(h.delta.modifiedTasks, 0),
        newKB: numOr(h.delta.newKB, 0),
        newPipelines: numOr(h.delta.newPipelines, 0),
        hoursSinceLastCycle: numOr(h.delta.hoursSinceLastCycle, 0),
        meaningful: boolOr(h.delta.meaningful, false),
      }
    : undefined;

  const git: MercuryGitWire | undefined = isObj(h.git)
    ? {
        branch: strOr(h.git.branch, 'unknown'),
        dirty: numOr(h.git.dirty, 0),
        ahead: numOr(h.git.ahead, 0),
        behind: numOr(h.git.behind, 0),
        lastCommitSubject: strOr(h.git.lastCommitSubject, ''),
        lastCommitTime: strOr(h.git.lastCommitTime, ''),
      }
    : undefined;

  return {
    available: true,
    healthy,
    phase: strOrU(h.phase),
    timestamp: strOrU(h.timestamp),
    staleSec,
    bpm: numOrU(h.bpm),
    dreaming: boolOrU(h.dreaming),
    pipelineRunning: boolOrU(h.pipelineRunning),
    sleeping,
    startedAt: strOrU(h.startedAt),
    delta,
    git,
  };
}

// ── status ──────────────────────────────────────────────────────────────────

export interface MercuryStatusWire {
  available: boolean;
  version?: string;
  state?: MercuryStateWire;
}
interface MercuryStateWire {
  stateVersion: number;
  lastSaved: string;
  dream: {
    pipelineRunning: boolean;
    pipelineStarted: string | null;
    totalDreams: number;
    lastActionTimes: Record<string, unknown>;
    lastCycleEnded?: string;
  };
  heartbeat?: { phase: string; intervalMs: number; bpm: number };
  lastNotification: { type: string; path: string; detail: string; timestamp: string } | null;
  lastActivity: { type: string; detail: string; timestamp: string } | null;
  windowedTriggerCount: number;
  permanentTriggerCount: number;
  lastSmsId: number;
  queryEngine?: string;
}

function readVersion(orgRoot: string): string | undefined {
  try {
    const pkg: unknown = JSON.parse(readFileSync(join(mercuryDir(orgRoot), 'package.json'), 'utf8'));
    return isObj(pkg) ? strOrU(pkg.version) : undefined;
  } catch {
    return undefined;
  }
}

function objLen(v: unknown): number {
  return isObj(v) ? Object.keys(v).length : 0;
}

export function readStatus(orgRoot: string): MercuryStatusWire {
  const version = readVersion(orgRoot);
  const statePath = join(mercuryDir(orgRoot), 'mercury.state.json');

  let content: string;
  try {
    content = readFileSync(statePath, 'utf8');
  } catch {
    return { available: version !== undefined, version, state: undefined };
  }
  let s: unknown;
  try {
    s = JSON.parse(content);
  } catch {
    return { available: version !== undefined, version, state: undefined };
  }
  if (!isObj(s)) return { available: version !== undefined, version, state: undefined };

  const dream = isObj(s.dream) ? s.dream : undefined;
  const hb = isObj(s.heartbeat) ? s.heartbeat : undefined;
  const notif = s.lastNotification;
  const act = s.lastActivity;

  const state: MercuryStateWire = {
    stateVersion: numOr(s.version, 0),
    lastSaved: strOr(s.lastSaved, ''),
    dream: {
      pipelineRunning: boolOr(dream?.pipelineRunning, false),
      pipelineStarted: strOrNull(dream?.pipelineStarted),
      totalDreams: numOr(dream?.totalDreams, 0),
      lastActionTimes: isObj(dream?.lastActionTimes) ? dream.lastActionTimes : {},
      lastCycleEnded: strOrU(dream?.lastCycleEnded),
    },
    heartbeat: hb
      ? { phase: strOr(hb.phase, 'unknown'), intervalMs: numOr(hb.intervalMs, 0), bpm: numOr(hb.bpm, 0) }
      : undefined,
    lastNotification: isObj(notif)
      ? {
          type: strOr(notif.type, ''),
          path: strOr(notif.path, ''),
          detail: strOr(notif.detail, ''),
          timestamp: strOr(notif.timestamp, ''),
        }
      : null,
    lastActivity: isObj(act)
      ? { type: strOr(act.type, ''), detail: strOr(act.detail, ''), timestamp: strOr(act.timestamp, '') }
      : null,
    windowedTriggerCount: objLen(s.windowed),
    permanentTriggerCount: objLen(s.permanent),
    lastSmsId: numOr(s.lastSmsId, 0),
    queryEngine: strOrU(s.queryEngine),
  };

  return { available: true, version, state };
}

// ── log ─────────────────────────────────────────────────────────────────────

export interface MercuryLogEntryWire {
  timestamp: string;
  action: string;
  source: string;
  triggerType: string;
  detail: string;
}
export interface MercuryLogWire {
  entries: MercuryLogEntryWire[];
  total: number;
}

/** Rust `str::splitn(n, sep)`: at most n parts, the last holding the remainder
 *  (JS String.split(sep, limit) DROPS the remainder — hence this helper). */
function splitn(s: string, sep: string, n: number): string[] {
  const out: string[] = [];
  let rest = s;
  while (out.length < n - 1) {
    const i = rest.indexOf(sep);
    if (i < 0) break;
    out.push(rest.slice(0, i));
    rest = rest.slice(i + sep.length);
  }
  out.push(rest);
  return out;
}

/** Parse one mercury.log line (mercury.rs::parse_log_line). 4-part
 *  "TS | ACTION | SOURCE:TYPE | DETAIL" or 3-part "TS | ACTION | DETAIL";
 *  fewer than 3 parts → null (dropped). */
export function parseLogLine(line: string): MercuryLogEntryWire | null {
  const parts = splitn(line, ' | ', 4);
  if (parts.length < 3) return null;
  const timestamp = parts[0].trim();
  const action = parts[1].trim();
  if (parts.length === 3) {
    return { timestamp, action, source: '', triggerType: '', detail: parts[2].trim() };
  }
  const sourceType = parts[2].trim();
  const detail = parts[3].trim();
  const colon = sourceType.indexOf(':');
  const [source, triggerType] =
    colon >= 0 ? [sourceType.slice(0, colon), sourceType.slice(colon + 1)] : [sourceType, ''];
  return { timestamp, action, source, triggerType, detail };
}

export function readLog(orgRoot: string, limit: number = 50): MercuryLogWire {
  const path = join(mercuryDir(orgRoot), 'mercury.log');
  let content: string;
  try {
    content = readFileSync(path, 'utf8');
  } catch {
    return { entries: [], total: 0 };
  }
  const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const total = lines.length;
  // rev().take(limit).filter_map(parse) — take the last `limit` lines newest-first,
  // THEN drop unparseable ones (so entries.length may be < limit).
  const taken = lines.slice().reverse().slice(0, Math.max(0, limit));
  const entries: MercuryLogEntryWire[] = [];
  for (const line of taken) {
    const e = parseLogLine(line);
    if (e) entries.push(e);
  }
  return { entries, total };
}

// ── writes (control surface) ──────────────────────────────────────────────────

/** POST /halt → write the sovereign halt sentinel (byte-exact payload). */
export function writeHalt(orgRoot: string): { ok: boolean } {
  try {
    writeFileSync(join(mercuryDir(orgRoot), 'mercury.halt'), 'halted from vitrum');
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

function readIsDreaming(orgRoot: string): boolean {
  try {
    const h: unknown = JSON.parse(readFileSync(join(mercuryDir(orgRoot), 'mercury.health.json'), 'utf8'));
    if (!isObj(h)) return false;
    return h.phase === 'dreaming' || h.phase === 'drowsy';
  } catch {
    return false;
  }
}

/**
 * POST /sleep → toggle. Reads health phase: if dreaming/drowsy, write the
 * `mercury.wake` sentinel (→ sleeping:false); else write `mercury.sleep`
 * (→ sleeping:true). On write failure, ok:false with the PRE-toggle sleeping
 * value (mercury.rs's error arms).
 */
export function toggleSleep(orgRoot: string): { ok: boolean; sleeping: boolean } {
  const dir = mercuryDir(orgRoot);
  if (readIsDreaming(orgRoot)) {
    try {
      writeFileSync(join(dir, 'mercury.wake'), 'woken from vitrum');
      return { ok: true, sleeping: false };
    } catch {
      return { ok: false, sleeping: true };
    }
  }
  try {
    writeFileSync(join(dir, 'mercury.sleep'), 'forced to sleep from vitrum');
    return { ok: true, sleeping: true };
  } catch {
    return { ok: false, sleeping: false };
  }
}

/**
 * POST /engine → patch queryEngine in mercury.state.json via tmp+rename (atomic,
 * matching Mercury's own StateManager). engine normalized to "local" iff the
 * request is exactly "local", else "claude". Any read/parse/write failure →
 * {ok:false, engine:"claude"} (mercury.rs's error arms). The rewrite is
 * 2-space-pretty JSON with the parsed key order preserved.
 */
export function setEngine(orgRoot: string, requested: string): { ok: boolean; engine: string } {
  const engine = requested === 'local' ? 'local' : 'claude';
  const statePath = join(mercuryDir(orgRoot), 'mercury.state.json');

  let content: string;
  try {
    content = readFileSync(statePath, 'utf8');
  } catch {
    return { ok: false, engine: 'claude' };
  }
  let state: unknown;
  try {
    state = JSON.parse(content);
  } catch {
    return { ok: false, engine: 'claude' };
  }
  if (!isObj(state)) return { ok: false, engine: 'claude' };
  state.queryEngine = engine;

  const tmpPath = statePath.replace(/\.json$/, '.json.tmp'); // with_extension("json.tmp")
  try {
    writeFileSync(tmpPath, JSON.stringify(state, null, 2));
    renameSync(tmpPath, statePath);
    return { ok: true, engine };
  } catch {
    return { ok: false, engine: 'claude' };
  }
}

// ── wake / dream (tranche-2 additions — examen mercury_wake/_dream successors) ──

/**
 * POST /wake → write the `mercury.wake` sentinel UNCONDITIONALLY (examen
 * handleMercuryWake:2027, which wrote it regardless of phase). This is the
 * deliberate NON-toggle: `toggleSleep` only reaches the wake sentinel when the
 * phase is dreaming/drowsy, so "wake regardless of phase" is unreachable through
 * /sleep. Mercury's checkWake (loop.ts:228) consumes the file on the next cycle
 * (records external stimulus; prevents drift into dreaming / interrupts a decaying
 * heartbeat) — it never reads the payload, so the fixed string is a convention.
 */
export function writeWake(orgRoot: string): { ok: boolean } {
  try {
    writeFileSync(join(mercuryDir(orgRoot), 'mercury.wake'), 'woken from vitrum');
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

/**
 * Mercury's Rubedo dream allowlist, replicated from
 * `instruments/mercury/src/governance.ts` `ALLOWED_RECIPES` (2026-07 snapshot).
 *
 * PROVENANCE / DRIFT: the daemon does NOT import the mercury package — mercury
 * is a separate instrument whose src is PROTECTED and whose typecheck must not
 * couple to the daemon's. Hardcode-with-provenance is the ratified pattern for a
 * cross-instrument constant (same shape as the graph-shape constants). A change
 * to governance.ts `ALLOWED_RECIPES` must be mirrored here; this divergence risk
 * is flagged in the tranche-2 summary. Mirrors governance.ts:125-133.
 */
export const ALLOWED_DREAM_RECIPES: readonly string[] = [
  'knowledge-consolidation',
  'dream-digest',
  'gather-synthesize',
  'substrate-health',
  'distill',
  'intent-learning',
  'self-orient',
];

export interface WriteDreamResult {
  ok: boolean;
  dreaming: boolean;
  recipe: string | null;
  /** Only present on the allowlist-rejection arm — no sentinel was written. */
  error?: string;
}

/**
 * POST /dream → force Mercury into its dreaming phase by writing the
 * `mercury.sleep` sentinel UNCONDITIONALLY (examen handleMercuryDream:2039, which
 * wrote it regardless of phase — the "force-dream-while-dreaming" case that the
 * phase-dependent /sleep toggle cannot express). Mercury's checkSleep (loop.ts:252)
 * consumes the file and calls forceDreaming() on the next cycle.
 *
 * RECIPE CAVEAT (exhibited, not papered over): the optional `recipe` is a GUARD +
 * an advisory hint, NOT a targeted recipe dispatch. Mercury has no
 * recipe-parameterized dream-request reader — checkSleep only forces the DREAMING
 * PHASE, after which Mercury's OWN dreamDispatcher plans which recipes to run
 * (dreams.ts). So a recipe here does not run that recipe; it validates the caller's
 * intent against the Rubedo allowlist and is recorded in the (payload-ignored)
 * sentinel for provenance. An out-of-allowlist recipe is REFUSED with no write
 * (ok:false) — a fail-loud guard so `mercury dream --recipe assay` can't silently
 * imply a blocked recipe will run.
 */
export function writeDream(orgRoot: string, recipe?: string): WriteDreamResult {
  const r = recipe && recipe.trim() ? recipe.trim() : null;
  if (r !== null && !ALLOWED_DREAM_RECIPES.includes(r)) {
    return {
      ok: false,
      dreaming: false,
      recipe: r,
      error: `recipe '${r}' is not in Mercury's Rubedo dream allowlist (${ALLOWED_DREAM_RECIPES.join(', ')})`,
    };
  }
  const payload = r !== null ? `forced to dream from vitrum recipe=${r}` : 'forced to dream from vitrum';
  try {
    writeFileSync(join(mercuryDir(orgRoot), 'mercury.sleep'), payload);
    return { ok: true, dreaming: true, recipe: r };
  } catch {
    return { ok: false, dreaming: false, recipe: r };
  }
}
