// ─────────────────────────────────────────────────────────────────────────────
// routes/mercury.test.ts — the Mercury route dispatch (mercuryRoute) against a
// tmpdir fixture org tree: Response status / CORS / content-type, GET reads,
// POST governance writes (tmpdir only — never the live Mercury), method/path
// 404s. A tail integration test drives buildFetch to prove server.ts wiring
// routes /api/mercury/* (both verbs) correctly around the GET-only guard.
// ─────────────────────────────────────────────────────────────────────────────

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DaemonConfig, DaemonDeps, LinkResolution, OrgIndex } from '../contract.ts';
import { buildFetch } from '../server.ts';
import { mercuryRoute } from './mercury.ts';

let org: string;
let mdir: string;
let config: DaemonConfig;

beforeEach(() => {
  org = mkdtempSync(join(tmpdir(), 'vitrum-mercroute-'));
  mdir = join(org, 'instruments', 'mercury');
  mkdirSync(mdir, { recursive: true });
  config = { orgRoot: org, port: 0, startedAt: Date.now() };
});
afterEach(() => rmSync(org, { recursive: true, force: true }));

const wf = (name: string, content: string) => writeFileSync(join(mdir, name), content);
const CORS = 'access-control-allow-origin';
const get = (path: string) => new Request(`http://localhost${path}`, { method: 'GET' });
const post = (path: string, body?: unknown) =>
  new Request(`http://localhost${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe('GET reads', () => {
  test('health → 200 json + CORS, TUI-consumed keys', async () => {
    wf('mercury.health.json', JSON.stringify({ timestamp: '2026-07-02T00:00:00Z', phase: 'alert', intervalMs: 2000, bpm: 30 }));
    const r = await mercuryRoute(config, get('/api/mercury/health'));
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('application/json');
    expect(r.headers.get(CORS)).toBe('*');
    const b = (await r.json()) as Record<string, unknown>;
    expect(b.available).toBe(true);
    expect('staleSec' in b).toBe(true);
    expect(b.sleeping).toBe(false);
  });

  test('status → 200; log?limit honored', async () => {
    wf('package.json', JSON.stringify({ version: '0.7.0' }));
    const rs = await mercuryRoute(config, get('/api/mercury/status'));
    expect(rs.status).toBe(200);
    expect(((await rs.json()) as { version?: string }).version).toBe('0.7.0');

    wf('mercury.log', ['a | b | c', 'd | e | f', 'g | h | i'].join('\n'));
    const rl = await mercuryRoute(config, get('/api/mercury/log?limit=2'));
    const bl = (await rl.json()) as { entries: unknown[]; total: number };
    expect(bl.total).toBe(3);
    expect(bl.entries).toHaveLength(2); // limited
  });

  test('missing mercury dir → health available:false (Offline card path)', async () => {
    rmSync(mdir, { recursive: true, force: true });
    const b = (await (await mercuryRoute(config, get('/api/mercury/health'))).json()) as { available: boolean };
    expect(b.available).toBe(false);
  });
});

describe('POST governance (tmpdir writes)', () => {
  test('halt → {ok:true} + sentinel written byte-exact', async () => {
    const r = await mercuryRoute(config, post('/api/mercury/halt', {}));
    expect(r.status).toBe(200);
    expect(r.headers.get(CORS)).toBe('*');
    expect(await r.json()).toEqual({ ok: true });
    expect(readFileSync(join(mdir, 'mercury.halt'), 'utf8')).toBe('halted from vitrum');
  });

  test('sleep (awake) → {ok:true,sleeping:true} + sleep sentinel', async () => {
    const r = await mercuryRoute(config, post('/api/mercury/sleep', {}));
    expect(await r.json()).toEqual({ ok: true, sleeping: true });
    expect(existsSync(join(mdir, 'mercury.sleep'))).toBe(true);
  });

  test('engine {engine:"local"} → patches state, {ok:true,engine:"local"}', async () => {
    wf('mercury.state.json', JSON.stringify({ queryEngine: 'claude', version: 1 }));
    const r = await mercuryRoute(config, post('/api/mercury/engine', { engine: 'local' }));
    expect(await r.json()).toEqual({ ok: true, engine: 'local' });
    expect(JSON.parse(readFileSync(join(mdir, 'mercury.state.json'), 'utf8')).queryEngine).toBe('local');
  });

  test('engine with no/invalid body → coerces to claude (no throw)', async () => {
    wf('mercury.state.json', JSON.stringify({ queryEngine: 'local' }));
    const r = await mercuryRoute(config, post('/api/mercury/engine'));
    expect(await r.json()).toEqual({ ok: true, engine: 'claude' });
  });

  test('wake → {ok:true} + mercury.wake written unconditionally (no phase toggle)', async () => {
    wf('mercury.health.json', JSON.stringify({ phase: 'alert' })); // toggle would NOT wake here
    const r = await mercuryRoute(config, post('/api/mercury/wake', {}));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(readFileSync(join(mdir, 'mercury.wake'), 'utf8')).toBe('woken from vitrum');
    expect(existsSync(join(mdir, 'mercury.sleep'))).toBe(false);
  });

  test('dream (no body) → force-dream sentinel, {ok:true,dreaming:true,recipe:null}', async () => {
    const r = await mercuryRoute(config, post('/api/mercury/dream'));
    expect(await r.json()).toEqual({ ok: true, dreaming: true, recipe: null });
    expect(existsSync(join(mdir, 'mercury.sleep'))).toBe(true);
  });

  test('dream {recipe:"distill"} → allowlisted, recorded hint', async () => {
    const r = await mercuryRoute(config, post('/api/mercury/dream', { recipe: 'distill' }));
    expect(await r.json()).toEqual({ ok: true, dreaming: true, recipe: 'distill' });
    expect(readFileSync(join(mdir, 'mercury.sleep'), 'utf8')).toContain('recipe=distill');
  });

  test('dream {recipe:"assay"} → refused, no sentinel (ok:false)', async () => {
    const r = await mercuryRoute(config, post('/api/mercury/dream', { recipe: 'assay' }));
    const b = (await r.json()) as { ok: boolean; error?: string };
    expect(r.status).toBe(200); // governance rejection is a body arm, not an HTTP error
    expect(b.ok).toBe(false);
    expect(b.error).toContain('allowlist');
    expect(existsSync(join(mdir, 'mercury.sleep'))).toBe(false);
  });
});

describe('method / path mismatch → 404 (with CORS)', () => {
  test('GET on POST-only halt → 404', async () => {
    const r = await mercuryRoute(config, get('/api/mercury/halt'));
    expect(r.status).toBe(404);
    expect(r.headers.get(CORS)).toBe('*');
  });
  test('POST on GET-only health → 404', async () => {
    expect((await mercuryRoute(config, post('/api/mercury/health', {}))).status).toBe(404);
  });
  test('GET on POST-only wake/dream → 404', async () => {
    expect((await mercuryRoute(config, get('/api/mercury/wake'))).status).toBe(404);
    expect((await mercuryRoute(config, get('/api/mercury/dream'))).status).toBe(404);
  });
  test('unknown mercury subpath → 404 (deprecated conversation route NOT ported)', async () => {
    expect((await mercuryRoute(config, get('/api/mercury/conversation'))).status).toBe(404);
    expect((await mercuryRoute(config, get('/api/mercury/notifications'))).status).toBe(404);
  });
});

// ── server wiring via buildFetch ────────────────────────────────────────────────
describe('server.ts dispatch', () => {
  function minimalDeps(cfg: DaemonConfig): DaemonDeps {
    const index: OrgIndex = {
      docs: new Map(),
      pathMap: new Map(),
      stemMap: new Map(),
      projectMap: new Map(),
      resolve: (): LinkResolution => ({ kind: 'missing' }),
    };
    return {
      config: cfg,
      index,
      core: { serializeDoc: () => ({}) as never, extractBody: (r) => r },
      graph: { buildGraph: () => ({}) as never, loadTypedEdges: () => [] },
      projects: { listProjects: () => [], getTree: () => null, getProjectFile: () => null },
      search: { fuzzyMatch: () => null, search: () => [] },
    };
  }

  test('mercury GET + POST both route around the GET-only guard; qmd empty-q returns 200', async () => {
    writeFileSync(join(mdir, 'mercury.health.json'), JSON.stringify({ phase: 'alert' }));
    const fetchFn = buildFetch(minimalDeps(config));

    const h = await fetchFn(get('/api/mercury/health'));
    expect(h.status).toBe(200);
    expect(((await h.json()) as { available: boolean }).available).toBe(true);

    const halt = await fetchFn(post('/api/mercury/halt', {}));
    expect(halt.status).toBe(200);
    expect(existsSync(join(mdir, 'mercury.halt'))).toBe(true);

    // qmd empty query short-circuits before any daemon call
    const q = await fetchFn(get('/api/qmd/search?q='));
    expect(q.status).toBe(200);
    expect(await q.json()).toEqual({ query: '', mode: 'lex', count: 0, items: [] });

    // POST to the GET-only qmd route → 404 (guard); unknown route → 404
    expect((await fetchFn(post('/api/qmd/search', {}))).status).toBe(404);
    expect((await fetchFn(get('/api/bogus'))).status).toBe(404);
  });
});
