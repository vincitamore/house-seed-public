---
type: knowledge
created: 2026-01-25
updated: 2026-01-25
tags: [claude-code, memory, design]
title: Local Memory System Design
date created: Monday, January 26th 2026, 6:56:04 am
date modified: Monday, January 26th 2026, 11:08:25 am
---

# Local Memory System Design

> Per-project memory that travels with the codebase. Embodies ⊕ (self-sovereignty).

## Implementation Status

**Phase 1 (Active)**: Continuity-only — just `lastSession` to test the concept
**Phase 2 (Proposed)**: Full schema if Phase 1 proves valuable
**Graduation**: Promotion to `.claude/learnings.md` based on retrieval/hub signals, not pinning

## Memory vs Knowledge Distinction

| Local Memory (`.claude-memory.json`) | Knowledge (`knowledge/*.md`) |
|-------------------------------------|------------------------------|
| Project-specific context | Cross-project insights |
| "This project uses tabs" | "Sovereignty patterns" |
| Automatic/low-ceremony | Intentional/curated |
| Always loaded for THIS project | Searched when keywords match |
| Travels with repo | Lives in materia |

Memory is for **contextual facts**. Knowledge is for **generalizable insights**.

## Phase 1 Schema (Active)

Minimal schema to test continuity value before expanding:

```json
{
  "version": "1.0.0",
  "continuity": {
    "lastSession": {
      "date": "2026-01-25",
      "summary": "Fixed N+1 queries, added caching",
      "inProgress": ["Performance benchmarks"],
      "blockers": [],
      "openQuestions": ["Cache invalidation strategy?"]
    }
  }
}
```

## Phase 2 Schema (Proposed)

Full schema if Phase 1 proves valuable:

```json
{
  "version": "1.0.0",
  "meta": {
    "lastUpdated": "2026-01-25",
    "sessionCount": 10
  },
  "project": {
    "decisions": [
      { "content": "GraphQL over REST", "date": "2026-01-20", "confidence": "high" }
    ],
    "architecture": [
      { "content": "Monorepo with turborepo", "date": "2026-01-20" }
    ],
    "knownIssues": [
      { "content": "Auth tests flake on CI", "date": "2026-01-25" }
    ],
    "patterns": [
      { "content": "Context → Service → Repository", "date": "2026-01-22" }
    ]
  },
  "collaboration": {
    "preferences": [
      { "content": "Named exports preferred", "date": "2026-01-21" }
    ],
    "corrections": [
      { "content": "Don't assume types should be exported", "date": "2026-01-23" }
    ]
  },
  "continuity": {
    "lastSession": {
      "date": "2026-01-25",
      "summary": "Fixed N+1 queries, added caching",
      "inProgress": ["Performance benchmarks"],
      "blockers": [],
      "openQuestions": ["Cache invalidation strategy?"]
    }
  }
}
```

## Category Semantics

| Category | What Goes Here | Retrieval Use |
|----------|----------------|---------------|
| `project.decisions` | Explicit choices made | Avoid re-asking |
| `project.architecture` | Structural facts | Context for suggestions |
| `project.knownIssues` | Unfixed problems | Avoid re-discovering |
| `project.patterns` | This project's conventions | Consistency |
| `collaboration.preferences` | User style for THIS project | Match expectations |
| `collaboration.corrections` | Mistakes I made | Avoid repeating |
| `continuity.lastSession` | What we were doing | Resume seamlessly |

## Size Limits (Σ→1 Compression)

- `decisions`: max 15 items
- `architecture`: max 10 items
- `knownIssues`: max 10 items
- `patterns`: max 10 items
- `preferences`: max 10 items
- `corrections`: max 5 items

When limits exceeded, oldest/superseded items are pruned.

## Hook Integration

**SessionStart**: Load `.claude-memory.json` if present, inject relevant sections
**Stop**: Prompt for memory updates alongside maintenance check

## Staleness Mitigation

- Timestamps on all entries
- Confidence field for uncertain memories
- Periodic compression (every 10 sessions)
- Contradiction detection prompts review

## Two-Tier Refinement (Proposed)

**Problem**: Some memories are foundational and should never be pruned, even if old.

**Solution**: Two-tier system mirroring `inbox/ → knowledge/`:

| Tier | File | Nature | Compression |
|------|------|--------|-------------|
| Memory | `.claude-memory.json` | Ephemeral, auto-managed | Compresses freely |
| Learnings | `.claude/learnings.md` | Permanent, distilled | Never auto-pruned |

**Graduation trigger**: When pruning would remove something stable and frequently-referenced, prompt: "This has been stable for N months across M sessions - promote to learnings?"

**Options under consideration**:
1. Promotion to learnings only
2. `"pinned": true` flag to prevent pruning
3. Both (pin temporarily, graduate eventually)

## Principle Alignment

- **⊕ (Self-Sovereignty)**: Memory travels with project, no external service
- **Σ→1 (Irreducible Form)**: Accumulated state compresses, not append-only logs
- **∮ (Visibility)**: JSON is human-readable, manually editable

## Subagent Feedback (2026-01-25)

Three perspectives shaped the phased approach:

- **Architect**: Promotion-only, not pinning. Two mechanisms for one problem = accidental complexity.
- **Scholar**: Track retrieval/hub signals from day one for graduation. Topology matters more than age.
- **Reviewer**: Start minimal (just `lastSession`). Avoid authority conflict with CLAUDE.md. Prove value before expanding.

---
*Designed: 2026-01-25*
*Decision: Phase 1 (continuity-only) active. Full schema pending validation.*

## Related

- [[claude-code-hooks]]

- [[operational-safety-rules]]
