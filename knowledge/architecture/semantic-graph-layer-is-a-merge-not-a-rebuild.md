---
type: knowledge
created: 2026-07-02
updated: 2026-07-02
tags: [architecture, knowledge-graph, semantic-edges, derived-state, vinculum, vitrum, graph, sovereignty]
---
# A semantic graph layer is a merge, not a rebuild

When adding a derived semantic layer (typed edges, similarity, clustering) over an existing hand-authored link graph, the correct architecture is a **separate canonical store merged at the serving boundary** — never a rebuild of the base graph, and never a write-back into the base layer's substrate.

Proven at full scale by the vinculum/vitrum build (2026-07-01→02): 139 judge units over the durable corpus, **1,116 served typed edges merged over a ~4.6K-node wikilink graph with zero disturbance to the base graph** — the wiki-only view is provably byte-identical before and after ( Workstream B).

## The shape

- **Base layer**: `[[wikilinks]]` in the documents themselves — hand-authored, source-of-truth inseparable from the docs.
- **Derived layer**: `graph/edges.jsonl` — its own canonical store with its own schema, tiers, provenance, and verify-keys ([[graph/README]]).
- **The merge is read-time, at the serving boundary**: the daemon's `/api/graph?edges=wiki|semantic|both`. The default (`wiki`) skips the derived-store read entirely — the base behavior is unchanged by construction, not by testing.
- **The collision rule is declared at the merge, not in either store**: an edge between an already-wikilinked pair carries `refines_wikilink` and *replaces* the plain link in the merged view — one edge per pair, never parallels.
- **Renderers treat the derived layer as overlay**: render-only, contributing no layout force; toggling it can never reflow the base graph.

## Why merge beats rebuild

1. **Independent lifecycles.** The wiki graph changes with every doc edit; the semantic layer changes only on judged derivation runs. Coupling them into one store forces either re-derivation on every edit or a stale base graph. Separate stores let each layer own its own freshness discipline.
2. **Trust gradient.** Hand-authored links are operator-warranted; derived edges are judge-warranted under staged trust (`graph/` is deliberately outside Mercury's write surface until the eval harness exhibits precision — ratification 3). A single merged store would flatten a governance distinction that must stay legible.
3. **Reversibility.** A read-time merge is turned off with a query parameter. A rebuild is un-rebuilt only by restore.
4. **The exception proves the rule.** Where the derived layer *does* write into the base substrate — `backfill-links` promotes high-tier judged edges into `## Related` wikilinks — it is a deliberate, one-way, verify-key-re-stamped promotion of judged content, not a sync. The write direction is always derived → base by explicit act, never automatic reconciliation.

## The incremental corollary

The derived store is **derived state that carries its own rebuild recipe**: full re-derivation is always available, and the incremental path is *the same derivation scoped to a delta* (corpus-manifest diff → affected pairs → re-judge). The judged-pairs ledger (`graph/judged.jsonl`) is what makes this cheap — every pair a judge ever saw carries a durable verdict, so re-runs and fresh devices never re-pay judgment. Maintenance never rebuilds the base graph and never re-derives the unaffected remainder.

## Related

- [[graph/README]] — the container: store files, schema authority, curation rules
- — the four ratified design decisions
- [[precision-first-typed-edges-over-a-similarity-mesh]] — the companion doctrine: what earns an edge at all
- — the build record (Workstream B)
- [[knowledge/architecture/qmd-local-hybrid-semantic-search-for-markdown-knowledge-bases]] — the other retrieval layer over the same corpus; qmd answers "what matches this query" (BM25 + vector), this layer answers "what is typed-related to this doc" — complementary discovery mechanisms, not competing ones
