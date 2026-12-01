---
type: knowledge
created: 2026-09-01
updated: 2026-09-01
tags: [epistemics, multi-agent, swarm, condorcet, independence, aggregation]
---

# Aggregation warrant scales with independence, not count

**The claim.** The warrant a set of agreeing agents lends a conclusion is entirely a function of their error-independence, and same-family agent count never demonstrates independence. A twelve-agent same-model swarm votes with the epistemic weight of roughly one and a half independent jurors.

**Three vocabularies, one theorem** (converged from disjoint read-sets in pipeline `individualist-swarm-design`, 2026-09-01):

- **Theological**: Kierkegaard, *The Crowd is Untruth* — *Exemplarer, ikke Individer* (specimens, not individuals): when the species is prior to the instance, there are only specimens. For N agents from one checkpoint this is a true description at the weight level.
- **Formal**: the Condorcet jury theorem's conclusion is conditional on independent errors; under positive correlation it weakens and can invert (Ladha, *AJPS* 1992; Berg 1993). The literature that would license voting withdraws its own license for correlated voters.
- **House**: — "same-family agreement mostly estimates the family's shared bias; cross-family agreement is evidence."

**The measured numbers** (tier-marked; re-measure locally before load-bearing use):

- Inter-agent error correlation: ρ ≈ 0.68 same-family, ρ ≈ 0.74–0.82 across frontier vendors, vs 0.1–0.3 for human forecaster crowds [preprint arXiv:2605.00844; base result peer-reviewed, Kim et al. ICML 2025]. Preference optimization *raises* correlation — alignment is a decorrelation tax [preprint arXiv:2606.26583].
- Effective jury size: `n_eff = n / (1 + (n−1)·ρ̄) → 1/ρ̄`. At ρ̄ = 0.68, n_eff caps at ≈ 1.47 regardless of N. Corroborated independently: homogeneous agent scaling plateaus at N ≈ 4; two diverse agents match sixteen homogeneous [preprint arXiv:2602.03794].
- Pairwise independence audits certify the wrong swarm: pairwise coupling anti-correlates with group pull (ρ = −0.48 across 15 models); the stubbornest pairwise models amplify ~3× at fan-in five [preprint arXiv:2606.22203]. Measure at actual fan-in.

**House practice implications, effective now:**

1. A load-bearing convergence claim states the **family composition** of the agreeing set. Same-family unanimity is one measurement wearing N coats.
2. Mirror pairs and verifiers of absence claims run **cross-family by default** (a check routed through your own model validates the model, not the target).
3. Multi-agent verdicts report **n_eff beside N**. "12 agents agree" is a lie of presentation; "12 agents, n_eff ≈ 1.5" is a measurement.
4. Distinct lenses/personas buy *distinguishability*, not *independence* — house-measured: lattice-loaded identical agents at 0.559 pairwise Jaccard, distinct sortes draws at 0.396 (still far above independent). Only model-family diversity touches the shared prior.

**Rider — sign the overlap metric before reading it** (measured 2026-09-01, Exhibit 2): unsigned finding-overlap conflates two opposite things. Cross-family reviewers on one codebase overlapped *more* (J=0.320) than same-family reviewers on identical prompts (J=0.196), because independent methods converged on the substrate's real top defects — confirmation ruled 62/64 findings valid with **zero multi-reviewer invalid clusters**. An unsigned metric penalizes independent methods for agreeing on truth. Split it: Jaccard-on-valid measures capability convergence (desirable), Jaccard-on-invalid measures correlated error (the thing decorrelation buys against). Same batch: distinct-lens overlap fell to 0.050 with +39% union coverage — attention variance is the *coverage* lever, family variance is the *error-independence* lever, and they are not substitutes.

Provenance: `forge/output/individualist-swarm-design/` — layer0-hivemind-failure-modes (M1/M2, §6.5), layer0-kierkegaard-axioms (Axioms 8, 12), layer1-synthesis (K1, E4).
