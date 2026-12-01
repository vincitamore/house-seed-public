# graph/ — the typed semantic edge layer

The committed container (⬚) for typed, quote-justified semantic edges over the opus substrate — the relations the sparse hand-authored `[[wikilinks]]` drop. Derived by **vinculum** (`instruments/vinculum/`), served by the **vitrum** daemon (merged into `/api/graph`). Ratified 2026-07-01: full design provenance in `forge/output/substrate-graph-layer/` (layer0 edge-schema + pipeline-funnel).

## Files

| File | Role | Git |
|---|---|---|
| `edges.jsonl` | **Canonical served store** — one edge per line, tiers `asserted`/`inferred`. Line diffs = the edge's provenance timeline. | tracked |
| `candidates.jsonl` | **Staged review queue** — tier `candidate`, never served. Promotion = supplying evidence + verify_key (vinculum `edges add`). | tracked |
| `judged.jsonl` | **Judged-pairs ledger** — one line per pair a judge saw (`kept`/`rejected`/`abstained`), so judged-but-not-kept pairs (abstentions + gate rejections) don't vanish with the gitignored `runs/` artifacts. | tracked |
| `edges.sqlite` | Derived query projection — rebuild any time (`projectSqlite`), never the source. | ignored |

### `judged.jsonl` — the judged-pairs ledger

Append-only, git-tracked, canonical. One JSON object per line: `pair` (`[docA, docB]`, org-relative, **lexically sorted** — the canonical key), `verdict` (`kept` = an edge entered the store · `rejected` = proposed but the ingest exhibit/schema gate refused it, with `reason` · `abstained` = in the unit brief, judge proposed nothing), plus `run` (candidates-file id), `unit`, `judged` (`YYYY-MM-DD`), and `protocol` (the `JUDGE-PROMPT.md` version marker). **Dedupe key: (sorted pair, protocol)** — latest verdict wins on read; re-appending an already-present (pair, protocol) with the same verdict is a skipped no-op (idempotent). **Consumed by `vinculum gen --skip-judged`** (default ON), which drops candidate pairs already judged under the current protocol so a re-run or the full-corpus run never re-judges them. Written by `vinculum ingest` (live) and reconstructed by `vinculum ledger backfill --run <candidates.json>` from the `runs/` brief + judge artifacts.

Machine-encoded schema + the single validation gate: `instruments/vinculum/src/schema.ts` (every write passes through it). Node ids are org-relative doc paths (forward slashes); lattice-internal structure uses synthetic ids `lattice:<glyph>` / `lattice:<glyph>#F<n>`.

## The 15 types (6 families) — read off the corpus, not invented

| Family | Type | Dir | Payload |
|---|---|---|---|
| Lattice-structural | `dual-of` | ↔ | `mapping` (required) |
| | `contests-at-border` | ↔ | `discriminator` (required) |
| | `transmission-pair` | ↔ | `constraint` (required) |
| | `exemplifies` | instance → principle | — |
| | `vice-of` | anti-pattern → principle | — |
| Abstraction ladder | `generalizes` | pattern → instance | — |
| | `refines` | sharpener → sharpened (both stand) | — |
| Lifecycle-lift | `supersedes` | new → retired old | — |
| | `resolved-by` | open item → resolver | — |
| | `motivates` | decision/investigation → task | — |
| Task graph | `depends-on` | blocked → blocker | — |
| Analogy & tension | `analogous-to` | ↔ | `mapping` (required) |
| | `contradicts` | ↔ | — (asserted-only) |
| Knowledge-functional | `builds-on` | builder → foundation (uses its component/pattern) | — |
| | `addressed-by` | problem doc → solution doc | — |

The knowledge-functional family is a **pilot-driven revision** (operator-ratified 2026-07-01): all three smoke judges independently abstained on these relation classes — `depends-on` is task-graph-scoped and `resolved-by`/`motivates` are lifecycle-item-scoped, leaving component-composition and problem→solution between knowledge docs without a home. The taxonomy is read off the corpus; the pilot is part of the reading.

**There is deliberately no `similar-to`.** A typed edge that adds no type, direction, or payload over the wikilink is pure noise — if the only warrant is "these feel related," abstain.

## Curation rules (the lattice's admission/demotion discipline, applied to edges)

- **Abstention is the default.** No nameable, quotable exhibit → no edge. Served tiers require `evidence {quote, loc}` + `verify_key {src_hash, tgt_hash, quote_anchor}`.
- **Confidence is a tier, not a float** — `asserted` (exhibit explicit in the text) / `inferred` (structural pattern defensible) / `candidate` (proposed, unjudged). The judge's calibrated 0–1 is retained in `provenance.judge_confidence` for the eval harness (ratification 2: float→tier).
- **Risky types** (`dual-of`, `analogous-to`, `contradicts`) demand a stronger exhibit: `inferred` only with the payload; payload-less `contradicts` admits only `asserted` — a suspected contradiction stages as candidate.
- **De-dup vs wikilinks:** an edge between an already-linked pair sets `refines_wikilink: true` (the daemon renders ONE edge); an edge that would merely restate a wikilink is not created.
- **Volume ward:** ~12 served edges per node is the soft cap — past it, the node is accreting fuzzy edges (vinculum warns).
- **Staleness is owned by structure (↻):** `vinculum edges verify` re-hashes endpoints; hash changed + quote anchor gone = stale → demoted to candidates (`--demote`); deleted endpoint → dropped. Entry is dear, exit is cheap.

## Governance — staged trust (ratification 3)

`graph/` is **human/agent-run only** — deliberately NOT Mercury-Albedo-writable (an explicit `PROTECTED_PATTERNS` row in `instruments/mercury/src/governance.ts`) until the eval harness exhibits precision at target across two full runs. Promotion is then a deliberate governance row + exact-equality test update, not a drift.

## Scope

Durable docs only: `knowledge/` + `tasks/` + `inbox/` + `context/` (ratification 4). Forge is excluded from this build — a fold-in of sharp edges is a deferred direction once the durable layer proves the method.
