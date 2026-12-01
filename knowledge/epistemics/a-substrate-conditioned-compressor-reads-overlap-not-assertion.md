---
type: knowledge
created: 2026-08-05
updated: 2026-08-05
tags: [epistemics, measurement, compression, entailment, isda, validity, nlp]
---

# A substrate-conditioned compressor reads overlap, not assertion

Condition a compressor on a knowledge base and a text's compressed size drops
by roughly how much of it the substrate already contains. It is tempting to
read that drop as *support* — the substrate agrees with this claim. It is not.
The quantity is lexical and structural **overlap**, and overlap is blind to
the one thing an assertion test must see: whether the substrate says the thing
or its opposite.

The trap is that the two quantities correlate well enough to pass a casual
test. A claim drawn from the substrate usually shares its vocabulary; its
negation usually differs by one inserted `not`. So on a mixed diet of
negations, a compression instrument scores respectably — and the score is an
artifact of surface distance, not of reading.

## The discriminating design: type your negations

Aggregate AUC over a bag of negations cannot separate the two hypotheses,
because most cheap negations *do* move the surface. The design that separates
them is to **stratify by negation type** and include a type where surface
distance goes to zero while truth flips:

- **antonym / negation-insert** — surface moves; both hypotheses predict a win.
- **quantifier / substitution** — surface moves a little.
- **role-swap** — *"A is high-X and low-Y"* versus *"A is low-X and high-Y"*.
  **Identical word multiset.** Only the assignment of roles differs. An
  overlap reader has nothing to grip; a reader of assertions is unaffected.

Role-swap is the load-bearing cell. Report per-type figures, and read the
aggregate only after them.

## Measured instance

ISDA E15 (2026-08-05), 60 typed assertion/negation pairs against a named
reference document, five instruments scoring each text independently:

| instrument | aggregate AUC | role-swap AUC |
|---|---|---|
| zlib with substrate preset dictionary | 0.850 | 0.75 |
| LZMA concatenation (document-scale NCD) | 0.808 | 0.75 |
| small causal LM, substrate-conditioned | 0.850 | 0.75 |
| **same LM, no substrate context (control)** | **0.567** | 0.50 |
| LM entailment judge, reading | **1.000** | **1.00** |

Three mechanically unrelated instruments — deflate with a preset dictionary,
LZMA concatenation, and a neural language model's conditional logprob — pass
the aggregate gate and then converge on the *same* 0.75 at role-swap. Shared
failure across unrelated mechanisms indicts the target, not the mechanisms:
all three read overlap, differing only in how they compute it.

Two controls make that reading load-bearing rather than a story:

- **The unconditioned arm scores 0.567.** Strip the substrate and the signal
  nearly vanishes, so the conditioning genuinely does something — the question
  was only ever *what*.
- **A reading judge scores 1.000 on every type**, so the pairs are not
  intrinsically hard. The ceiling belonged to the instrument class.

## Consequences

**For measurement design.** If your instrument's construct is *assertion*,
*support*, *entailment*, or *agreement*, a compression or perplexity proxy
will not deliver it, however good the aggregate looks. The falsifier is cheap:
one role-swap pair set.

**For frameworks that define levels by substrate relation.** A ladder rung
defined as "retrievable from the substrate" and instrumented by conditioned
compression is measuring *cheap to specify given the substrate*. Those come
apart exactly at negation: a document that systematically contradicts its
substrate is cheap to specify and scores maximally "retrievable". Either
adopt the specification-cost reading explicitly and pay its price (ISDA's
choice — see 
for the sibling discipline), or instrument the truth-directional quantity
separately with a reader.

**The remaining honesty.** A judge scoring 1.000 on near-verbatim claims
versus their minimal negations has cleared the *easy* end of entailment. That
licenses "an instrument exists", not "entailment is solved" — the hard cases
are claims that neither restate nor contradict but stand at an angle to the
substrate, and this design says nothing about them.


[[knowledge/epistemics/a-check-routed-through-your-own-model-validates-the-model-not-the-target]] ·

