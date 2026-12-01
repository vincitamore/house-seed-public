---
type: knowledge
created: '2026-04-20'
updated: '2026-04-20'
tags:
  - architecture
  - pattern
  - systems-design
  - collaboration
  - agent-harness
title: Container Before Corpus
---

# Container Before Corpus

## The Pattern

Systems that accrete content over time are usually designed container-first: the folder structure, the frontmatter schema, the app surface, the pipeline topology. The container ships; the corpus is supposed to flow into it.

The *failure mode* of this design — common enough to name — is that the container looks done and the system appears complete, while the corpus behind it is stale, thin, or actively rotting. The surface lies about the substance. Users (including the operator) read the surface as truth and make decisions against a fiction.

The container hasn't malfunctioned. It is doing exactly what it was designed to do — render whatever corpus exists. But the corpus has no independent pressure to stay synchronized with what the container implicitly promises, so entropy wins whenever operator attention lapses.

## Diagnostic Signatures

- An app surface that implies breadth it doesn't have (a library with 3 resources instead of 60+).
- A summary doc (`current-state.md`, dashboard, status page) whose headline numbers diverge from the data below them.
- An inbox folder where the schema is clean and the items are stale.
- A pipeline whose outputs aren't consumed, so the outputs pollute the pipeline's own next-cycle inputs.
- A review queue whose count is stable because additions and ratifications happen at the same average rate — but individual items age past their usefulness.
- Any system where the *shape* of the artifact is enforced mechanically and the *freshness/coverage* of the content depends entirely on human discipline.

When you notice yourself reading a container and wondering whether to trust it, it's already exhibiting the pattern.

## Why It Recurs

1. **Asymmetric maintenance costs.** Building the container is a design problem — done once, crystallized. Maintaining the corpus is an ongoing discipline problem — done forever, never crystallized. The former is tractable for the kinds of minds that build systems; the latter is the kind of work such minds are structurally worst at sustaining.
2. **The container signals progress.** Shipping the folder/schema/surface feels like shipping the system. Metrics (file counts, table rows, test suites) often measure container-health, not corpus-health, so the feedback loop reinforces building more containers rather than filling existing ones.
3. **Container changes are visible; corpus decay is silent.** A git diff catches a renamed file immediately. An unreconciled count, a stale inbox, an aging library gap — these accumulate without events, so no trigger fires.
4. **Derived counts without source-of-truth ties.** When a container's visible summary (count, status line, dashboard) is hand-maintained rather than derived from the corpus, drift between summary and substance is the default outcome.

## Interventions

- **Derive, don't declare.** Wherever possible, counts and summaries should be computed from the corpus, not typed by a human. If `## Active Tasks (N)` is maintained by hand, every touch is a drift opportunity. If it's computed from frontmatter, drift is impossible by construction. *(Or drop the count entirely and let consumers ask the authoritative tool — this is the zero-cost intervention when derivation isn't cheap.)*
- **Promote corpus debt to visible debt.** Surface metrics that shame the container when the corpus trails. Library showing "3/60+ resources ingested." Inbox showing oldest-captured age. Review queue showing oldest-unreviewed age. The container should tell on itself.
- **Separate container-review from corpus-review.** Shipping a new folder structure is a design review; filling it is a discipline review. Conflating them means the discipline half never lands because "we shipped the thing."
- **Schedule corpus-filling as work, not maintenance.** Content ingestion, triage passes, and reconciliation should appear on task lists with the same weight as feature builds. Calling them "housekeeping" invites them to lose every prioritization contest.

## The Broader Principle

The cheapest-to-build and most-satisfying-to-build part of any content system is the container. The hardest and most thankless part is the corpus. Every system that ships container-first has already absorbed this cost imbalance implicitly — it is only the *explicit* acknowledgment that the corpus half will not maintain itself that prevents the system from becoming a beautifully-designed lie over time.

The pattern has a specific corollary for agent-assisted work: agents are *very good* at building containers and producing advisory-output. They are structurally worse at sustaining corpus-level discipline across time without prompting. Multi-agent systems that default to "produce more artifacts" amplify the container/corpus gap rather than closing it, unless ratification and ingestion paths are designed with equal care.

## Instances

Surfaced across the 04-19 dream-digest cycle as "four surfaces, one disposition":

- **Scriptorium library.** The reader app ships a resource drawer for 60+ sources; 3 are ingested. The container claims the breadth; the corpus supplies none of it.
- **`context/current-state.md` active-task header.** The `## Active Tasks (N)` count is hand-maintained. On 2026-04-13 it declared 12 while the frontmatter had 17 (five-item drift). Refreshed 2026-04-17. By 2026-04-20 it had drifted again — by two this time. Two captures (`2026-04-13T15-06-37…` and `2026-04-20…`) document the same defect a week apart. The container (the nicely-formatted summary) is performing perfectly. The corpus (the actual frontmatter) is simply not connected to it.
- **Mercury inbox.** Folder topology is clean (`captures/`, `decisions/`, `ideas/`, `investigations/`). Contents are stale inside — 74 items, many multi-week-old, some flagged by Mercury project-health across 3+ consecutive digests without disposition.
- **Dream output pipeline.** Dreams produce manifests to `forge/sessions/`. The review-status schema exists; the review discipline does not keep pace. Unreviewed outputs then appear as sources in the next dream's inputs (project-health reading stale project-health reports), polluting the pipeline's own corpus.

The same defect shape appears in the realmwright lint violation fixed 2026-04-20 (`realmwright-complete-milestones-1-through-6.md` status-complete but unmoved from `tasks/` root for 9 days) — the frontmatter schema (container) enforced a status field, but the directory-location discipline (corpus side) didn't propagate.

## Related

- [[avoidance-of-finality-not-effort]] — sibling pattern; why the corpus doesn't get triaged even when it's cheap to do so
- [[scaffolding-recursion]] — sibling pattern; containers whose only corpus is other containers
- [[naming-substitutes-for-deciding]] — sibling pattern; vocabulary as container for action
- [[knowledge/architecture/patterns/principles/reflexive-pattern-application-kb-exhibits-its-own-diagnosed-failures]] — the KB itself exhibits container-before-corpus when diagnosed patterns go unapplied
- [[authored-substrate-inscribes-the-authoring-agent-profile]] — agents preferentially build containers; this is the operator-facing consequence
- — spec-language instance: authoring tools (the container) built before the spec library has field traction repeat IMS LD's death; read-only-first adoption defers the container until the corpus proves the need
- [[two-axis-instrument-test-reflexive-and-own-runtime]] — the decision procedure that operationalizes deferring the container: a capability graduates from recipe to instrument only when execution demonstrably proves the need, not on anticipation
