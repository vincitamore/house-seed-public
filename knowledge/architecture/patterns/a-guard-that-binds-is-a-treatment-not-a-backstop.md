---
type: knowledge
created: 2026-07-31
updated: 2026-07-31
tags: [patterns, measurement, instrumentation, guard, timeout, retry, censoring, eval, data-quality, agent-loops]
---

# A guard that binds is a treatment, not a backstop

Limits get set to stop runaway cost: a turn cap on an agent loop, a timeout, a retry
ceiling, a token budget, a max depth, a page size. The intent is a backstop — something
far outside normal operation that only fires when things go wrong.

**Check whether it is actually outside normal operation, because the data will tell you
and the code will not.**

## The diagnostic: look at the boundary bin

Bin the observed values and look at the last bin before the limit.

- **Decays through the limit** — counts falling toward zero as they approach it. The guard
  is outside the natural range. It is a backstop.
- **Piles up at the limit** — a bump in the final bin, plus a set of runs that hit the
  limit exactly. The guard is *inside* the natural range. It is shaping your data.

Observed, on an agent-loop turn cap set to 4:

| turns | runs |
|---|---|
| 1 | 496 |
| 2 | 20 |
| 3 | 15 |
| 4 | **8** ← the boundary bin |
| — | **8 truncated to nothing** |

Counts fell 496 → 20 → 15 and then **stopped falling**. A distribution that stacks on the
boundary instead of passing through it is right-censored: the runs that wanted 5, 9 or 12
turns were all mapped onto "4, then dead". The cap was never a ceiling above the work; it
was a knob set to a low value.

## Two things make this worse than ordinary data loss

**1. The loss is not random.** A guard fires on the runs that do the most of whatever the
guard counts — the longest, the deepest, the most retried. Those are rarely a random
sample of anything. In the case above, an agent used extra turns to *verify* claims
before answering, so the truncated runs were disproportionately the ones exhibiting the
exact behaviour under study. Dropping them is not thinning the sample; it is selecting
against the phenomenon.

Ask: **what do the runs the guard ate have in common?** If the answer is anything but
"nothing", the remaining data is biased and the direction is usually knowable.

**2. The failure mode is often total.** A cap that truncates mid-loop typically yields *no
output at all* — not a partial answer, not a degraded answer, nothing. That is strictly
worse than the expensive outcome it was protecting against. **A guard should degrade, not
annihilate.** When the only options are "annihilate" and "no guard", prefer a guard on the
resource you actually care about: cost, wall-clock, memory — something that can abort the
*campaign* while letting each unit finish.

## Classify the failure, never lump it

`our guard fired`, `the far end refused`, and `the transport broke` are three different
events that arrive through the same channel — a nonzero exit, an exception, an empty
result. Collapsing them into one "error" count destroys the distinction exactly where it
matters:

- *our guard fired* → an artifact of our configuration; fix the config and re-run
- *the far end refused* → real external behaviour; often a finding in itself, and must
  never be scored as the subject's own choice
- *the transport broke* → a retryable defect of ours

Record which one happened, per event. **Silent truncation reads as full coverage** — the
run reports N results and says nothing about the M it swallowed, and every downstream
denominator is quietly wrong.

## When a guard is found to have bound

The guard is part of the instrument, and an instrument has to be uniform across everything
reported from it. Patching only the affected subset leaves a mixture: some units measured
at one setting, some at another, with no way to tell later which is which. Re-run
everything at the corrected setting and retain the defective run **as evidence, marked
superseded** — it is the proof that the guard bound, which is worth keeping and worth not
confusing with a result.


 ·

