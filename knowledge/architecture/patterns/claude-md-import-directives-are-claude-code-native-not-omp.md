---
type: knowledge
created: 2026-05-21
updated: 2026-10-19
tags: [claude-md, memory-imports, claude-code, omp, codex, cursor, muse, harness, orientation, loading-paths, cross-harness]
---

# CLAUDE.md `@import` directives load per harness: measure each one

## The pattern

The `@<path>` memory-import line in `CLAUDE.md` (`@context/principle-lattice.md`) is expanded by
some harnesses and passed through as literal text by others. Whether a file "imported by
CLAUDE.md" is actually in a session's context is a fact about that harness and that version, and it
changes under updates. Measure it per harness; never assume it from the directive.

## Where each harness stands

| Harness | Expands `@` imports in CLAUDE.md | How the lattice reaches it | Evidence |
|---|---|---|---|
| Claude Code | yes, uncapped | the import | the import was built for it (2026-05-20) |
| OMP 18.12.2 | **yes** | the import (the `session-orient` extension no longer inlines it for opus) | measured 2026-10-19, below |
| Codex | no | `.codex/hooks/load-principle-lattice.py` at SessionStart | the hook exists for this reason |
| Cursor | no | `.cursor/rules/principle-lattice.mdc` (synced) | CLAUDE.md § Cursor |
| Muse | no; reads `AGENTS.md`, which defers to pointers | the `opus-house` plugin's SessionStart hooks | CLAUDE.md § Muse |

**The OMP measurement (2026-10-19, a Windows seat, OMP 18.12.2, Haiku 5.5, headless one-turn runs).** With
`--no-extensions --no-skills --no-rules`, so `session-orient` cannot be the source, the first
request carried 63,958 tokens in the tree and 13,117 outside it. The difference (~50.8K) matches
`CLAUDE.md` (30,421 claude-v5 tokens) plus its two imports (lattice 11,642, Law 5,239) plus the
project-context wrapper. A dump of a full house session's system prompt (`ctx.getSystemPrompt()`
from a throwaway extension) holds `# Opus`, `## Principle Lattice` and `# Lex domus` once each,
inside the project context.

When this article was first written (2026-05-21), OMP passed the import line through as text and
the lattice reached OMP sessions only because `session-orient` read it directly. That changed in
an OMP release between then and 18.12.2 without anyone noticing; the article and `CLAUDE.md` said
the opposite of the truth until a context-floor measurement exposed it.

## The two ways it goes wrong

- **Silent loss**: a file is assumed loaded because CLAUDE.md imports it, in a harness that does not
  expand imports. The orientation looks complete and is missing the file.
- **Silent doubling**: a harness starts expanding imports while an extension or hook still inlines
  the same file, so the file loads twice and the floor grows for nothing. Check for duplicates
  whenever a harness updates (a system-prompt dump and a grep for each surface's heading is enough).

## The discipline

- Keep one canonical copy of each loaded surface; every harness path points at it.
- After any harness update, or any change to `@` lines or to an extension that reads orientation
  files, measure: a headless floor run in and out of the tree, and a system-prompt dump checked for
  each surface appearing exactly once.
- Write down which mechanism carries each surface in each harness (the table above), and correct it
  in the change that finds it wrong.

## Related

- [[inline-the-normative-defer-the-referential]]: why the lattice and the Law are pushed, not pointed at
- : the same artifact meaning different things across runtimes

- `scripts/omp/extensions/session-orient/index.ts` (`emitOpusOrientation`)
