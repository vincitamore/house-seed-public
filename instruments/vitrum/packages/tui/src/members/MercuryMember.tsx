import { useEffect, useMemo, useRef, useState } from 'react';
import { useKeyboard } from '@opentui/react';
import { readFileSync, openSync, fstatSync, readSync, closeSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { buildForgeData } from '../forge/forge-data';
import { listForge } from '@vitrum/regula';
import { resolveOrgRoot } from '../daemon';
import { usePalette } from '../ThemeProvider';
import { mercuryColor } from '../theme';
import { Panel } from '../components/Panel';
import { Stat } from '../components/Stat';
import { ConfirmModal } from '../components/Modal';
import { useFlash } from '../components/use-flash';
import { useStableDimensions } from '../use-stable-dimensions';
import { tickRender } from '../debug';

// Mercury daemon-proxy response shapes (subset we render) — match packages/client/src/lib/api.ts.
interface Delta {
  newInbox: number;
  modifiedTasks: number;
  newKB: number;
  newPipelines: number;
  hoursSinceLastCycle: number;
  meaningful: boolean;
}
interface Git {
  branch: string;
  dirty: number;
  ahead: number;
  behind: number;
  lastCommitSubject: string;
  lastCommitTime: string;
}
interface Health {
  available: boolean;
  healthy: boolean;
  phase?: string;
  staleSec?: number;
  bpm?: number;
  sleeping?: boolean;
  pipelineRunning?: boolean;
  startedAt?: string;
  delta?: Delta;
  git?: Git;
}
interface Status {
  available: boolean;
  version?: string;
  state?: {
    queryEngine?: 'local' | 'claude';
    dream?: { totalDreams?: number; pipelineRunning?: boolean; lastCycleEnded?: string | null };
    heartbeat?: { phase?: string; bpm?: number };
    lastActivity?: { type?: string; detail?: string; timestamp?: string } | null;
  };
}
interface LogEntry {
  timestamp: string;
  action: string;
  source: string;
  triggerType: string;
  detail: string;
}

type LogSource = 'daemon' | 'err' | 'activity';

function truncate(s: string, n: number): string {
  return s.length <= n ? s : `${s.slice(0, Math.max(1, n - 1))}.`;
}
/**
 * ASCII-safe fixed-width cell for OpenTUI log rows.
 * Multi-byte glyphs (→ — …) mis-advance the Zig cell grid and smear residual
 * characters across the line (operator exhibit: wrestingt->malert while disk UTF-8 was fine).
 * Truncate then pad so shorter lines clear longer previous frames.
 */
export function formatDaemonLogCell(line: string, width: number): string {
  if (width <= 0) return '';
  const ascii = line
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u2014/g, '-')
    .replace(/\u2013/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00a0/g, ' ')
    .replace(/[^\t\r\n\x20-\x7e]/g, '?');
  const t = truncate(ascii, width);
  return t.length >= width ? t : t.padEnd(width, ' ');
}
function capitalize(s?: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}
/** Relative "5m ago" / "2h ago" / "3d ago". */
function timeAgo(ts?: string): string {
  if (!ts) return '';
  const ms = Date.now() - new Date(ts).getTime();
  if (Number.isNaN(ms)) return '';
  const m = Math.floor(ms / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}
/** Coarse uptime since `startedAt`. */
function uptimeStr(ts?: string): string {
  if (!ts) return '—';
  const ms = Date.now() - new Date(ts).getTime();
  if (Number.isNaN(ms) || ms < 0) return '—';
  const m = Math.floor(ms / 60_000);
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  if (d >= 1) return `${d}d`;
  if (h >= 1) return `${h}h`;
  return `${Math.max(1, m)}m`;
}
/**
 * Last `maxLines` non-empty lines, reading only the file's tail (bounded `maxBytes`) so a
 * long-running daemon log isn't fully re-read each poll. Direct read — works with the daemon down.
 */
function tailFile(path: string, maxLines: number, maxBytes = 512 * 1024): string[] {
  try {
    const fd = openSync(path, 'r');
    try {
      const size = fstatSync(fd).size;
      const start = Math.max(0, size - maxBytes);
      const len = size - start;
      if (len <= 0) return [];
      const buf = Buffer.allocUnsafe(len);
      readSync(fd, buf, 0, len, start);
      const lines = buf.toString('utf8').split(/\r?\n/).filter((l) => l.length > 0);
      // a mid-file start may have sliced a partial first line — drop it
      return (start > 0 ? lines.slice(1) : lines).slice(-maxLines);
    } finally {
      closeSync(fd);
    }
  } catch {
    return [];
  }
}
function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

const SCROLLBACK = 1000; // lines kept in memory for scrollback (operator wanted "a few hundred" min)

/**
 * Mercury member — a daemon OPERATIONS CONSOLE (no conversation; that's deprecated and lives in
 * oraculum). A grid of status cards (phase/bpm · dreams · last event · uptime) + Δ-since-last-cycle
 * and Git boxes, then a scrollable log panel (the captured daemon stdout/stderr, or the structured
 * activity log) — mirroring the Tauri MercuryView's status layout. Governance (halt/sleep/engine,
 * the proxy POSTs) + process lifecycle (start/kill via the launcher + pidfile) + a dream-review
 * pointer that deep-links to Forge.
 */
export function MercuryMember({
  inputActive,
  onCapture,
  daemonUrl,
  onNavigate,
}: {
  inputActive?: boolean;
  onCapture?: (b: boolean) => void;
  daemonUrl?: string | null;
  onNavigate?: (member: string) => void;
}) {
  const t = usePalette();
  const dims = useStableDimensions();
  const root = useMemo(() => resolveOrgRoot(), []);
  const mercuryDir = useMemo(() => join(root, 'instruments', 'mercury'), [root]);

  const [health, setHealth] = useState<Health | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [outLines, setOutLines] = useState<string[]>([]);
  const [errLines, setErrLines] = useState<string[]>([]);
  const [activity, setActivity] = useState<LogEntry[]>([]);
  const [review, setReview] = useState(0);
  const [logSource, setLogSource] = useState<LogSource>('daemon');
  const [scroll, setScroll] = useState(0); // lines scrolled up from the live tail (0 = following)
  const [flash, setFlash] = useFlash();
  const [confirm, setConfirm] = useState<{ msg: string; run: () => void } | null>(null);

  // A confirm left open when the member deactivates (mouse tab-switch) is dismissed — a stale
  // destructive prompt must not linger armed for a later return.
  useEffect(() => {
    if (!inputActive && confirm) setConfirm(null);
  }, [inputActive, confirm]);

  // Yield the Shell's global nav while the confirm modal owns the keyboard.
  useEffect(() => {
    onCapture?.(!!confirm);
  }, [confirm, onCapture]);
  useEffect(() => () => onCapture?.(false), [onCapture]);

  // HTTP poll against the Vitrum daemon's Mercury proxy: health · status · structured activity log.
  // Only while active (keep-mounted: don't poll the daemon behind other screens).
  useEffect(() => {
    if (!daemonUrl || !inputActive) return;
    let alive = true;
    const pull = async () => {
      try {
        const r = await fetch(`${daemonUrl}/api/mercury/health`);
        if (r.ok && alive) setHealth((await r.json()) as Health);
      } catch {
        /* daemon warming */
      }
      try {
        const r = await fetch(`${daemonUrl}/api/mercury/status`);
        if (r.ok && alive) setStatus((await r.json()) as Status);
      } catch {
        /* ignore */
      }
      try {
        const r = await fetch(`${daemonUrl}/api/mercury/log?limit=${SCROLLBACK}`);
        if (r.ok && alive) setActivity(((await r.json()) as { entries?: LogEntry[] }).entries ?? []);
      } catch {
        /* ignore */
      }
    };
    void pull();
    const id = setInterval(() => alive && void pull(), 5000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [daemonUrl, inputActive]);

  // Tail the captured daemon stdout/stderr. Skip the setState when unchanged (same length + last
  // line) so an idle Mercury doesn't churn the native renderer.
  useEffect(() => {
    if (!inputActive) return;
    const unchanged = (prev: string[], next: string[]) => prev.length === next.length && prev[prev.length - 1] === next[next.length - 1];
    const pull = () => {
      const o = tailFile(join(mercuryDir, 'mercury.daemon.out'), SCROLLBACK);
      const e = tailFile(join(mercuryDir, 'mercury.daemon.err'), SCROLLBACK);
      setOutLines((prev) => (unchanged(prev, o) ? prev : o));
      setErrLines((prev) => (unchanged(prev, e) ? prev : e));
    };
    pull();
    const id = setInterval(pull, 2000);
    return () => clearInterval(id);
  }, [mercuryDir, inputActive]);

  // Dream-review pointer: count pending dream manifests + pending proposals (→ deep-link to Forge).
  useEffect(() => {
    if (!inputActive) return;
    const pull = () => {
      try {
        const data = buildForgeData(listForge(root));
        const dreams = data.dreamPipelines.filter((p) => p.reviewStatus === 'pending').length;
        const props = data.proposals.filter((p) => (p as { status?: string }).status === 'pending').length;
        setReview(dreams + props);
      } catch {
        setReview(0);
      }
    };
    pull();
    const id = setInterval(pull, 30_000);
    return () => clearInterval(id);
  }, [root, inputActive]);

  tickRender('MercuryMember');
  const engine = status?.state?.queryEngine;

  // ── Log panel content + scroll (computed before the keyboard handler so it can clamp) ──────
  // STABLE dims for the structural width test: a resize burst straddling width 88 would otherwise
  // churn the card-row / log-slot counts (mount/unmount) through the native buffer's realloc.
  const numCardRows = dims.width >= 88 ? 1 : 2;
  const reserve = numCardRows * 4 + 8; // card rows (×4) + Δ/Git row + footer + log border + margins
  const visible = Math.max(3, dims.height - reserve);
  const innerW = Math.max(16, dims.width - 6); // member padding(2) + panel border(2) + panel padding(2)
  const logTitle = logSource === 'daemon' ? 'Daemon Log (stdout)' : logSource === 'err' ? 'Daemon Errors (stderr)' : 'Activity Log';
  const logLines =
    logSource === 'daemon'
      ? outLines
      : logSource === 'err'
        ? errLines
        : activity
            .slice()
            .reverse()
            .map((e) => `${e.timestamp}  ${e.action}${e.source ? `  ${e.source}:${e.triggerType}` : ''}  ${e.detail}`);
  const maxScroll = Math.max(0, logLines.length - visible);
  const clamped = Math.min(scroll, maxScroll);
  const startIdx = Math.max(0, logLines.length - visible - clamped);
  const shown = logLines.slice(startIdx, startIdx + visible);
  const logFg = logSource === 'err' ? t.error : t.foreground;

  // Reset to following when the source changes.
  useEffect(() => setScroll(0), [logSource]);
  // While scrolled up, keep the view anchored on the same lines as new ones append (don't drift).
  const prevLogLen = useRef(0);
  useEffect(() => {
    const len = logLines.length;
    const delta = len - prevLogLen.current;
    prevLogLen.current = len;
    if (delta > 0) setScroll((s) => (s > 0 ? Math.min(s + delta, Math.max(0, len - visible)) : 0));
  }, [logLines.length, visible]);

  // ── Actions ──────────────────────────────────────────────────────────────
  const post = async (path: string, body: unknown, label: string) => {
    if (!daemonUrl) return setFlash('Vitrum daemon down — cannot reach Mercury proxy');
    try {
      const r = await fetch(`${daemonUrl}/api/mercury/${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const j = (await r.json()) as { ok?: boolean; sleeping?: boolean; engine?: string };
      const suffix = j.sleeping !== undefined ? ` → ${j.sleeping ? 'sleeping' : 'awake'}` : j.engine ? ` → ${j.engine}` : '';
      setFlash(`${label}${suffix}`);
    } catch {
      setFlash(`${label} failed`);
    }
  };

  const startDaemon = () => {
    try {
      const script = join(mercuryDir, 'scripts', 'start-daemon.ps1');
      // The launcher detaches Mercury itself (Start-Process); this powershell only runs to
      // completion, so it needs no `detached`, and unref() lets the TUI exit without waiting.
      const p = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script], {
        stdio: 'ignore',
      });
      p.unref();
      setFlash('starting Mercury (launcher) …');
    } catch {
      setFlash('start failed (powershell?)');
    }
  };

  const killDaemon = () => {
    let pid = '';
    try {
      pid = readFileSync(join(mercuryDir, 'mercury.daemon.pid'), 'utf8').trim();
    } catch {
      return setFlash('no pidfile — Mercury was not started from here (use the Scheduled Task or h halt)');
    }
    if (!pid) return setFlash('empty pidfile');
    try {
      const p = spawn('taskkill', ['/T', '/F', '/PID', pid], { stdio: 'ignore' });
      p.on('exit', (code) => setFlash(code === 0 ? `killed pid ${pid}` : `taskkill exit ${code}`));
      setFlash(`killing pid ${pid} …`);
    } catch {
      setFlash('taskkill failed');
    }
  };

  useKeyboard((key: { name?: string }) => {
    if (!inputActive || confirm) return;
    const n = (key.name ?? '').toLowerCase().replace('arrow', '');
    // log scroll
    if (n === 'up') return setScroll((s) => Math.min(s + 1, maxScroll));
    if (n === 'down') return setScroll((s) => Math.max(s - 1, 0));
    if (n === 'pageup') return setScroll((s) => Math.min(s + visible, maxScroll));
    if (n === 'pagedown') return setScroll((s) => Math.max(s - visible, 0));
    if (n === 'home') return setScroll(maxScroll);
    if (n === 'end') return setScroll(0);
    // governance + lifecycle
    if (n === 'r') return startDaemon();
    if (n === 'k') return setConfirm({ msg: 'Kill the Mercury daemon process (taskkill)?', run: killDaemon });
    if (n === 'h') return setConfirm({ msg: 'Halt Mercury — sovereign halt sentinel?', run: () => void post('halt', {}, 'halted') });
    if (n === 's') return void post('sleep', {}, 'sleep/wake');
    if (n === 'e') return void post('engine', { engine: engine === 'local' ? 'claude' : 'local' }, 'engine');
    if (n === 'l') return setLogSource((s) => (s === 'daemon' ? 'err' : s === 'err' ? 'activity' : 'daemon'));
    if (n === 'f') return onNavigate?.('Forge');
  });

  const onLogScroll = (e: { scroll?: { direction?: string }; button?: number }) => {
    let dir = e.scroll?.direction;
    if (!dir && e.button === 4) dir = 'up';
    if (!dir && e.button === 5) dir = 'down';
    if (dir === 'up') setScroll((s) => Math.min(s + 3, maxScroll));
    else if (dir === 'down') setScroll((s) => Math.max(s - 3, 0));
  };

  // ── Status cards + Δ/Git — MEMOIZED (the 2s log poll must not re-reconcile these bordered boxes)
  //    + STRUCTURALLY UNIFORM (Git box is always a 2-line column) to avoid the native renderer's
  //    variable-child use-after-free. Mirrors the Tauri MercuryView grid.
  const statusSection = useMemo(() => {
    const st = status?.state;
    // Use proxy-computed healthy (max(120, intervalSec*2.5)) — hard 180s false-Offline
    // during dreaming phase (interval 300s → threshold 750s).
    const fresh = !!health?.available && !!health?.healthy;
    const phase = health?.phase ?? st?.heartbeat?.phase;
    const bpm = health?.bpm ?? st?.heartbeat?.bpm ?? 0;
    const dreams = st?.dream?.totalDreams ?? 0;
    const pipelineRunning = !!(health?.pipelineRunning ?? st?.dream?.pipelineRunning);
    const lastAct = st?.lastActivity ?? null;
    const eng = st?.queryEngine;
    const d = health?.delta;
    const g = health?.git;
    const cards: Array<{ value: string | number; label: string; sub?: string; color: typeof t.muted }> = [
      { value: !fresh ? 'Offline' : pipelineRunning ? 'Pipeline' : capitalize(phase) || 'Live', label: 'Phase', sub: fresh ? `~${bpm} bpm` : 'daemon down', color: fresh ? mercuryColor(t, phase) : t.muted },
      { value: dreams, label: 'Dreams', sub: pipelineRunning ? 'pipeline running' : st?.dream?.lastCycleEnded ? `last ${timeAgo(st.dream.lastCycleEnded)}` : 'no cycles yet', color: t.info },
      { value: lastAct?.timestamp ? timeAgo(lastAct.timestamp) : 'None', label: 'Last Event', sub: lastAct?.type ? truncate(lastAct.type, 18) : 'no events yet', color: lastAct ? t.secondary : t.muted },
      { value: uptimeStr(health?.startedAt), label: 'Uptime', sub: eng ? `engine ${eng}` : ' ', color: fresh ? t.success : t.muted },
    ];
    const cardRows = chunk(cards, dims.width >= 88 ? 4 : 2);
    const deltaText = d ? `inbox +${d.newInbox} · tasks ${d.modifiedTasks} · kb +${d.newKB} · pipe +${d.newPipelines} · ${d.hoursSinceLastCycle}h since` : fresh ? 'no delta yet' : '—';
    const gitLine1 = g ? `${g.branch}  ↑${g.ahead} ↓${g.behind}  ${g.dirty} dirty` : '—';
    const gitLine2 = g ? truncate(`${g.lastCommitSubject} (${timeAgo(g.lastCommitTime)})`, Math.max(10, Math.floor(dims.width / 2) - 4)) : '';
    return (
      <>
        {cardRows.map((rowCards, ri) => (
          <box key={`cardrow-${ri}`} flexDirection="row" flexShrink={0}>
            {rowCards.map((c) => (
              <Stat key={c.label} value={c.value} label={c.label} sub={c.sub} color={c.color} />
            ))}
          </box>
        ))}
        <box flexDirection="row" flexShrink={0} marginTop={1}>
          <Panel title="Δ since last cycle" flexGrow={1} marginRight={1}>
            <text fg={d?.meaningful ? t.warning : t.muted}>{truncate(deltaText, Math.max(10, Math.floor(dims.width / 2) - 6))}</text>
          </Panel>
          <Panel title="Git" flexGrow={1}>
            <box flexDirection="column">
              <text fg={t.foreground}>{truncate(gitLine1, Math.max(10, Math.floor(dims.width / 2) - 6))}</text>
              <text fg={t.muted}>{gitLine2}</text>
            </box>
          </Panel>
        </box>
      </>
    );
  }, [health, status, dims.width, t]);

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <box flexDirection="column" flexGrow={1} paddingLeft={1} paddingRight={1} paddingTop={1}>
      {/* Status cards + Δ/Git (memoized, uniform structure) */}
      {statusSection}

      {/* Scrollable log stream (fixed-slot windowed — content-only updates, resize-safe) */}
      <Panel
        title={logTitle}
        headerRight={`${logLines.length} ln${clamped > 0 ? ` · ▲${clamped}` : ' · live'} · l/↑↓`}
        flexGrow={1}
        marginTop={1}
      >
        <box flexDirection="column" flexGrow={1} onMouseScroll={onLogScroll}>
          {Array.from({ length: visible }, (_, i) => (
            <text key={`log-${i}`} fg={logFg}>
              {shown[i] ? formatDaemonLogCell(shown[i], innerW) : ' '.repeat(Math.max(0, innerW))}
            </text>
          ))}
        </box>
      </Panel>

      {/* Governance + dream-review pointer + action hints */}
      <box flexDirection="row" flexShrink={0}>
        <text fg={flash ? t.success : t.muted}>
          {flash ? `${flash}   ` : 'r start · k kill · h halt · s sleep · e engine · l log · ↑↓ scroll · f forge'}
        </text>
        <box flexGrow={1} />
        {review > 0 ? (
          <box onMouseDown={onNavigate ? () => onNavigate('Forge') : undefined}>
            <text fg={t.warning}>{`⚑ ${review} → Forge (f)`}</text>
          </box>
        ) : null}
      </box>

      {/* Kept MOUNTED (visibility toggle — no mount/unmount UAF), and gated on inputActive so a
          hidden member's open confirm can never run kill/halt from another screen. */}
      <ConfirmModal
        active={!!confirm && inputActive}
        message={confirm?.msg ?? ''}
        onConfirm={() => {
          confirm?.run();
          setConfirm(null);
        }}
        onCancel={() => setConfirm(null)}
      />
    </box>
  );
}
