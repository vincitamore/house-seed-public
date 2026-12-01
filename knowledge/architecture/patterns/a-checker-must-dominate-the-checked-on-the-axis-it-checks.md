---
type: knowledge
created: 2026-07-19
updated: 2026-07-19
tags: [verification, numerics, oracle, differential-testing, patterns, precision, architecture]
---

# A checker must dominate the checked on the axis it checks

Any step that *refines*, *validates*, or *corrects* another component silently assumes
it is **better than that component on the specific dimension being corrected**. When
it isn't, the step does not merely fail to help — it actively injects its own error
into a result that was previously cleaner.

The failure is nasty because the step looks like unambiguous improvement. Nobody
reviews "and then we refine it" or "and then we verify against the reference"
suspiciously; both read as strictly-additional rigour.

## The rule

> Before adding a refinement, correction, or oracle check, state the axis it operates
> on and confirm the checker beats the checked **on that axis**. If it doesn't, the
> step must be removed, or scoped to the region where it does dominate.

Note the axis qualifier. A checker can be far better overall and still worse on the
one dimension in play — which is the case that actually catches people.

## Exhibit A — numerics (the sharp, measurable case)

`probatio_stats` implements the standard normal quantile via Acklam's rational
approximation (relative error ~1.15e-9), then "improved" it with a Newton/Halley
refinement — the textbook move.

But the refinement evaluates `norm_cdf`, which uses an Abramowitz–Stegun erf accurate
only to ~1.5e-7. The refiner was **two orders of magnitude worse than the function it
was refining**. Measured effect: error degraded from ~1e-9 to ~1.2e-6, a 1000×
regression, introduced by the step whose entire purpose was to reduce error.

Caught only because a test asserted a tolerance the *pre-refinement* code would have
met. Had the test been written to the post-refinement behaviour — the natural thing
to do when you trust your own pipeline — the regression would have been locked in as
the expected value and become permanent.

The fix was deletion, with the reason recorded at the call site so a future reader
doesn't helpfully re-add it.

## Exhibit B — architecture (the same rule, one layer up)

In the same session, designing `probatio` (a Magic simulation instrument), the
question arose of how to use `Forge` — a mature open-source rules engine with 99%+
card coverage — to validate our own much narrower rules kernel.

The rule decides the scope cleanly. Forge dominates us on **rules correctness**, so
differential testing against it is sound *there*. Forge does **not** dominate us on
Arena BO1 stochastics — it models paper London mulligans, whereas the Arena BO1
opening hand is a smoother that draws multiple hands and keeps the one nearest the
deck's land ratio. Validating our shuffler against Forge's would have "corrected" a
correct implementation into a wrong one.

Same principle, no floating point in sight: **a more authoritative tool is not
authoritative on every axis**, and using it as a blanket oracle imports its
assumptions along with its correctness.

## Where this shows up

- **Numerical refinement** — Newton/Halley steps, iterative solvers, series
  acceleration whose evaluator is cruder than the closed form.
- **Differential testing** — asserting against a reference implementation on
  behaviours where the reference is the weaker one (newer spec, different dialect,
  different target format).
- **LLM-as-judge** — a judge model scoring outputs from a stronger model. The judge's
  ceiling becomes the measured ceiling; the stronger model is graded down to it.
- **Linting and auto-fix** — a fixer that rewrites correct-but-unusual code into its
  own more common idiom.
- **Data "cleaning"** — normalising against a canonical source that is staler or
  lower-resolution than the data being cleaned.

## The tell

A pipeline stage described in purely additive language — *"then we refine it,"* *"then
we validate against X,"* *"then we normalise"* — with no statement of what makes that
stage more trustworthy than its input. The absence of the comparison is the smell; the
step's correctness was assumed from its *role* rather than its *properties*.

Corollary for tests: write tolerance assertions against the **theoretical accuracy of
the method**, not against observed output. A test written to what the code currently
does cannot detect that the code got worse — it will faithfully lock the regression in.
This is the same trap as a golden test that was never validated by property tests
first.
