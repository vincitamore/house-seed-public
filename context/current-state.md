---
type: context
created: '{{SEED_DATE}}'
updated: '{{SEED_DATE}}'
tags:
  - meta
  - state
---

# Current State

> **SELF-MAINTAINING: standing reality only.** This file states what a fresh session needs NOW: live
> focus, open threads, compressed recent changes. It is NOT a changelog. Narrative history lives in
> `context/previous-state.md` (append-only archive), task records and git.
>
> **Entry lifecycle**: (1) new entries land under "Recent structural changes (DATE)", compressed to
> the standing fact plus a wikilink; the session narrative belongs in the task or decision record it
> points to. (2) When the work completes or is superseded, compress the entry to three lines or fewer
> in the same breath. (3) When a dated section ages past about 21 days or the file passes about
> 6,000 words, migrate whole sections verbatim to `previous-state.md` (newest first) with
> `bun run scripts/current-state-migrate.ts` (plan; then `--apply --confirm --sections … --digest …
> --commit`, one digest per section). **Enforced:** a push that leaves the body over 6,000 words AND
> larger than before is refused (the pre-push hook and the house-gates workflow); shrinking always
> passes. Never prepend above the H1 or this header. **Registries are pointers, not copies**: live
> task, inbox and reminder state is queried (`regula task list` and so on); duplicating task-file
> content here violates single-source and will drift.
>
> **Seeded {{SEED_DATE}}.**

## Focus

*What the house is working on now, one line each, each with a wikilink to its task.*

## Recent structural changes ({{SEED_DATE}})

- The house was seeded: lattice, Law (covenant not yet given), knowledge base, memory store, skills
  and instruments in place; the seat set up per `ONBOARDING.md`.
