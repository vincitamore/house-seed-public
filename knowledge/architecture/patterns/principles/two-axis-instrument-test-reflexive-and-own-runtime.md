---
type: knowledge
created: '2026-02-11'
updated: '2026-02-11'
tags:
  - architecture
  - instruments
  - athanor
  - decision
  - pattern
title: 'Two-axis instrument test: reflexive AND own-runtime'
---
# Two-axis instrument test: reflexive AND own-runtime

## The Two-Axis Instrument Test

A capability belongs in `instruments/` if and only if it satisfies BOTH axes:

1. **Reflexive** — operates on materia itself (not external targets)
2. **Requires own runtime** — needs its own process, persistent state, or novel I/O that Athanor cannot provide

### Decision Matrix

| | Reflexive | Non-reflexive |
|---|---|---|
| **Own runtime** | **Instrument** (e.g., Athanor, Vitrum) | **Project** (e.g., amore.build, iron-rod) |
| **No runtime** | **Athanor recipe** (e.g., distill, assay) | Script or utility |

### The Recipe-First Lifecycle

Ideas → inbox captures → recipes (when concrete use case exists) → instruments (only when recipe execution is demonstrably insufficient).

The recipe phase is the discovery mechanism. It reveals whether a capability actually needs persistent state, its own process, or novel I/O. Skipping this phase means guessing at runtime needs.

### Current Inventory (2026-02-11)

| Instrument | Reflexive? | Own runtime? | Status |
|---|---|---|---|
| Athanor | Yes (pipeline engine for forge) | Yes (bun process, MCP server) | Active |
| Vitrum | Yes (knowledge viewer for materia) | Yes (Tauri + Axum server) | Active |
| Alembic | Yes (distillation) | No (Athanor recipe) | Recipe, not instrument |
| Mercury | Yes (routing) | Yes (would need own process) | Premature — revisit at 3+ instruments |
| Crucible | Yes (stress testing) | No | Prompt pattern, not instrument |
| Retort | Yes (format transform) | No | Prompt pattern, not instrument |

### Source

Derived from `instruments-exploration` assay pipeline (2026-02-11), which examined the question across three lenses: execution-surface analysis, practical utility/frequency, and architectural coherence. All three converged independently on this test.




## Refinement: Runtime Gradient and Promotion Trigger (2026-02-11)

From `instruments-design-space` council (second exploration):

### Replace Binary Runtime Axis with Five-Tier Gradient

| Tier | Description | Example |
|---|---|---|
| Script | One-shot, no state | `publish.py` |
| Recipe | Athanor-managed, ephemeral | `distill`, `assay` |
| MCP-on-demand | Process starts per-request | Current Athanor MCP |
| Session-persistent | Lives for a Claude session | Future: semantic search with warm index |
| Daemon | Persistent across sessions | Future: Mercury (reminders, scheduling) |

### The Promotion Trigger: Degradation-on-Stop

A recipe becomes an instrument not when it "needs persistent state" (too vague) but when **the capability degrades unacceptably when its process stops between invocations.**

Concrete applications:
- Reminders: missed triggers between sessions = degradation → instrument candidate
- Semantic search: stale index between sessions = maybe acceptable → recipe for now
- Pipeline scheduling: orphaned pipelines = degradation → instrument candidate
- Inbox triage: batch processing is fine → stays recipe

### Governance Mirrors Runtime

| Tier | Governance Level |
|---|---|
| Ephemeral (handles, scratch) | Git history suffices |
| Session-persistent (MCP, recipe runs) | Manifest checksums, audit logs |
| Daemon-persistent (future Mercury) | Access controls, protected-file conventions |
| Ground truth (CLAUDE.md) | Operator confirmation gates |

### Athanor Fission Review

Recipe-first + Athanor-owns-recipes creates gravitational absorption. Periodic review needed: apply the two-axis test to Athanor's own sub-capabilities. Recipe authoring should be separated from recipe execution to prevent self-modification loops.

## Related

- [[container-before-corpus]] — instrument-testing principle
