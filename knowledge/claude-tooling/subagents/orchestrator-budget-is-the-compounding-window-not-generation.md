---
type: knowledge
created: '2026-07-01'
updated: '2026-07-01'
tags: [claude-code, subagents, usage-economy, token-economics, cache, orchestration, oeconomia, speculum]
---
# The orchestrator's budget is the compounding window, not generation

Measured across 596 opus-main sessions (speculum event store, 2026-04-08→07-01, `fable-action-space-map` pipeline): the orchestrator consumed **14.58B input tokens against 55.4M output — 263:1 — and 98.5% of that input is cache-read**: re-sending the accumulated window every turn. Generation is a rounding error against the window, and 92% of generation is no-tool dialogue-reasoning (thinking), which cannot be delegated anyway.

Three operational consequences:

1. **The real cost of any freight-bearing action is `freight × expected-remaining-turns`.** A 50K-token read landing in the window at turn 20 of a 400-turn session is re-billed ~380 times. A subagent's window is disposable — billed only across its short life. So the delegation floor has a *timing* axis, not just a size axis: **delegate bulk reads early; a late read is barely worth a dispatch.**
2. **Byte-share is the wrong delegation metric.** Subagents had already absorbed 54–78% of raw read bytes lifetime-wide while the orchestrator still consumed 96% of the budget. The win is architectural — *keep freight out of the compounding window* — not volumetric ("delegate more reading").
3. **Delegation halves, never eliminates.** A well-delegated heavy session still cost 63.3M orchestrator input vs 143.8M for a comparable undelegated one (measured exemplar pair, 2026-07-01); and inline sequential heavy work is superlinearly worse (each judgment re-reads all prior freight from cache). The irreducible orchestrator spend — design, calibration, briefs, ingest — is front-loaded and large.

Corollary finding from the same corpus: **freight reduction at source beats relocation** — qmd semantic search was used 64 times lifetime vs 4,000+ grep/bulk-read calls; a targeted lookup that avoids a bulk read saves the freight entirely rather than moving it to a disposable window.

Where the delegation doctrine lives: [[skill://oeconomia]] (the contract formed from this measurement) · full map at `forge/output/fable-action-space-map/layer1-synthesis.md` · caveat: the 263:1 ratio compresses to ~5–6:1 if cache-reads are weighted at 0.1×, but the direction — input/freight dominates — is invariant.

A concrete historical instance of budget wasted the other way — not window-bloat but redundant generation — is : 5 agents reading the same sources without differentiated lenses produced ~80% overlapping content, ~60% of that dispatch's budget spent for no additional signal.
