---
type: knowledge
created: 2026-09-17
updated: 2026-09-17
tags: [verification, conventions, gates, review, epistemics, bend, singulis, amoreos, patterns]
---

# A convention the toolchain does not know is a review obligation, not a guarantee

When a discipline is named by a filename, a comment, or a sentence in the docs rather than by a
check, the question is not "is the discipline good" but "who runs it, and what happens when
nobody does." The honest answer is a checklist with a named owner, never a claim of enforcement.

This is distinct from [[knowledge/epistemics/a-green-gate-proves-what-it-measures-not-what-it-claims]]:
that pattern is about *scope* (the gate measured less than you read into it). This one is about
*mechanism*: there is no gate at all where the surface says there is one, and the surface's
confidence is what stops anyone looking.

## The Bend instance

Bend 2's README says of `LAWS.bend`: "it is mathematically impossible to break laws in
`LAWS.bend`. The compiler *enforces* it." A grep of the parser, checker, compiler and CLI for
`LAWS` or `PROOF` returns zero hits outside the captions of a marketing animation; the guide says
"by convention." What the checker enforces is real and narrower: within one file's import
closure, every law has a proof and no hole remains. A `PROOF.bend` that never imports
`LAWS.bend` prints `All terms check.` beside a false law. Nothing relates a law's subject to the
program's call graph, a vacuous hypothesis passes with no warning, and `@unsafe` voids the book
at exit 0. Measured 2026-09-17 (`forge/output/bend-employment-scoping/layer0-trust-boundary-review.md`).

The marketing is aimed exactly at the case where the human has stopped reading code, which is
the case where nobody is left to notice the import that went missing.

## The house's own instances

- **singulis C0 admission rule**: enforced by shipping a known-red fixture per check, which is a
  witness, not a proof, and the spec says so. Honest. The rule was later tightened from "the red fires at the law" to a runnable witness:.
- **AmoreOS `laws/guarantees.toml`**: every guarantee names an observable signal; `signal =
  "none"` is permitted only with a `reason`. The positive exemplar: the fact class is owned by a
  registry that forces the "who checks this" question at write time.
- **`scripts/cron/run.ts` write allow-list**: mechanized as a per-job tree diff in code. The
  resolution the pattern points at.
- **Bend's LAWS/PROOF**: the negative exemplar, marketed as a mechanism.

## The resolution

For every convention a system leans on, write down one of three things: the check that
enforces it (and where it runs); the checklist row and the role that runs it; or the admission
that it is unenforced and the consequence when it lapses. A convention with none of the three is
a guarantee only in the document that describes it. The `/bend` skill carries the Bend case as
seven mechanical rows a reviewer runs and seven human ones no tool can.

*Companions:* [[knowledge/epistemics/a-green-gate-proves-what-it-measures-not-what-it-claims]] ·
[[knowledge/architecture/patterns/agent-authored-disciplines-should-be-structural-not-vigilance-dependent]] ·
[[skill://bend]] ·.
