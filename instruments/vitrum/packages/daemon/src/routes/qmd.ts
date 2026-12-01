// ─────────────────────────────────────────────────────────────────────────────
// routes/qmd.ts — GET /api/qmd/search (mod.rs: qmd::qmd_search). Thin HTTP
// dispatch over proxies/qmd.ts. The TUI's SearchOverlay (packages/tui/src/
// SearchOverlay.tsx) hits this for its lex/vec/hybrid modes with params
// q, mode, n(=25), rerank(=true|false) and reads { items: [{path,title,score,
// snippet,...}] }. Missing `q` → 400 text (axum QueryRejection, matching the
// /api/search route). All qmd-daemon failures come back as a 200 body with an
// `error` string and empty items — never an HTTP error (qmd.rs's Ok(Json(..))).
// ─────────────────────────────────────────────────────────────────────────────

import type { DaemonConfig } from '../contract.ts';
import { json, text } from './http.ts';
import { MISSING_Q_BODY } from './search.ts';
import { qmdSearch } from '../proxies/qmd.ts';

export async function qmdSearchRoute(config: DaemonConfig, params: URLSearchParams): Promise<Response> {
  const q = params.get('q');
  if (q === null) return text(400, MISSING_Q_BODY, 'text/plain; charset=utf-8');

  const nRaw = params.get('n');
  const rerankRaw = params.get('rerank');
  const result = await qmdSearch(config.orgRoot, {
    q,
    mode: params.get('mode') ?? undefined,
    n: nRaw !== null && nRaw !== '' ? Number(nRaw) : undefined,
    rerank: rerankRaw !== null ? rerankRaw === 'true' : undefined,
    collections: params.get('collections') ?? undefined,
  });
  return json(result);
}
