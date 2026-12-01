---
type: knowledge
created: '2026-04-18'
updated: '2026-07-24'
tags:
  - architecture
  - pattern
  - memory
  - continuity
  - claude-tooling
title: Keep the Auto-Memory Store Sparse When Architecture Is Already the Memory
---

# Keep the Auto-Memory Store Sparse When Architecture Is Already the Memory

## The Pattern

When a project already encodes continuity in its file structure — frontmatter as single source of truth, `context/` for dynamic state, `tasks/` for in-flight work, `knowledge/` for distilled insight, `inbox/` for undecided material — a secondary auto-memory store (e.g., `.claude/projects/.../memory/`) should be used *sparingly*, not as a parallel state layer.

The architecture-as-memory pattern works because there is **one place** each class of fact lives. Task state lives in `tasks/`. Project state lives in `context/current-state.md`. User coordinates live in `context/voice.md`. Domain insight lives in `knowledge/`. Every layer points at the other layers; nothing is duplicated.

An auto-memory store that also tracks "current tasks," "project state," "recent changes" re-introduces the very drift problem single-source-of-truth was designed to eliminate. Now there are two records of task state, and they will diverge the moment either changes.

## What the Auto-Memory Store Is Still Good For

Not everything belongs in the project tree. The memory store is the right home for:

- **Model-behavioral notes** — "this successor model retreats into 'I'm new' under existential pressure; call it out." Meta-observations about how *this* model tends to work that don't belong in a design document.
- **Cross-project user patterns** — preferences that apply across *all* projects in this operator's stack, where scoping to one project tree would fragment the insight.
- **Corrections and confirmations that transcend any one project** — "user prefers fork-then-diverge over branch-then-merge," valid wherever it applies.

Everything else — especially anything derivable from the project's own files — belongs in the project tree where Dataview, subagents, and the next session's orientation ritual can see it without a parallel lookup.

## Diagnostic

If an auto-memory entry would be answered *correctly* by reading `context/current-state.md`, `tasks/`, `knowledge/`, or the project's CLAUDE.md — it belongs in the project tree, not the memory store. The memory store's entries should be things the project tree has no natural home for.

## Corollary: The Index Accretion Problem

The failure mode observed in materia was accretion: `MEMORY.md` grew past 200 lines / 34KB, and the harness warned it could only load part. This happens when the memory store is used as a general-purpose state layer instead of a targeted behavioral-notes layer. The index grows until it exceeds its own design budget, then silently truncates. Keeping the store sparse by default prevents the accretion in the first place.

## Relation to the Authoring-Profile Pattern

This is a companion to [[authored-substrate-inscribes-the-authoring-agent-profile]]. That article identified subprocess prompts, hook contracts, and context-load rituals as surfaces where the authoring model's profile inscribes itself. The auto-memory store is a sixth surface: an authoring model that treats it as a primary state layer bequeaths a bloated, drift-prone store to successors. Treating it as a targeted behavioral-notes layer from the start keeps the blast radius contained.

## Opus Baseline (2026-04-18)

The opus auto-memory store is empty at fork. Policy: keep it that way except for the three categories above. Project and task state stays in the project tree.

## The accretion recurred, and sparseness alone did not prevent it (2026-07-24)

The opus store reached **49 index entries / 12.6 KB across 52 topic files**, with growth accelerating (9 · 9 · 10 · 24 per month for Apr–Jul) — on a trajectory to hit the ~34 KB truncation threshold within the year. Three topic files had also drifted *unlinked* from the index, so they never loaded at all; one of them was the entry counselling against exactly the kind of obituary the index was still carrying for a tool retired five weeks earlier.

Two corrections to the original policy, both learned the hard way:

1. **A sparseness *policy* is not a sparseness *mechanism*.** Every individual entry passed the diagnostic above — none was project state, all were genuine behavioral corrections. The store still bloated, because per-entry admission says nothing about aggregate size. Sparseness must be enforced by something that fires without being remembered: `scripts/memory-index-drift-check.ts` exits 1 on an unlinked file, a dead link, a broken tree reference, or a budget breach.

2. **The budgeted resource is the INDEX, not the corpus.** Topic files load only when followed; the index loads every session. So the countermeasure to accretion is **merging thematic clusters** (49 → 18 entries here, via 10 merges), not deleting knowledge — each merged file keeps every operative reflex while costing one index line. A merge that drops a reflex has failed Σ→1's regeneration test. Content whose project has left the tree is *relocated* to `knowledge/`, never dropped.

A corollary on cap-setting: the first budget was a flat 10 KB and was breached on authoring day, because it charged fixed structural overhead (the maintenance-discipline section) against the entry budget and so forced prose-squeezing instead of merging. Budget the growing part separately. This is the same calibration error `context/praxis.md` §0 recorded and corrected for itself — evidence the error is structural to agent-authored caps, not incidental.

The general form: [[agent-authored-disciplines-should-be-structural-not-vigilance-dependent]]. What only vigilance keeps true is already drifting.
