---
type: knowledge
created: 2026-07-03
updated: 2026-07-03
tags: [architecture, evaluation, curation, agent-panels, precision, ux, vinculum]
---
# Refute-first agent panels replace operator review queues for derived-content curation

When a system derives content at scale (typed edges, classifications, extractions) and needs a precision exhibit, the reflex design — an enumerated operator review queue — is the ↻ vice in product form: vigilance-dependent maintenance the operator will rationally never perform. The working replacement, proven across two full evaluation runs on the vinculum edge layer (2026-07-03):

1. **Independent refute-first panel**: N agents (different instances, adversarial prompt: *"your job is to try to refute each item; recommend accept only when it survives you"*) review the sample cold, reading primary sources in full. The refute-first framing matters twice over — it counteracts agreement bias, and its refutation *reasons* are the raw material for the next protocol revision.
2. **Orchestrator arbitration of the contested residue only**: the panel's rejects/retiers (a fifth to a sixth of items in practice) get a judgment read; unanimous accepts are adopted. Verification cost concentrates exactly where disagreement lives.
3. **Honest provenance markers**: panel verdicts land in the ledger under their own protocol keyspace (`v*-eval-agent-*`), never impersonating operator judgment. The measurement's nature is legible forever.
4. **Operator by exception**: a ~10-line digest per run, plus the ability to contest any item met in situ. The gate decision (governance promotion) stays a deliberate operator act — the *evidence* is machine-produced.

## Why the model-grades-model objection is manageable

The panel is not the same reasoning event as the judge: different instances, adversarial framing, full-source reads, and — decisively — its refutations are *checkable claims* (a direction contradicted by the target doc's own Related line; a resolver that never shipped; a quote that states the opposite of the claimed relation). The arbitration step verifies exactly these checkable claims. What the panel measured, the next run falsified or confirmed: run 1 read 0.893 and localized the weak class; the derived protocol rules + a targeted re-judge campaign moved run 2 to 0.940 on a fresh sample. A measurement that predicts the effect of its own remediation is earning its warrant.

## The measured exhibit

- Run 1 (`v1-eval-agent-r1`): 150 stratified items, 5 skeptics, 26 contested → overall 0.893; weak class precisely named (inferred lifecycle-lift + refines; every reject a direction inversion, non-resolver, or list-pointer-as-asserted).
- Refutation classes → protocol v2 rules → 58-edge targeted re-judge (24 re-affirmed / 15 corrected / 19 removed).
- Run 2 (`v2-eval-agent-r2`): fresh seed, 31 contested → **overall 0.940 (CI 0.890–0.968), clean at the 0.90 target**; the run-1 weak class no longer drove rejections.
- Operator cost across both runs: two conversational messages.

## Related

- — the vigilance-dependent-review failure mode this pattern replaces, exhibited concretely: a frontmatter discriminator nobody re-checks because the review surface trusts it
- — the operator-ratified genesis decision
- [[agent-authored-disciplines-should-be-structural-not-vigilance-dependent]] — the parent principle this instantiates
- [[precision-first-typed-edges-over-a-similarity-mesh]] — the curation doctrine the panels enforce
- [[sonnet-5-adequate-for-exhibit-gated-protocol-judging]] — the judge-side economics; this article is the verify-side complement
