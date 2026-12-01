---
type: knowledge
created: 2026-07-02
updated: 2026-07-02
tags: [sonnet, opus, model-tiers, delegation, vinculum, judging, protocol, oeconomia, calibration]
---
# Sonnet 5 is adequate for exhibit-gated protocol judging (measured, 2026-07-02)

Head-to-head eval on the vinculum semantic-edge judging task: 8 pilot units (283 pairs) re-judged by Sonnet-5 agents against the identical protocol (, v1), briefs, and mechanical ingest gate that the Opus-4.8 pilot ran — scored pair-level against the Opus baseline (`instruments/vinculum/runs/judge-sonnet-eval/compare.py`, outputs beside it).

## Measured

| Metric | Result |
|---|---|
| Recall of Opus's kept set | **42/43 (98%)** |
| Mechanical gate failures | **1/73 (1.4%)** — a malformed self-pair, caught by the gate (Opus pilot bar: 0) |
| Type agreement on shared keeps | 35/42 (83%) |
| Direction agreement | 32/42 (76%) |
| Tier agreement | 18/42 (43%) — Sonnet reaches for `asserted` more |
| Survivor rate | 25.4% vs Opus 15.2% (protocol bound: "well under a third") |

**The 30 Sonnet-only keeps were majority recall wins, not looseness** (calibration spot-read): several quoted explicit relational language Opus abstained on — "*Extends the existing cross-domain taxonomy *" (jc 0.92), Related-annotation exhibits ("*the problem that **motivated** per-instance isolation*"). Roughly a third were borderline inferred keeps (jc 0.55–0.65, thin quotes) — the precision-sample harness exists to calibrate exactly that band.

## The transferable principle

**A mechanical exhibit gate converts judge-model risk from precision-loss to recall-shift, which makes the cheaper tier viable.** The gate (verbatim-quote-must-be-found, loc-must-be-endpoint, payload-required-by-type) refuses fabrication regardless of judge; what varies by model is *where the abstention line sits*. Sonnet's line sits slightly looser than Opus's — more borderline-inferred keeps, more generous tier calls — but nothing fabricated survives. Under this structure the cheaper judge costs a calibration pass, not store corruption.

Corollary for the delegation economy ([[skill://oeconomia]] §3 review/judging: "delegate-when a protocol externalizes the criteria"): when the criteria file + mechanical gate exist, the judge slot is **Selected**-intensity and the model tier can drop. The residual Opus-grade work is the calibration read over the divergence set — one pass, kept home.

Caveats: tier calls need a calibration pass downstream (43% agreement); single-domain eval (KB-heavy clusters); n=8 units. The full-corpus run (139 units, launched same day on Sonnet) is the scale exhibit.

**At-scale confirmation (2026-07-02, full-corpus run)**: 139 units / 4,489 ledger pairs judged entirely by Sonnet waves — 13 gate rejections total, every one an elided/paraphrased quote refused mechanically, zero fabrications landed; abstain-by-default held (~73%). The adequacy verdict survived a 12× scale-up from the eval sample.
