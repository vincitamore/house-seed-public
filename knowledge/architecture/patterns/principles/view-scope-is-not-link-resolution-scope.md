---
type: knowledge
created: 2026-04-27
updated: 2026-04-27
tags: [design-principle, org-system, integration, knowledge-graph, ui-architecture]
---

# View scope is not link-resolution scope

## Principle

When building a UI surface over an interconnected org system (knowledge / tasks / inbox / reminders / forge / projects / archive), the surface's *list scope* (which subset of documents the user is browsing) is fundamentally different from its *link-resolution scope* (which subset of documents wikilinks can point to).

**The list filter is for browsing. The link graph is universal.** Conflating the two re-silos a system that's deliberately interconnected.

## The mistake

In Vitrum's KB tab Phase 2, I implemented an "Outbound" sidebar showing where each article points to — and resolved wikilinks against the KB's `items` array (filtered to `type: 'knowledge'`). Result: a KB article linking to a task, an inbox decision, or a project README rendered as `(unresolved)` even though all those targets exist and are correctly indexed. The article looked broken. It wasn't — the resolver was just blind to anything outside its tab.

Operator's correction was decisive: *"those are real targets — they are task and inbox items that ARE related and should be viewable here. Obviously all of the materia is an interconnected system and the KB shouldn't be siloed or isolated."*

Right. The KB tab is a *view* of the knowledge subset. The hyperlinks coming out of any individual article are part of the *whole graph* — which is the substrate's reason for existing.

## Heuristics

1. **List scope answers "what should I show in this pane?"** It belongs to the UI layer and is correctly type-/folder-/tag-filtered.

2. **Link-resolution scope answers "where does this reference go?"** It belongs to the substrate layer and should always be global. A wikilink in a knowledge article that points to a task should resolve, render with a type badge ("task"), and navigate cross-system on click.

3. **Backlinks were always global** in well-built systems (the server computes them from a global index). If your *outbound* resolution doesn't match that scope, the architecture is asymmetric for no good reason.

4. **Type badges, not exclusion**, are the right answer to mixed-type results. A "Linked from" or "Related" panel showing five tasks, two knowledge articles, and a forge handle — each with a small color-coded type chip — is more honest than five entries followed by twelve "unresolved."

5. **The boundary between view and substrate is "what filter am I applying *now*"** — not a structural divide. A list filter is something the user can toggle (`type=knowledge` → `type=task`); link resolution can't be filtered because the link target is fixed at write-time.

## Where this bit

The bug shape was specific to Vitrum but the principle is general:

- A KB browser where outbound links to tasks render `(unresolved)`
- A task viewer where wikilinks to inbox decisions render `(unresolved)`
- A graph view where edges only show within a single type (instead of across all types)
- A search UI where results are scoped to "current tab" instead of corpus-global with type chips

All the same shape: confusing the user's *current viewing filter* with the *graph's connectivity*.

## Counter-position

Sometimes scope-narrowing IS desirable for resolution — e.g. an autocomplete in a "create knowledge article" dialog should probably suggest only knowledge filenames, not tasks. The distinguishing question:

- **"What can the user see right now?"** → narrow scope is fine
- **"What does this existing reference mean?"** → must be global

Disambiguating "create" (narrow) from "navigate" (broad) is usually the right cut.

## Implementation note (Vitrum-specific)

Server-side: `DocumentIndex.resolveLink(target)` already searched the global index for backlink computation. Making it `public` and calling it for outbound links in the file detail endpoint cost ~10 lines of code. The fix was small because the substrate was already correct — only the UI layer was confused.

Client-side: KbPreview now consumes `doc.resolvedOutbound: ResolvedLink[]` (server-resolved, cross-system) for both the sidebar AND the wikilink click handler. A type badge per row shows "kb / task / inbox / proj / rem" so the user sees at a glance that the reference graph spans the whole substrate.

## Field-tested

Vitrum KB tab redesign Phase 2 (2026-04-27). Initial implementation siloed wikilink resolution to the KB tab's items; operator caught immediately. Fix: server-side cross-system resolver exposed publicly, client renders type-badged resolved links + collapsed unresolved-tail. See `tasks/vitrum-kb-tab-responsive-shell-phase-1.md` (subsumes Phase 2 acceptance) and the Phase 2 decision in `inbox/decisions/vitrum-kb-tab-responsive-redesign.md`.

## Related

- — the index is a primitive; don't build a parallel "view-scoped resolver" alongside it
- [[phase-derived-ui-state-over-sentinel-derived-ui-state]] — list scope is a phase (filter), link resolution is structural
- [[indirection-channel-bifurcation-and-atomicity-three-structural-patterns]] — the navigation channel and the listing channel are different surfaces over the same atomic substrate
- — short-form resolution is the substrate guarantee that makes this principle implementable cheaply
