// ─────────────────────────────────────────────────────────────────────────────
// proxies/mercury.test.ts — the Mercury state-file proxy against tmpdir fixture
// org trees (mkdtemp in beforeEach, rmSync in afterEach). Read-shape parity is
// asserted against the legacy mercury.rs struct order via JSON.stringify; the
// WRITE paths (halt/sleep/wake/engine) run ONLY here, never against the live
// Mercury, and assert byte-exact sentinel payloads + the state.json patch.
// ─────────────────────────────────────────────────────────────────────────────

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ALLOWED_DREAM_RECIPES,
  computeStaleSec,
  parseLogLine,
  readHealth,
  readLog,
  readStatus,
  setEngine,
  toggleSleep,
  writeDream,
  writeHalt,
  writeWake,
} from './mercury.ts';

let org: string;
let mdir: string;

beforeEach(() => {
  org = mkdtempSync(join(tmpdir(), 'vitrum-mercury-'));
  mdir = join(org, 'instruments', 'mercury');
  mkdirSync(mdir, { recursive: true });
});
afterEach(() => rmSync(org, { recursive: true, force: true }));

const wf = (name: string, content: string) => writeFileSync(join(mdir, name), content);
const keys = (o: unknown) => Object.keys(o as object);

// ── computeStaleSec ────────────────────────────────────────────────────────────
describe('computeStaleSec', () => {
  test('RFC3339 with Z → elapsed seconds', () => {
    const now = Date.parse('2026-07-02T00:01:40Z'); // 100s after
    expect(computeStaleSec('2026-07-02T00:00:00Z', now)).toBeCloseTo(100, 5);
  });
  test('RFC3339 with offset → elapsed seconds', () => {
    const now = Date.parse('2026-07-02T00:00:10+00:00');
    expect(computeStaleSec('2026-07-02T00:00:00+00:00', now)).toBeCloseTo(10, 5);
  });
  test('naive local datetime parses (value tz-dependent, non-null)', () => {
    expect(computeStaleSec('2026-07-02T13:56:34')).not.toBeNull();
  });
  test('non-string, empty, or fractional-naive → null', () => {
    expect(computeStaleSec(undefined)).toBeNull();
    expect(computeStaleSec(12345)).toBeNull();
    expect(computeStaleSec('not-a-date')).toBeNull();
    // naive with fractional seconds is NOT %Y-%m-%dT%H:%M:%S and has no tz → null
    expect(computeStaleSec('2026-07-02T13:56:34.123')).toBeNull();
  });
});

// ── readHealth ─────────────────────────────────────────────────────────────────
describe('readHealth', () => {
  test('file missing → available:false, staleSec:null present, struct-order keys', () => {
    const h = readHealth(org);
    expect(h).toEqual({ available: false, healthy: false, staleSec: null, sleeping: false });
    // staleSec is serialized even when null (no skip_serializing_if)
    expect(JSON.stringify(h)).toBe('{"available":false,"healthy":false,"staleSec":null,"sleeping":false}');
  });

  test('invalid JSON → available:true, healthy:false', () => {
    wf('mercury.health.json', '{not json');
    const h = readHealth(org);
    expect(JSON.stringify(h)).toBe('{"available":true,"healthy":false,"staleSec":null,"sleeping":false}');
  });

  test('non-object JSON (array) → parse-fail branch', () => {
    wf('mercury.health.json', '[1,2,3]');
    expect(readHealth(org).available).toBe(true);
    expect(readHealth(org).healthy).toBe(false);
  });

  test('full happy path: key order, delta/git mapping, healthy from threshold', () => {
    const nowMs = Date.parse('2026-07-02T00:00:30Z'); // 30s after timestamp
    wf(
      'mercury.health.json',
      JSON.stringify({
        timestamp: '2026-07-02T00:00:00Z',
        startedAt: '2026-07-02T00:00:00Z',
        phase: 'alert',
        intervalMs: 2000,
        bpm: 30,
        dreaming: false,
        pipelineRunning: false,
        delta: { newInbox: 4, modifiedTasks: 2, newKB: 3, newPipelines: 0, hoursSinceLastCycle: 5, meaningful: true },
        git: { branch: 'master', dirty: 13, ahead: 0, behind: 0, lastCommitSubject: 'x', lastCommitTime: 't' },
      }),
    );
    const h = readHealth(org, nowMs);
    expect(keys(h)).toEqual([
      'available', 'healthy', 'phase', 'timestamp', 'staleSec', 'bpm', 'dreaming', 'pipelineRunning', 'sleeping', 'startedAt', 'delta', 'git',
    ]);
    expect(h.available).toBe(true);
    expect(h.staleSec).toBeCloseTo(30, 5);
    expect(h.healthy).toBe(true); // 30 < max(120, 2*2.5)
    expect(h.sleeping).toBe(false);
    expect(keys(h.delta)).toEqual(['newInbox', 'modifiedTasks', 'newKB', 'newPipelines', 'hoursSinceLastCycle', 'meaningful']);
    expect(keys(h.git)).toEqual(['branch', 'dirty', 'ahead', 'behind', 'lastCommitSubject', 'lastCommitTime']);
  });

  test('stale beyond threshold → healthy:false; phase dreaming → sleeping:true', () => {
    const nowMs = Date.parse('2026-07-02T00:10:00Z'); // 600s after
    wf('mercury.health.json', JSON.stringify({ timestamp: '2026-07-02T00:00:00Z', phase: 'dreaming', intervalMs: 2000 }));
    const h = readHealth(org, nowMs);
    expect(h.healthy).toBe(false);
    expect(h.sleeping).toBe(true);
  });

  test('missing timestamp → staleSec null, healthy false; delta/git omitted', () => {
    wf('mercury.health.json', JSON.stringify({ phase: 'alert', intervalMs: 2000 }));
    const h = readHealth(org);
    expect(h.staleSec).toBeNull();
    expect(h.healthy).toBe(false);
    // absent → undefined → omitted from the wire (JSON.stringify drops undefined)
    expect(h.delta).toBeUndefined();
    expect(h.git).toBeUndefined();
    expect(JSON.stringify(h)).not.toContain('delta');
    expect(JSON.stringify(h)).not.toContain('git');
  });
});

// ── readStatus ─────────────────────────────────────────────────────────────────
describe('readStatus', () => {
  test('no state + no package → available:false only', () => {
    const s = readStatus(org);
    expect(JSON.stringify(s)).toBe('{"available":false}');
  });

  test('package present, no state → available:true + version, no state', () => {
    wf('package.json', JSON.stringify({ version: '0.7.0' }));
    const s = readStatus(org);
    expect(JSON.stringify(s)).toBe('{"available":true,"version":"0.7.0"}');
  });

  test('full happy path: struct order; lastActionTimes defaults {} (file uses recentActions)', () => {
    wf('package.json', JSON.stringify({ version: '0.7.0' }));
    wf(
      'mercury.state.json',
      JSON.stringify({
        version: 4,
        lastSaved: '2026-07-02T13:56:34',
        queryEngine: 'local',
        lastSmsId: 0,
        windowed: { a: '1' },
        permanent: { a: '1', b: '2' },
        dream: {
          pipelineRunning: false,
          pipelineStarted: null,
          totalDreams: 4,
          recentActions: { 'dream-cleanup': 'x' }, // NOT lastActionTimes → defaults to {}
          lastCycleEnded: '2026-07-02T08:34:43',
        },
        heartbeat: { phase: 'alert', intervalMs: 2000, bpm: 30 },
        lastNotification: { type: 'inbox-untriaged', path: 'inbox/', detail: 'd', timestamp: 't' },
        lastActivity: { type: 'inbox-untriaged', detail: 'd', timestamp: 't' },
      }),
    );
    const s = readStatus(org);
    expect(s.available).toBe(true);
    expect(s.version).toBe('0.7.0');
    expect(keys(s.state)).toEqual([
      'stateVersion', 'lastSaved', 'dream', 'heartbeat', 'lastNotification', 'lastActivity',
      'windowedTriggerCount', 'permanentTriggerCount', 'lastSmsId', 'queryEngine',
    ]);
    const st = s.state!;
    expect(st.stateVersion).toBe(4);
    expect(keys(st.dream)).toEqual(['pipelineRunning', 'pipelineStarted', 'totalDreams', 'lastActionTimes', 'lastCycleEnded']);
    expect(st.dream.lastActionTimes).toEqual({}); // recentActions ignored, exactly as Rust
    expect(st.dream.pipelineStarted).toBeNull();
    expect(st.windowedTriggerCount).toBe(1);
    expect(st.permanentTriggerCount).toBe(2);
    expect(st.queryEngine).toBe('local');
    expect(keys(st.lastNotification)).toEqual(['type', 'path', 'detail', 'timestamp']);
    expect(keys(st.lastActivity)).toEqual(['type', 'detail', 'timestamp']);
  });

  test('absent lastNotification/lastActivity → null (present in wire, not omitted)', () => {
    wf('mercury.state.json', JSON.stringify({ version: 1, dream: {} }));
    const s = readStatus(org);
    expect(s.state!.lastNotification).toBeNull();
    expect(s.state!.lastActivity).toBeNull();
    // heartbeat + queryEngine + lastCycleEnded ARE skip-if-none → omitted from wire
    expect(s.state!.heartbeat).toBeUndefined();
    expect(s.state!.queryEngine).toBeUndefined();
    expect(s.state!.dream.lastCycleEnded).toBeUndefined();
    const wire = JSON.stringify(s.state);
    expect(wire).not.toContain('heartbeat');
    expect(wire).not.toContain('queryEngine');
    expect(wire).not.toContain('lastCycleEnded');
    // but lastNotification/lastActivity ARE serialized as null (no skip)
    expect(wire).toContain('"lastNotification":null');
    expect(wire).toContain('"lastActivity":null');
  });

  test('invalid state JSON but valid package → available:true, no state', () => {
    wf('package.json', JSON.stringify({ version: '9.9.9' }));
    wf('mercury.state.json', 'garbage{');
    const s = readStatus(org);
    expect(JSON.stringify(s)).toBe('{"available":true,"version":"9.9.9"}');
  });
});

// ── parseLogLine + readLog ─────────────────────────────────────────────────────
describe('log', () => {
  test('parseLogLine 4-part with source:type', () => {
    expect(parseLogLine('2026-07-02T13:19:05 | log-only | inbox:inbox-untriaged | 139 items')).toEqual({
      timestamp: '2026-07-02T13:19:05',
      action: 'log-only',
      source: 'inbox',
      triggerType: 'inbox-untriaged',
      detail: '139 items',
    });
  });
  test('parseLogLine 3-part (no source:type)', () => {
    expect(parseLogLine('2026-07-02T11:07:16 | auto-commit | 1 files')).toEqual({
      timestamp: '2026-07-02T11:07:16',
      action: 'auto-commit',
      source: '',
      triggerType: '',
      detail: '1 files',
    });
  });
  test('parseLogLine detail keeps embedded " | "; source without colon', () => {
    const e = parseLogLine('ts | act | 3 files | Delete a | b | c');
    expect(e).toEqual({ timestamp: 'ts', action: 'act', source: '3 files', triggerType: '', detail: 'Delete a | b | c' });
  });
  test('parseLogLine < 3 parts → null', () => {
    expect(parseLogLine('ts | act')).toBeNull();
    expect(parseLogLine('just one field')).toBeNull();
  });

  test('readLog missing → empty; total counts all non-empty lines; newest-first; limit', () => {
    expect(readLog(org)).toEqual({ entries: [], total: 0 });
    const lines = [
      'ts1 | a1 | d1',
      '', // blank ignored for total
      'ts2 | a2 | s2:t2 | d2',
      'bad-line-only-one',
      'ts3 | a3 | d3',
    ];
    wf('mercury.log', lines.join('\n'));
    const out = readLog(org, 2);
    expect(out.total).toBe(4); // 4 non-empty lines
    // rev().take(2) = [ts3.., bad-line], then filter_map drops the unparseable → 1 entry
    expect(out.entries).toHaveLength(1);
    expect(out.entries[0].timestamp).toBe('ts3');
    // larger limit picks up ts2/ts1 too, newest-first
    const all = readLog(org, 50);
    expect(all.entries.map((e) => e.timestamp)).toEqual(['ts3', 'ts2', 'ts1']);
  });
});

// ── writes (tmpdir only) ────────────────────────────────────────────────────────
describe('writeHalt', () => {
  test('writes byte-exact sentinel payload', () => {
    expect(writeHalt(org)).toEqual({ ok: true });
    expect(readFileSync(join(mdir, 'mercury.halt'), 'utf8')).toBe('halted from vitrum');
  });
});

describe('toggleSleep', () => {
  test('awake (no health) → forces sleep sentinel, sleeping:true', () => {
    expect(toggleSleep(org)).toEqual({ ok: true, sleeping: true });
    expect(readFileSync(join(mdir, 'mercury.sleep'), 'utf8')).toBe('forced to sleep from vitrum');
    expect(existsSync(join(mdir, 'mercury.wake'))).toBe(false);
  });
  test('phase alert → still awake → sleep sentinel', () => {
    wf('mercury.health.json', JSON.stringify({ phase: 'alert' }));
    expect(toggleSleep(org)).toEqual({ ok: true, sleeping: true });
    expect(existsSync(join(mdir, 'mercury.sleep'))).toBe(true);
  });
  test('phase dreaming → wake sentinel, sleeping:false', () => {
    wf('mercury.health.json', JSON.stringify({ phase: 'dreaming' }));
    expect(toggleSleep(org)).toEqual({ ok: true, sleeping: false });
    expect(readFileSync(join(mdir, 'mercury.wake'), 'utf8')).toBe('woken from vitrum');
    expect(existsSync(join(mdir, 'mercury.sleep'))).toBe(false);
  });
  test('phase drowsy → wake sentinel', () => {
    wf('mercury.health.json', JSON.stringify({ phase: 'drowsy' }));
    expect(toggleSleep(org).sleeping).toBe(false);
    expect(existsSync(join(mdir, 'mercury.wake'))).toBe(true);
  });
});

// ── writeWake (unconditional, regardless of phase) ──────────────────────────────
describe('writeWake', () => {
  test('writes mercury.wake regardless of phase (no health file)', () => {
    expect(writeWake(org)).toEqual({ ok: true });
    expect(readFileSync(join(mdir, 'mercury.wake'), 'utf8')).toBe('woken from vitrum');
    // deliberately NOT the phase toggle: no sleep sentinel written
    expect(existsSync(join(mdir, 'mercury.sleep'))).toBe(false);
  });
  test('writes mercury.wake even when phase is alert (the /sleep toggle would refuse)', () => {
    wf('mercury.health.json', JSON.stringify({ phase: 'alert' }));
    expect(writeWake(org)).toEqual({ ok: true });
    expect(existsSync(join(mdir, 'mercury.wake'))).toBe(true);
  });
});

// ── writeDream (unconditional force-dream + recipe guard) ────────────────────────
describe('writeDream', () => {
  test('no recipe → writes mercury.sleep force-dream sentinel, recipe:null', () => {
    expect(writeDream(org)).toEqual({ ok: true, dreaming: true, recipe: null });
    expect(readFileSync(join(mdir, 'mercury.sleep'), 'utf8')).toBe('forced to dream from vitrum');
    expect(existsSync(join(mdir, 'mercury.wake'))).toBe(false);
  });
  test('allowlisted recipe → writes sentinel with recorded hint (payload advisory only)', () => {
    expect(writeDream(org, 'distill')).toEqual({ ok: true, dreaming: true, recipe: 'distill' });
    expect(readFileSync(join(mdir, 'mercury.sleep'), 'utf8')).toBe('forced to dream from vitrum recipe=distill');
  });
  test('blank/whitespace recipe → treated as no recipe', () => {
    expect(writeDream(org, '   ')).toEqual({ ok: true, dreaming: true, recipe: null });
    expect(readFileSync(join(mdir, 'mercury.sleep'), 'utf8')).toBe('forced to dream from vitrum');
  });
  test('out-of-allowlist recipe → REFUSED, no sentinel written (fail-loud guard)', () => {
    const r = writeDream(org, 'assay'); // a governance-BLOCKED recipe
    expect(r.ok).toBe(false);
    expect(r.dreaming).toBe(false);
    expect(r.recipe).toBe('assay');
    expect(r.error).toContain('allowlist');
    expect(existsSync(join(mdir, 'mercury.sleep'))).toBe(false);
  });
  test('the allowlist mirrors mercury governance ALLOWED_RECIPES (7 recipes)', () => {
    expect([...ALLOWED_DREAM_RECIPES].sort()).toEqual(
      ['distill', 'dream-digest', 'gather-synthesize', 'intent-learning', 'knowledge-consolidation', 'self-orient', 'substrate-health'],
    );
  });
});

describe('setEngine', () => {
  test('patches queryEngine via atomic rename, preserves other fields, valid pretty JSON', () => {
    wf('mercury.state.json', JSON.stringify({ version: 4, queryEngine: 'claude', dream: { totalDreams: 2 } }));
    expect(setEngine(org, 'local')).toEqual({ ok: true, engine: 'local' });
    const raw = readFileSync(join(mdir, 'mercury.state.json'), 'utf8');
    const parsed = JSON.parse(raw);
    expect(parsed.queryEngine).toBe('local');
    expect(parsed.version).toBe(4);
    expect(parsed.dream).toEqual({ totalDreams: 2 });
    expect(raw).toContain('\n  '); // 2-space pretty
    expect(existsSync(join(mdir, 'mercury.state.json.tmp'))).toBe(false); // tmp renamed away
  });
  test('non-"local" request coerces to claude', () => {
    wf('mercury.state.json', JSON.stringify({ queryEngine: 'local' }));
    expect(setEngine(org, 'anything')).toEqual({ ok: true, engine: 'claude' });
    expect(JSON.parse(readFileSync(join(mdir, 'mercury.state.json'), 'utf8')).queryEngine).toBe('claude');
  });
  test('missing state file → ok:false, engine:claude', () => {
    expect(setEngine(org, 'local')).toEqual({ ok: false, engine: 'claude' });
  });
  test('invalid state JSON → ok:false, engine:claude', () => {
    wf('mercury.state.json', 'not json');
    expect(setEngine(org, 'local')).toEqual({ ok: false, engine: 'claude' });
  });
});
