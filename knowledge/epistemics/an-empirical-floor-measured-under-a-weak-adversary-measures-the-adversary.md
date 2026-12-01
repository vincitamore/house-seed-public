---
type: knowledge
created: 2026-08-13
updated: 2026-08-13
tags: [epistemics, adversarial, measurement, verification, weil, optimization, instrument-bias]
---

# An empirical floor measured under a weak adversary measures the adversary

An "empirical floor" — the worst value any adversary/optimizer achieved
against your system — is a claim about the **search that produced it**, not
about the game. Until the search is chartered to *break* the floor, at the
scale where the design must hold, the floor is an upper bound on the
searcher's strength wearing the costume of a lower bound on the truth. This
is the adversarial dual of
[[knowledge/epistemics/a-capability-measured-through-a-harness-measures-the-harness-too]]:
there, a green harness flatters the capability; here, a shallow adversary
flatters the robustness.

## The exhibit (weil-positivity cb9 design pass, 2026-08-13)

Three research flights (cb6–cb8) carried the claim "min-over-c ≤ −0.09|K0|
for every adversary tried — the truth is polynomial," and Flight 9 was about
to be dispatched to *prove* a constant-strength bound calibrated against it.
A design-pass concern chartered explicitly to refute the floor collapsed it
in one pass: honest V(10) = −0.0030 at the licensed probe-scale N — 30×
shallower than the cited floor, 11× past the demand threshold. Two
compounding causes, both invisible from inside the original measurements:

1. **Catalog-limited search.** The lab's `adversarial_search` (random
   restarts + coordinate descent, no gradient, no phase-coherent seeding)
   had never constructed the moment-matched comb family that wins the game.
   Its best N=10 adversary was *weaker than the trivial hand-built pair* in
   its own seed list — the "floor for every adversary tried" rested on one
   hand-built config.
2. **Instrument bias.** The kernel table's nearest-node snap (±0.001 in c =
   ±0.11 rad of carrier phase) was simultaneously **exploitable** (a
   table-driven optimizer gains fake shallowness: −0.037 table vs −0.177
   true) and **masking** (−0.052 table vs −0.00061 true). The floor's
   instrument was part of the floor.

Cost of the near-miss: an entire flight would have burned against a
provably-sharp wall — the proof chain it aimed to replace turned out to be
near-optimal *for the target as posed*; the target itself was false.

## The discipline

- **Before designing against an empirical floor, charter its refutation.**
  A concern whose success condition is the floor's failure, run at the scale
  the design must hold (the exhibit's original floor held at N ≤ 10; the
  design needed N ≈ 95–1500), with optimizers structurally unlike the ones
  that set the floor.
- **The floor's instrument is part of the claim.** Re-derive the floor on an
  independent evaluation path before citing it (snap/quantization/grid
  artifacts bias in *both* directions — they can hide adversaries and
  fabricate them).
- **"Every adversary tried" must enumerate the families tried.** A floor
  statement that cannot list its attack catalog is the absence-claim failure
  mode of 
  — the null hypothesis space was searched in the defender's vocabulary.
- **When the floor falls, the residual structure is the prize.** The
  refutation exhibited *which* structure the adversary exploits
  (translation-periodic nulls), which is exactly what the successor design
  consumes (a scale-covariant detector family the adversary cannot cover).
  A chartered refutation is not a demolition — it is the sharpest available
  probe of where the true floor lives.

## Boundary

This does not say empirical floors are worthless — it says they are
*evidence about the search*, upgradeable to evidence about the game only by
a chartered adversarial pass. A floor that **survives** such a pass (as the
same exhibit's dilation-family floor did: the null optimizer, given the
family objective, plateaued exactly where the Landau density bound predicts)
is the strongest empirical object short of a theorem — because its
measurement instrument and attack catalog are on the record.
