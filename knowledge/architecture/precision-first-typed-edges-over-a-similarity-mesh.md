---
type: knowledge
created: 2026-07-02
updated: 2026-07-02
tags: [architecture, knowledge-graph, semantic-edges, precision, abstention, vinculum, judgment, evaluation]
---
# Precision-first typed edges over a similarity mesh

For a knowledge graph over a curated corpus, a **sparse set of typed, quote-justified, abstention-default edges is worth more than a dense similarity mesh**. The precision discipline is not a quality preference layered on top — it is what makes the layer queryable, governable, and maintainable at all.

Ratified as the design fork before the build ( ratification 1) and proven by the full-corpus run (2026-07-02): 139 units, 4,489 judged pairs, 1,116 served edges ( Workstream B).

## The disciplines, and what the run exhibited

- **There is deliberately no `similar-to` type.** An edge that adds no type, direction, or payload over a wikilink is pure noise — embedding nearness is a *nomination* signal, never itself warrant. A similarity mesh is the degenerate case: every edge is `similar-to`, so no edge means anything.
- **Abstention is the default verdict.** The full run abstained on 3,300 of 4,489 pairs (~73%); survivor rates ran ~19–26% by cluster density. A judge that types most of its pairs is miscalibrated, not thorough.
- **The quote is the edge.** Every served edge carries a verbatim quote from one of the two docs, mechanically verified at ingest (exact or whitespace-tolerant match — paraphrase is refused). The run's entire rejection set — 13 of 4,489 — was elided/paraphrased quotes caught by this gate; **zero fabricated exhibits landed**. The gate converts "trust the judge" into "check the substring."
- **Confidence is a tier, not a float.** Served state is `asserted`/`inferred` (plus staged `candidate`); the judge's calibrated 0–1 is retained in provenance for the eval harness only. "Why 0.73?" is un-adjudicable; "is the relation explicitly stated in the text?" is checkable against the quote.
- **Staleness is owned by structure.** Every served edge carries a verify-key (endpoint content hashes + an 80-char quote anchor), so edge warrant is re-checkable forever after: hash drift with the anchor intact re-stamps; anchor gone demotes. Entry is dear, exit is cheap — the lattice's admission/demotion asymmetry applied to edges.
- **The funnel concentrates judgment where it pays.** Nomination is cheap machine work (embedding KNN + co-link 2-hop + rare-tag co-occurrence, blended and clustered); judgment is the expensive step. The exhibit gate then made judgment itself delegable: a mid-tier judge (Sonnet) held 98% keep-recall against the frontier baseline *because* the mechanical gate bounds what a weaker judge can get wrong ([[sonnet-5-adequate-for-exhibit-gated-protocol-judging]]) — tier calibration stays an eval-harness concern.

## The honest limit

Precision-first **sacrifices recall, on purpose**. The asymmetry that justifies it: a missing edge is cheap to add in a later pass; a spurious edge poisons every query, view, and downstream inference over the graph, and its removal cost scales with everything built on it. The value of the sparse layer realizes in scoped neighborhood views and richer signal for attention machinery — not in "fixing" the full-corpus hairball, which stays a hairball at any edge count.

## Related

- [[semantic-graph-layer-is-a-merge-not-a-rebuild]] — the companion doctrine: where the layer lives architecturally
- [[graph/README]] — the 15 types / 6 families, curation rules, staged-trust governance
- — the ratified fork this doctrine descends from
- [[sonnet-5-adequate-for-exhibit-gated-protocol-judging]] — the judge-economics exhibit
