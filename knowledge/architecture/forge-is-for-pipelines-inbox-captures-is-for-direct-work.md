---
type: knowledge
created: 2026-05-04
updated: 2026-05-04
tags:
  - forge
  - inbox
  - conventions
  - architecture
  - mercury
  - vitrum
---

# `forge/` is for pipelines; `inbox/captures/` is for direct work

`forge/` is reserved for **pipeline artifacts** — handles, outputs, sessions, dreams. The atomic unit is a multi-stage pipeline (gatherer → analyst → synthesizer → distiller, or some subset). When direct work — a single-shot audit, a research note, a finding written by the main session without a multi-agent pipeline — gets dropped in `forge/handles/`, two things break:

1. **Convention violation**: `forge/` artifacts presuppose a pipeline session manifest at `forge/sessions/`, recipe metadata, role chains, and `review-status: pending|reviewed|stale` semantics. Single-shot work has none of these.
2. **Vitrum visibility**: the operator's KB browser (Vitrum) treats `forge/` and `inbox/` as different scopes. Forge artifacts shown to operator are filtered through pipeline-manifest expectations; an orphan handle without a session won't surface where the operator looks for actionable inbox items.

## The rule

| Source | Destination |
|---|---|
| Multi-agent pipeline (gatherer → ... → distiller) | `forge/handles/`, `forge/output/`, plus session manifest at `forge/sessions/` |
| Single explorer/scholar/architect agent dispatch with handle output | Borderline — `forge/handles/` is acceptable if handle frontmatter is filled correctly *and* the artifact is informational |
| **Direct work by the main session** (no agent dispatch) | **`inbox/captures/`** with `type: inbox`, `source: capture` |
| Decision pending operator | `inbox/decisions/` |
| Bug to investigate | `inbox/investigations/` |
| Feature idea | `inbox/ideas/` |

## Why this matters more than it looks

The org system relies on frontmatter as single source of truth (per `CLAUDE.md`). When an artifact's `type:` lies about what it is, every downstream consumer (Vitrum filters, Mercury governance reading `review-status`, lint checks, dataview queries in Obsidian) operates on a wrong assumption. The cost is silent — the operator just doesn't see the artifact where they expected to.

## Concrete example

2026-05-04: I wrote a per-server `deploy.sh` divergence audit as direct work (no agent pipeline) and put it at `forge/handles/per-server-deploy-sh-divergence-2026-05-04.md` with `type: forge`. Operator couldn't see it in Vitrum. Relocated to `inbox/captures/deploy-flow-per-server-divergence-2026-05-04.md` with `type: inbox, source: capture` — now visible.

The earlier `deploy-flow-audit-2026-05-04.md` handle from the same task was also direct work (single explorer agent dispatch), but the operator referenced it without complaint — borderline acceptable because at least an agent wrote the file. Direct work without any agent involvement clearly belongs in `inbox/captures/`.

## How to decide quickly

- "Did I (the main session) write the file with my own tools?" → `inbox/captures/`
- "Did one explorer/scholar/architect agent write it as a one-shot?" → borderline; default to `inbox/captures/` unless explicitly recipe-driven
- "Is there a pipeline manifest at `forge/sessions/<name>.manifest.md`?" → `forge/` is correct
- "Is there a `recipe:` and `role:` chain in frontmatter that references other handles?" → `forge/` is correct

## Related

- `CLAUDE.md` — frontmatter schemas section, especially the forge artifact schema with `pipeline`, `recipe`, `role`, `layer`, `review-status` fields
- `knowledge/architecture/patterns/sparse-memory-store-when-architecture-is-memory.md` — the broader principle about frontmatter-as-truth
