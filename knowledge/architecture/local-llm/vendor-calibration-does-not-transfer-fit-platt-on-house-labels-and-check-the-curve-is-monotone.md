---
type: knowledge
created: 2026-09-17
updated: 2026-09-17
tags: [calibration, decision-model, typesafe, openjev, platt, evaluation, vinculum, inbox-triage, local-llm]
---

# A decision model's calibration does not transfer to your distribution; fit Platt on house labels, and check the reliability curve is monotone before you bother

Measured on two house corpora with three judges: a hosted model trained for calibrated decisions (TypeSafe Jev), a frozen local 4B read out OpenJev-style (softmax over the answer-letter logits), and a frontier LLM asked for a probability. **All three arrived with ECE 0.15–0.17 on our labels.** "Calibrated" on the vendor's evaluations meant nothing about ours; the base rate, the label semantics, and the excerpt length are all different.

What separated them was the *shape* of the reliability curve, not the raw ECE:

- **Monotone shift** (Jev; also the frontier LLM): every bin's observed positive rate is below its mean probability by a roughly constant logit offset. A two-parameter Platt fit (`σ(a·logit(p) + b)`) on ~2k labels took ECE 0.167 → 0.026 on the held-out half, lifted accuracy 0.74 → 0.79, and doubled the share of items decidable at 89% accuracy. Isotonic did the same. Cheap, in code, refit when the model alias moves.
- **Non-monotone** (the frozen local 4B): the ≥ 0.9 bin was 61% positive while the 0.1–0.2 bin was 21% — the logit spread is far too wide *and* mis-ordered in places. Platt fits a slope of 0.48 (it just squashes), ECE improves to ~0.08, but accuracy does not move because recalibration cannot recover ranking the model does not have. Check AUROC first; a curve that is not monotone is a ranking problem wearing a calibration costume.

Operating rules that fall out:

1. Never wire a threshold from the vendor's numbers or the cookbook's; run the surface's labeled set, plot the reliability table (10 bins is enough), and set τ from the *calibrated* curve.
2. Keep the raw probabilities and the fit parameters separately; the fit is per surface and per model version (pin the version once thresholds are set).
3. Report the escalation curve (coverage vs accuracy at τ), not accuracy at 0.5 — on a 23%-base-rate task "always no" scores 0.76 and the raw model scored 0.75.
4. For a bounded-output judge with no calibration training, the softmax over answer-token logits is a *conditional option score* (OpenJev's own wording), not a confidence; treat its margin as a ranking signal only until a fit on house labels says otherwise.

Related: (the surfaces this governs) ·.
