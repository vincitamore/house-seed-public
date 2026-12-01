// ─────────────────────────────────────────────────────────────────────────────
// proxies/qmd.ts — the QMD semantic-search proxy. Byte-faithful port of the
// legacy Rust handler (src-tauri/src/server/qmd.rs, request path only).
//
// MECHANISM: the long-lived qmd daemon (`qmd mcp --http --port 8181`, kept warm
// with models in memory) exposes `POST /query` with body
//   { searches: [{type:"lex"|"vec", query}], limit, rerank, collections? }
// returning { results: [{ docid, file, title, score, snippet, ... }] }.
// qmd binds `localhost`, which on Windows resolves to ::1 before 127.0.0.1 — so
// we PROBE 127.0.0.1:8181 then [::1]:8181 for /health and use whichever answers
// (the IPv6 variant is what actually answers on this host). We DO NOT spawn or
// own the daemon's lifecycle — that stays with whatever launched it; here we are
// a pure request-time client, replicating qmd.rs's per-request behavior.
//
// Vitrum mode → daemon sub-queries: vec/vector/semantic → [vec]; hybrid →
// [lex,vec]; anything else → [lex]. Results' qmd://<abs>:<line> URIs are mapped
// down to org-relative paths. Any failure (daemon down / non-2xx / parse) →
// a 200 body with an `error` string and empty items (never an HTTP error).
// ─────────────────────────────────────────────────────────────────────────────

const DAEMON_PORT = 8181;
const DAEMON_BASE_URL_V4 = 'http://127.0.0.1:8181';
const DAEMON_BASE_URL_V6 = 'http://[::1]:8181';

/** Remembered base URL once a probe succeeds (mirrors the Rust OnceLock). */
let cachedBaseUrl: string | null = null;

// ── wire shapes ───────────────────────────────────────────────────────────────

export interface QmdSearchItem {
  path: string;
  line?: number; // skip_serializing_if none
  title: string;
  score: number;
  snippet: string;
  docid: string;
}
export interface QmdSearchWire {
  query: string;
  mode: string;
  count: number;
  items: QmdSearchItem[];
  error?: string; // skip_serializing_if none
}

export interface QmdSearchParams {
  q: string;
  mode?: string;
  n?: number;
  rerank?: boolean;
  collections?: string;
}

// ── pure helpers (independently tested) ────────────────────────────────────────

interface SubQuery {
  type: 'lex' | 'vec';
  query: string;
}

/** Map a Vitrum mode (already free-form) onto qmd sub-queries. */
export function buildSubQueries(mode: string, query: string): SubQuery[] {
  switch (mode) {
    case 'vec':
    case 'vector':
    case 'semantic':
      return [{ type: 'vec', query }];
    case 'hybrid':
      return [
        { type: 'lex', query },
        { type: 'vec', query },
      ];
    default:
      return [{ type: 'lex', query }];
  }
}

/** n defaults to 15, clamped to [1,50] (qmd.rs). */
export function clampN(n: number | undefined): number {
  const v = n === undefined || Number.isNaN(n) ? 15 : Math.trunc(n);
  return Math.min(50, Math.max(1, v));
}

/**
 * Resolve short collection names (e.g. `forge`, `knowledge,tasks`) to the
 * absolute backslash paths qmd's daemon filters on: `<orgRoot>\<short>`. Only
 * called when the `collections` param is present; empty/blank names dropped.
 * Returns undefined when the param is absent (daemon then searches all).
 */
export function resolveCollections(orgRoot: string, collections: string | undefined): string[] | undefined {
  if (collections === undefined) return undefined;
  const root = orgRoot.replace(/\//g, '\\').replace(/\\+$/, '');
  return collections
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map((short) => `${root}\\${short}`);
}

/**
 * `qmd://C:\...\opus\knowledge/foo.md:75` → { path:"knowledge/foo.md", line:75 }.
 * Strips the qmd:// scheme, splits a trailing :N line number (before separator
 * normalization so a Windows drive colon isn't mis-parsed), normalizes `\`→`/`,
 * then case-insensitively strips the org root. Non-org (e.g. materia) paths stay
 * absolute (forward-slashed). Ported verbatim from qmd.rs::normalize_file_ref.
 */
export function normalizeFileRef(raw: string, orgRoot: string): { path: string; line?: number } {
  const stripped = raw.startsWith('qmd://') ? raw.slice('qmd://'.length) : raw;

  let body = stripped;
  let line: number | undefined;
  const idx = stripped.lastIndexOf(':');
  if (idx >= 0) {
    const tail = stripped.slice(idx + 1);
    if (tail.length > 0 && /^\d+$/.test(tail)) {
      body = stripped.slice(0, idx);
      line = Number.parseInt(tail, 10);
    }
  }

  const normalized = body.replace(/\\/g, '/');
  const rootNormalized = orgRoot.replace(/\\/g, '/');
  const rel = normalized.toLowerCase().startsWith(rootNormalized.toLowerCase())
    ? normalized.slice(rootNormalized.length).replace(/^\/+/, '')
    : normalized;

  return line !== undefined ? { path: rel, line } : { path: rel };
}

// ── daemon probing + query ──────────────────────────────────────────────────────

async function healthCheck(baseUrl: string): Promise<boolean> {
  try {
    const r = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(500) });
    return r.ok;
  } catch {
    return false;
  }
}

async function probeDaemon(): Promise<string | null> {
  for (const url of [DAEMON_BASE_URL_V4, DAEMON_BASE_URL_V6]) {
    if (await healthCheck(url)) return url;
  }
  return null;
}

interface RawQmdItem {
  docid?: unknown;
  score?: unknown;
  file?: unknown;
  title?: unknown;
  snippet?: unknown;
}

/**
 * Execute a qmd search, returning the wire body the TUI consumes. `deps`-free
 * (takes orgRoot). Never throws: all failure modes map to a 200-shaped body
 * with `error` set and empty items — exactly qmd.rs's Ok(Json(..)) arms.
 *
 * `probe`/`post` are injectable for tests (default to the real daemon at :8181).
 */
export async function qmdSearch(
  orgRoot: string,
  params: QmdSearchParams,
  probe: () => Promise<string | null> = probeDaemon,
  post: (url: string, body: unknown) => Promise<Response> = (url, body) =>
    fetch(`${url}/query`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    }),
): Promise<QmdSearchWire> {
  const query = params.q.trim();
  if (query.length === 0) {
    return { query, mode: 'lex', count: 0, items: [] };
  }

  const mode = (params.mode ?? 'lex').toLowerCase();
  const n = clampN(params.n);
  const rerank = params.rerank ?? true;
  const collections = resolveCollections(orgRoot, params.collections);

  const requestBody: Record<string, unknown> = {
    searches: buildSubQueries(mode, query),
    limit: n,
    rerank,
  };
  if (collections !== undefined) requestBody.collections = collections;

  // Resolve the daemon URL (cached once found, else probe now).
  let baseUrl = cachedBaseUrl;
  if (baseUrl === null) {
    baseUrl = await probe();
    if (baseUrl === null) {
      return {
        query,
        mode,
        count: 0,
        items: [],
        error: `qmd daemon unreachable on port ${DAEMON_PORT} (neither 127.0.0.1 nor [::1]) — is it still starting up?`,
      };
    }
    cachedBaseUrl = baseUrl;
  }

  let resp: Response;
  try {
    resp = await post(baseUrl, requestBody);
  } catch (e) {
    return { query, mode, count: 0, items: [], error: `qmd daemon unreachable at ${baseUrl} — still warming up? (${String(e)})` };
  }

  if (!resp.ok) {
    let bodyText = '';
    try {
      bodyText = await resp.text();
    } catch {
      /* ignore */
    }
    return { query, mode, count: 0, items: [], error: `qmd daemon error ${resp.status}: ${bodyText}` };
  }

  let parsed: unknown;
  try {
    parsed = await resp.json();
  } catch (e) {
    return { query, mode, count: 0, items: [], error: `qmd daemon response parse error: ${String(e)}` };
  }

  const rawResults: RawQmdItem[] =
    typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { results?: unknown }).results)
      ? ((parsed as { results: RawQmdItem[] }).results ?? [])
      : [];

  const items: QmdSearchItem[] = rawResults.map((r) => {
    const { path, line } = normalizeFileRef(typeof r.file === 'string' ? r.file : '', orgRoot);
    return {
      path,
      line,
      title: typeof r.title === 'string' ? r.title : '',
      score: typeof r.score === 'number' ? r.score : 0,
      snippet: typeof r.snippet === 'string' ? r.snippet : '',
      docid: typeof r.docid === 'string' ? r.docid : '',
    };
  });

  return { query, mode, count: items.length, items };
}

/** Test-only: reset the memoized base URL between cases. */
export function __resetQmdCache(): void {
  cachedBaseUrl = null;
}
