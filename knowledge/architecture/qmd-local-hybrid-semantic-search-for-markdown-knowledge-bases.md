---
type: knowledge
created: '2026-03-02'
updated: '2026-07-26'
tags:
  - qmd
  - semantic-search
  - search
  - sqlite
  - embeddings
  - examen
title: QMD local hybrid semantic search for markdown knowledge bases
---
# QMD local hybrid semantic search for markdown knowledge bases

## What QMD Is

QMD (Query Markup Documents) is Tobi Lutke's (Shopify founder) local-only hybrid search engine for markdown files. Not Qdrant — uses SQLite (FTS5 + sqlite-vec). Package: `@tobilu/qmd`. Runs on Node.js >= 22 or Bun >= 1.0.0. Storage at `~/.cache/qmd/index.sqlite`.

Zero external API calls. All models run locally via `node-llama-cpp` with GGUF quantization. Fully sovereign.

## Three Local Models (~2GB total)

| Model | Size | Purpose |
|-------|------|---------|
| embedding-gemma-300M (Q8_0) | ~300MB | Vector embeddings (384-dim float32) |
| qwen3-reranker-0.6b (Q8_0) | ~640MB | Cross-encoder re-ranking |
| qmd-query-expansion-1.7B (Q4_K_M) | ~1.1GB | Fine-tuned query expansion |

## Search Pipeline

1. **BM25 Probe** — Quick FTS5 full-text search. If strong signal (score >= 0.85 with gap >= 0.15), skip expansion.
2. **Query Expansion** (conditional) — Fine-tuned LLM generates alternative query formulations.
3. **Parallel Retrieval** — BM25 + vector (cosine similarity) across original and expanded queries.
4. **RRF Fusion** — Reciprocal Rank Fusion with k=60. Original query weighted 2x heavier.
5. **LLM Re-ranking** — Qwen3-reranker scores top 30-40 candidates with binary relevance judgments.
6. **Position-Aware Blending** — Merges RRF and reranker scores adaptively: ranks 1-3 favor RRF (75%/25%); ranks 4-10 balanced (60%/40%); ranks 11+ favor reranker (40%/60%).

Smart markdown-aware chunking: ~900 tokens/chunk, ~135 token overlap, respects headings/code fences, never splits inside code blocks.

## MCP Server (6 tools)

| Tool | Function |
|------|----------|
| `qmd_search` | BM25 keyword search |
| `qmd_vector_search` | Semantic vector similarity |
| `qmd_deep_search` | Full hybrid pipeline (expansion + RRF + reranking) |
| `qmd_get` | Retrieve document by path or docid |
| `qmd_multi_get` | Batch retrieval via glob or docid list |
| `qmd_status` | Index health and collection metadata |

Daemon mode (`qmd mcp --http`): localhost:8181, keeps models loaded in VRAM, reference-counted sessions with 5-minute idle disposal. Cold start ~15-16s (model loading).

Claude Code integration: `claude marketplace add tobi/qmd` or manual MCP config.

## Examen Search Current State (for comparison)

Both `knowledge_search` and `archive_search` are naive substring matching. Full filesystem scan per query, no caching, no index. Scoring: title match +10, tags match +5, content occurrences +1 each (max 10). No tokenization, no stemming, no fuzzy matching, no word boundaries. Excerpts always from file start, not near match.

## Integration Plan

**Option A (recommended): QMD as standalone MCP server.** Add QMD alongside Examen. Update CLAUDE.md to prefer `qmd_deep_search` for semantic queries. Zero Examen code changes. Mercury dream action for periodic re-indexing.

**Option B: Examen proxies to QMD.** Single tool surface but couples systems.

**Option C: Replace Examen search internals.** Most work, tightest integration.

## QMD vs Qdrant

QMD is purpose-built for personal markdown KBs. Qdrant is a general-purpose vector database for production scale. For materia, QMD is the natural fit — same use case it was designed for.

## Performance Characteristics (per-invocation mode)

Measured 2026-04-12 on `@tobilu/qmd@2.1.0`, materia index (677 docs, 1659 chunks), spawning `node dist/cli/qmd.js <subcommand>` fresh per call:

| Subcommand | Cold (first call) | Warm (subsequent) | Notes |
|------------|------------------|-------------------|-------|
| `search <q>` (BM25) | ~200ms | ~200ms | No models; negligible |
| `vsearch <q>` (vector) | ~2.5s | ~2.5s | Embed query; model stays on disk |
| `query <q>` (hybrid) | **~44s** | **~4s** | LLM query expansion dominates cold start |
| `query 'lex:<q>\nvec:<q>'` (skip expansion) | ~3s | ~3s | Bypass LLM expansion via query-document format |

**Cold-start cost is LLM model load from disk**, not compute — so OS page cache warms it for subsequent spawns within the same uptime, even across separate node processes. That's why warm is ~11× faster than cold without needing a persistent daemon.

### Warm-Up Pattern

If you're integrating qmd as an interactive search surface (UI click → fresh `node` spawn), fire a dummy hybrid query at server startup to pay the cold-start cost before the user arrives:

```rust
pub fn spawn_warmup() {
    tokio::spawn(async {
        let mut cmd = Command::new(&node_path);
        cmd.arg(qmd_js_entry).arg("query").arg("warmup")
           .arg("--json").arg("--no-rerank").arg("-n").arg("1");
        let _ = cmd.output().await; // fire and forget
    });
}
```

**Also required:** client-side fetch needs a generous timeout (180s recommended for hybrid) — default reqwest/fetch timeouts (~30s) will silently drop cold-start calls and surface as "0 results" with no error.

Reference instantiation: `archive/instruments/vitrum-legacy/src-tauri/src/server/qmd.rs` (warmup spawned from `mod.rs` right after file watcher binds).

### When NOT to Use Per-Invocation Spawns

Per-invocation spawn breaks down for **interactive search UIs** where queries fire as the user types. Three compounding failure modes observed in Vitrum (2026-04-13):

1. **Warmth decays under idle.** A warmed-up qmd returns hybrid in ~4s for ~30 seconds after the warmup, then OS page cache evicts the GGUF files and the next call pays the full ~44s cold start again. Any interactive surface where the user pauses for a minute will feel ice-cold on their next query.

2. **Debounced search pileups.** A search-on-type UI with a 400ms debounce will fire 6–8 parallel hybrid subprocesses as the user types a 30-char phrase. Every spawn independently tries to load the LLM model. They thrash the page cache against each other, and individual call durations balloon from ~4s to 15–75s each. Worst-case latency scales linearly with the number of piled-up processes.

3. **Partial warmup.** `qmd query warmup` doesn't load every model qmd might need — only what the "warmup" query touches. A warmup that completes in ~10s hasn't actually loaded the full pipeline; the first real call still eats cold-start cost.

**If you're integrating qmd as an interactive search surface, use `qmd mcp --http --daemon`:**
- Spawn once at server startup (~15-16s one-time cold start)
- Every subsequent query is ~400ms-1s (no process spawn, no file load)
- Models stay loaded in one long-lived process; warmth is guaranteed
- PID file at `~/.cache/qmd/mcp.pid` — daemon survives across Vitrum restarts
- Client talks HTTP/JSON to `http://127.0.0.1:8181`

Per-invocation spawn is still correct when queries are genuinely occasional (CLI tools, background scripts, operator-initiated research).

### Daemon HTTP API (undocumented but stable as of qmd 2.1.0)

The daemon exposes both the MCP protocol at `/mcp` (session-based, full JSON-RPC dance) AND a simpler REST endpoint at `/query` and `/search`. **Use the REST endpoint — it's dramatically simpler and the functional equivalent minus LLM query expansion.**

**`POST /query`** (alias: `POST /search`)

Request body:
```json
{
  "searches": [
    { "type": "lex", "query": "BM25 keyword text" },
    { "type": "vec", "query": "semantic natural language" },
    { "type": "hyde", "query": "hypothetical answer text" }
  ],
  "limit": 20,
  "minScore": 0,
  "rerank": true,
  "collections": ["knowledge", "tasks"],
  "intent": "disambiguation context — does not search on its own"
}
```

Response body:
```json
{
  "results": [
    {
      "docid": "#abc123",
      "file": "qmd://C:\\Users\\...\\materia\\knowledge/foo.md:75",
      "title": "Document Title",
      "score": 0.94,
      "context": "...",
      "snippet": "@@ -74,4 @@ (73 before, 18 after)\n..."
    }
  ]
}
```

**`GET /health`** — returns 200 when the daemon is accepting requests. Use this to probe whether the daemon is alive before a first search.

**Mode mapping** for an interactive UI:
- `lex` → `[{type: "lex", query}]`
- `vec` → `[{type: "vec", query}]`
- `hybrid` → `[{type: "lex", query}, {type: "vec", query}]` (and optionally `{type: "hyde"}`)

### Query-grammar trap: hyphens are negation operators in vec/hyde

`vec` and `hyde` sub-queries do **not** support negation, and the parser reads a hyphen anywhere in the string as a `-term` negation operator. A hyphenated compound therefore hard-errors rather than degrading:

```
Structured search (vec): Negation (-term) is not supported in vec/hyde queries.
Use lex for exclusions.
```

This fires on ordinary vocabulary, not just deliberate exclusions — `self-taught`, `multi-vendor`, `father-to-son`, `single-source`, `container-before-corpus`. House naming is dense with hyphenated compounds, so this is a frequent trap rather than an edge case.

**Fix**: strip hyphens to spaces in `vec`/`hyde` sub-queries (`self taught`); embeddings are unaffected by the change. Keep hyphenated forms in `lex`, where the tokens are wanted verbatim. When pairing both in one call, the two sub-queries legitimately carry different spellings of the same phrase.

Observed 2026-07-26 against the live MCP surface.

**Live MCP tool surface** (as of 2026-07-26) is four tools — `query`, `get`, `multi_get`, `status` — where `query` takes the typed `searches` array documented above. The six-tool table earlier in this article (`qmd_search`, `qmd_vector_search`, `qmd_deep_search`, …) describes an older upstream surface and no longer matches what `mcp__qmd__*` exposes.

**Note on LLM query expansion**: The CLI's `qmd query <q>` runs LLM query expansion (generates synthetic lex/vec/hyde subqueries from a bare string) **before** calling the internal search. This step costs 6-45s and is dominated by LLM load. The daemon's REST `/query` does NOT auto-expand — you provide the typed subqueries directly. If you need LLM expansion for unknown-vocabulary queries, you must do it upstream (or use the MCP `query` tool over JSON-RPC at `/mcp`, which also does not auto-expand as of 2.1.0 — auto-expansion is CLI-only).

**LLM reranking** (`rerank: true`) uses the `qwen3-reranker-0.6B` model to rescore the top-40 candidates. Default ON gives noticeably better relevance, especially for semantic/hybrid. On a GPU it adds ~100-300ms; on CPU it adds seconds. Expose a toggle for CPU-only users.

Reference Rust client: `archive/instruments/vitrum-legacy/src-tauri/src/server/qmd.rs` (functions `spawn_daemon`, `health_check`, `qmd_search`).

### Interactive-UI Tactical Mitigations (if you must stay per-invocation)

If daemon mode isn't available yet, at minimum:

- **Cancel in-flight requests** when a new query starts (client `AbortController`)
- **Large debounce for hybrid mode** (≥1500ms) — or only search on Enter
- **Serialize subprocess spawns server-side** (`tokio::Mutex`) so a pileup at most runs one-at-a-time instead of N-in-parallel
- **Warn users** that cold queries are slow — surface expected latency in UI

These patch the symptoms but don't fix the root cause. Daemon mode is the architecturally correct answer for interactive use.

### Daemon Mode Still Needs Client-Side Request Cancellation

Daemon mode gives you warm state but **does not** eliminate the pileup problem for search-as-you-type. The daemon's `POST /query` handler processes requests serially (one store.search at a time per session), so typing a long query submits a chain of short-prefix requests that each monopolize the reranker for 10-30s (short prefixes produce huge BM25 candidate sets, all of which get reranked on GPU). The final typed query queues behind all the earlier ones and times out client-side.

Observed in Vitrum 2026-04-13: `"qua"` with `rerank: true` took 17s; the later `"quadrapatio ratio"` queued behind it and the client's 30s AbortController timer fired before the daemon got to it → "Request canceled" on the query the user actually cared about. Meanwhile intermediate requests on unrelated prefixes the user no longer cares about ran to completion, wasting GPU cycles.

**Required client-side wiring** for any daemon-backed interactive search:

1. **Per-effect `AbortController`**. Every useEffect / query-change handler creates a fresh `AbortController`, passes `.signal` to the fetch, and aborts on cleanup.
2. **Debounce ≥ 500ms**. Gives slow typists room; gives fast typists no pileup because each keystroke aborts the previous effect.
3. **Swallow `AbortError` in the catch** — it's expected on re-query, not a user-facing failure. Check the error message for `/abort/i` and `return;` instead of setting an error state.
4. **Forward caller `AbortSignal` through the fetch wrapper** — don't hide the cancellation behind an internal timeout-only controller. Callers should be able to cancel at will.

Reference implementation: `archive/instruments/vitrum-legacy/client/src/lib/api.ts` (`qmdSearch` accepting `opts.signal`) and `components/KnowledgeView.tsx` (effect creates `new AbortController()`, calls `controller.abort()` in cleanup).

Takeaway: daemon mode eliminates the *cold start* problem but not the *queue contention* problem. The backend has one state, one queue, and short prefix queries are inherently slow when you're running a cross-encoder reranker. Cancellation at the client is the only thing that prevents wasted work on stale queries.

## References

- [github.com/tobi/qmd](https://github.com/tobi/qmd)
- [Obsidian QMD plugin](https://github.com/achekulaev/obsidian-qmd)
- [QMD DeepWiki](https://deepwiki.com/tobi/qmd)

## Related

- — QMD integration context
