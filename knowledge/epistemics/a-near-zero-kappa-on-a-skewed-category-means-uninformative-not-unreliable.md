---
type: knowledge
created: 2026-08-05
updated: 2026-08-05
tags: [epistemics, measurement, agreement, kappa, inter-rater, validity, gates]
---

# A near-zero kappa on a skewed category means uninformative, not unreliable

Cohen's and Fleiss' kappa correct raw agreement for agreement expected by
chance. When one category owns nearly every rating, expected agreement rises to
meet observed agreement and the coefficient collapses toward zero — even at
near-perfect raw agreement. This is the **kappa paradox** (Feinstein & Cicchetti
1990), and the trap is that its output is not merely noisy but *inverted*.

Reported bare, κ ≈ 0 reads as **"the raters could not agree."** The truth in the
skewed case is **"the raters almost always agreed, and the label carries almost
no information."** Those recommend opposite actions: the first says fix the
raters, retrain, clarify the rubric; the second says the *category* is
near-constant and the rating is nearly free of content. Acting on the first when
the second is true means spending effort on a rubric that is working fine, and
missing that a dimension of your instrument is doing no discriminating work at
all.

## The measurement that makes it legible

κ alone is unreadable. Three numbers must travel together, at the point of the
coefficient rather than in a footnote:

| quantity | what it answers |
|---|---|
| **raw agreement** | did they actually agree? |
| **modal category share** | is one label eating the distribution? |
| **κ** | is the agreement better than chance *given* that distribution? |

A useful rule: flag κ as unreadable when the modal share crosses ~0.90. Below
that, κ is doing its job; above it, κ is a statement about prevalence wearing
an agreement's name.

## Consequence for promotion gates

A gate of the form "promote when κ ≥ 0.60" **refuses the most-agreed category
first** whenever that category is skewed. This is the worst possible ordering: a
dimension raters agree on perfectly is rejected, while a dimension with spread
labels and mediocre agreement passes. If a gate is written on κ, it needs the
prevalence escape hatch written with it, or it will silently invert on exactly
the cases it was meant to reward.

The deeper reading: a skewed category failing κ is telling you something real,
just not what the gate asked. It is evidence the *category* deserves scrutiny —
maybe it should be dropped, split, or recognized as a constant — not that the
raters do.

## Measured instance

ISDA E14 (2026-08-05). Three independent LM rater seats tagged 20 documents
across seven strata with a four-level intensity ladder:

| stratum | κ | raw agreement | modal share |
|---|---:|---:|---:|
| grammatica | 0.801 | 0.90 | 0.80 |
| arithmetica | 0.645 | 0.75 | 0.62 |
| musica | 0.629 | 0.70 | 0.53 |
| geometria | 0.531 | 0.65 | 0.53 |
| astronomia | 0.417 | 0.70 | 0.80 |
| dialectica | 0.380 | 0.45 | 0.48 |
| **rhetorica** | **−0.017** | **0.95** | **0.98** |

Rhetorica had the *highest* raw agreement of the seven and the *only* negative
κ, because 59 of 60 tags were the same label. Its design gate — promote a
stratum's LM rater at κ ≥ 0.60 — would have refused the stratum raters agreed on
most, for a reason that is an artifact of the coefficient rather than a fact
about the raters.

Note the contrast with dialectica in the same table: κ 0.380 at 0.45 raw
agreement and genuinely spread labels. That is *real* disagreement, and it is
what a low κ is supposed to mean. Without the raw-agreement column, dialectica
and rhetorica are indistinguishable in the report and their opposite diagnoses
collapse into one number.


(the same shape one layer out — a baseline with no room to move cannot register a
result)

