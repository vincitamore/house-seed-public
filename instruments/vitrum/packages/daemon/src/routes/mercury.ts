// ─────────────────────────────────────────────────────────────────────────────
// routes/mercury.ts — the Mercury state-surface routes (mod.rs registers these
// under /api/mercury/*). Thin HTTP dispatch over proxies/mercury.ts: method +
// sub-path routing, param/body extraction, json() wrapping. The TUI's Mercury
// operations console (packages/tui/src/members/MercuryMember.tsx) consumes:
//   GET  /health   GET /status   GET /log?limit=N   (5s poll)
//   POST /halt     POST /sleep   POST /engine{engine}  (governance)
// Tranche-2 additions (examen mercury_wake/_dream successors, driven by the CLI):
//   POST /wake     — UNCONDITIONAL mercury.wake sentinel (regardless of phase)
//   POST /dream{recipe?} — UNCONDITIONAL force-dream (mercury.sleep), recipe-guarded
// The deprecated conversation/sessions/feedback/response/agent-status/
// notifications routes are intentionally NOT ported (the TUI does not use them).
//
// Method/path mismatches → 404 empty (this daemon's convention; the TUI always
// uses the correct verb, so the axum-405 nuance is not parity-observable).
// ─────────────────────────────────────────────────────────────────────────────

import type { DaemonConfig } from '../contract.ts';
import { json, emptyStatus } from './http.ts';
import { readHealth, readStatus, readLog, writeHalt, toggleSleep, setEngine, writeWake, writeDream } from '../proxies/mercury.ts';

export async function mercuryRoute(config: DaemonConfig, req: Request): Promise<Response> {
  const url = new URL(req.url);
  const sub = url.pathname;
  const method = req.method;
  const orgRoot = config.orgRoot;

  // ── reads (GET) ──────────────────────────────────────────────────────────
  if (method === 'GET') {
    switch (sub) {
      case '/api/mercury/health':
        return json(readHealth(orgRoot));
      case '/api/mercury/status':
        return json(readStatus(orgRoot));
      case '/api/mercury/log': {
        const raw = url.searchParams.get('limit');
        const parsed = raw !== null ? Number.parseInt(raw, 10) : 50;
        const limit = Number.isNaN(parsed) ? 50 : parsed;
        return json(readLog(orgRoot, limit));
      }
    }
    return emptyStatus(404);
  }

  // ── governance (POST) ────────────────────────────────────────────────────
  if (method === 'POST') {
    switch (sub) {
      case '/api/mercury/halt':
        return json(writeHalt(orgRoot));
      case '/api/mercury/sleep':
        return json(toggleSleep(orgRoot));
      case '/api/mercury/wake':
        return json(writeWake(orgRoot));
      case '/api/mercury/dream': {
        let recipe: string | undefined;
        try {
          const body: unknown = await req.json();
          if (typeof body === 'object' && body !== null && typeof (body as { recipe?: unknown }).recipe === 'string') {
            recipe = (body as { recipe: string }).recipe;
          }
        } catch {
          /* missing/invalid body → no recipe → unconditional force-dream */
        }
        return json(writeDream(orgRoot, recipe));
      }
      case '/api/mercury/engine': {
        let engine = '';
        try {
          const body: unknown = await req.json();
          if (typeof body === 'object' && body !== null && typeof (body as { engine?: unknown }).engine === 'string') {
            engine = (body as { engine: string }).engine;
          }
        } catch {
          /* missing/invalid body → engine "" → setEngine coerces to "claude" */
        }
        return json(setEngine(orgRoot, engine));
      }
    }
    return emptyStatus(404);
  }

  return emptyStatus(404);
}
