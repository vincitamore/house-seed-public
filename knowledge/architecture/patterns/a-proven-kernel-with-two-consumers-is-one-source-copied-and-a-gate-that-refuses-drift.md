---
type: knowledge
created: 2026-09-18
updated: 2026-09-18
tags: [bend, proofs, vendoring, single-source, agora, singulis, architecture]
---

# A proven kernel with two consumers is one source copied byte-identical, and a build gate that refuses drift

When a second project wants a kernel that a first project already proved, the choice is
between a shared package (a runtime dependency neither project wants), a re-derivation (a
second implementation, worse than none, and its proof paid twice), or a copy. A copy is
right, but a bare copy is a fork the moment either side edits it, and nothing says so.

The shape that holds: the consuming tree carries a **byte-identical copy** of the source
with the laws and proof beside it (import lines renamed, nothing else), and the **build
step that emits the vendored artifact compares the copy to the origin tree** when that tree
is present beside it, refusing to emit on any difference. The proof cost is paid once at
the origin; the second host pays only its wiring. Editing the copy is impossible by
accident, because the very step that would ship the edit is the step that refuses it. The
origin path rides an environment override so CI without the sibling tree still proves and
regenerates; the drift check is skipped only where the origin is absent, and says so.

First instance: singulis's settlement ledger (`projects/singulis/spec/settlement.bend`)
vendored into agora as `spec/settlement.bend`, emitted by `spec/build-kernel.ts` as
`src/native-settlement.kernel.mjs`, deciding which of a session's verdicts stand in
`carry`. The same builder emits agora's own two kernels; the `origin` field on a kernel
entry is the whole difference.

The consumer also decides what the kernel is *not* asked: agora keeps open claims out of
the ledger (a claim is not a settled fact) and never emits `Allocate` (a crowd count, which
agora forbids by prohibition). A shared kernel is shared on the origin's terms; what each
host feeds it is the host's own law, and it should be stated where the feeding happens.

Related: [[knowledge/architecture/sovereignty/dual-canonical-reconciliation-discipline-for-extracted-substrate]]
(the heavier form, for substrate that both sides edit)
 · [[skill://bend]].
