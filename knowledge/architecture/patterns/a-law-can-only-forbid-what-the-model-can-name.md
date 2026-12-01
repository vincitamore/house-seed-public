---
type: knowledge
created: 2026-09-18
updated: 2026-09-18
tags: [bend, laws, proofs, kernels, singulis, agora, formal-verification]
---

# A law can only forbid what the model can name

A green proof gate certifies every law stated over a model. It says nothing about a rule the
model has no vocabulary for, and that silence is indistinguishable from coverage: the gate
is green either way, and the red-fixture discipline (C0 for laws) cannot help, because a
fixture mutates the model against a law that exists.

Measured 2026-09-18 on the singulis settlement ledger vendored into agora. `Assert{f}` named
no member and a `Retract{f, Step{members}}` carried a step with no relation to who asserted
`f`. So "a stranger cannot retract" could not be written as a law, three laws proved green,
and agora's `export-record` shipped (in its first version) a stranger's `re:` + verdict as a
one-member "coordination step" that the proven kernel admitted and the singulis `ledger.ts`
cross-check agreed with. A reader of `carry` caught it; no law could have.

The fix is not a stronger law over the same model but a wider model: `Assert{fact, member}`,
a `Standing` the ledger reads (`Unsettled | Settled{member}`), and then the law in the strong
form, as an equation on standing (a retraction whose step omits the asserter leaves `standing`
unchanged), so the stranger's act is inert to the kernel rather than merely flagged, and the
consumer's own-author rule becomes redundant with the proof instead of the only defence.

The review question this adds to the human rows of the /bend §5 checklist: for each rule the
consumer enforces in code (agora's own-author retraction, own-facts fold), ask whether the
model can state it. If not, the code rule is the only line, and the kernel's green is not
covering it. The readback of the laws (English from syntax) is where to look: a rule whose
nouns do not appear in any derived line is a rule the model cannot name.

Related: [[knowledge/architecture/patterns/a-proven-kernel-with-two-consumers-is-one-source-copied-and-a-gate-that-refuses-drift]]
· [[knowledge/epistemics/a-green-gate-proves-what-it-measures-not-what-it-claims]]
· [[skill://bend]].
