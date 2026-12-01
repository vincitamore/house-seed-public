// ─────────────────────────────────────────────────────────────────────────────
// routes/qmd.test.ts — the qmd search route (qmdSearchRoute). The daemon
// round-trip is covered offline in proxies/qmd.test.ts; here we assert the HTTP
// surface the TUI depends on: missing `q` → 400 axum-exact text; empty `q` →
// 200 short-circuit (no daemon); CORS + content-type. No live :8181 dependency.
// ─────────────────────────────────────────────────────────────────────────────

import { describe, expect, test } from 'bun:test';
import type { DaemonConfig } from '../contract.ts';
import { MISSING_Q_BODY } from './search.ts';
import { qmdSearchRoute } from './qmd.ts';

const config: DaemonConfig = { orgRoot: 'D:/Home/house', port: 0, startedAt: Date.now() };
const CORS = 'access-control-allow-origin';

describe('qmdSearchRoute', () => {
  test('missing q → 400 text/plain, axum-exact body, CORS', async () => {
    const r = await qmdSearchRoute(config, new URLSearchParams(''));
    expect(r.status).toBe(400);
    expect(r.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(r.headers.get(CORS)).toBe('*');
    expect(await r.text()).toBe(MISSING_Q_BODY);
  });

  test('empty q (present) → 200, mode "lex", zero items, no daemon call', async () => {
    const r = await qmdSearchRoute(config, new URLSearchParams('q='));
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('application/json');
    expect(await r.json()).toEqual({ query: '', mode: 'lex', count: 0, items: [] });
  });

  test('whitespace q → 200 short-circuit (trimmed empty)', async () => {
    const r = await qmdSearchRoute(config, new URLSearchParams('q=%20%20'));
    expect(await r.json()).toEqual({ query: '', mode: 'lex', count: 0, items: [] });
  });
});
