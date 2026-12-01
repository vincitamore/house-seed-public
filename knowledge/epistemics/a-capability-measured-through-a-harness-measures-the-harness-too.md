---
type: knowledge
created: 2026-08-05
updated: 2026-08-06
tags: [epistemics, measurement, attribution, harness, capability, deferral, agents, llm-judge, validity]
---

# A capability measured through a harness measures the harness too

You want to know whether some component can do a job. You run the job through
whatever apparatus is at hand, it fails or crawls, and you record: *the
component can't do it.* But you never observed the component. You observed
**component + harness**, and the harness is the part you chose casually.

The failure is attributive, not procedural. The measurement was real, the
numbers were honest, the write-up was careful — and the subject of the sentence
was wrong. It is especially likely when the harness is the ambient default: the
tool already open, the wrapper everything else goes through, the invocation
that worked last time for a different task.

## The tell

**The failure signature does not look like the capability failing.** A model
that cannot reason produces bad reasoning. A model spending its budget on
orchestration produces *nothing* — and slowly. Ask what a genuine failure of
the capability would look like, and check whether that is what you saw:

| observed | reads as | is more likely |
|---|---|---|
| no output, long wall-clock | "can't do it" | the loop never reached the task |
| high input tokens, negligible output | "gave up" | budget spent on scaffolding |
| output truncated to empty | "hung" | a limit sized for the answer, not the process |
| works small, dies large | "capacity limit" | the harness's batching or context handling |

If the resource meter shows work being done while the deliverable is empty,
you are almost certainly measuring the harness.

## The check, before recording any negative capability result

**Name the operation the task actually is, and confirm the harness performs
that operation and not a superset.** Most capability tasks are one of:

- a **single structured generation** — one prompt in, one artifact out
- an **agentic loop** — plan, call tools, observe, iterate
- a **streaming interaction** — incremental, stateful

Running a single-generation task through an agentic loop pays for planning,
tool dispatch, and file I/O that the task never needed, and every one of those
is a place to fail before reaching the work. The reverse is worse: running a
genuinely agentic task as one generation looks like a *quality* failure, which
is even harder to attribute.

Cheapest discriminating test: **swap the harness, keep everything else.** Same
model, same input, same machine, different path in. One run settles it.

## The inverted tell — an LLM JUDGE is a harness, and it fails loudly rather than quietly

Everything above has a quiet failure signature: no output, slow, empty. **A judge inverts it.** When
the apparatus is an evaluator, the same attributive error arrives wearing *confidence and
abundance* — plenty of labels, all plausible, delivered fast. You then read its flat or null result
as a fact about the thing being evaluated, when you observed **target + judge** and the judge is the
part you chose casually.

Concretely (a personal post corpus's cross-reference refit, 2026-08-06): a ranking score was evaluated by an
LLM judge over 150 pairs, and the target class came back **flat across every score quintile**. Read
naively: *the score carries no signal.* But that reading attributes to the score what may belong to
the judge, and the same table is produced by either.

**Three validity checks, each cheap, each of which discriminates:**

1. **Abstain rate.** An evaluator permitted to abstain and never doing so is not being decisive, it
   is being agreeable. Measured here: **0 of 150**, under a protocol explicitly strengthened toward
   abstention. Abstention is not a nuisance to minimize — **its absence is a validity alarm.**
2. **Self-consistency under re-presentation.** Re-judge a subset with the presentation order
   flipped. Measured here: **65%** — one verdict in three moved for no reason but ordering, and the
   instability sat precisely on the boundary the study existed to resolve.
3. **Base-rate plausibility.** Multiply the positive rate by the population and check the result
   against what the domain can absorb. Here: 50.7% positive × 2,256 candidates ≈ 1,140 findings
   against a budget of ~20. A rate that implies two orders of magnitude more signal than the domain
   has room for is a claim about the judge.

**The asymmetry that makes this worse than the quiet case:** an empty result invites suspicion,
while a confident, well-distributed set of labels invites *fitting*. Noise that looks like data gets
baked into the next model, and the error propagates instead of stalling. **Confident noise is worse
than an honest gap**, which is the whole reason abstention must be cheap and legitimate in any judge
protocol.

**What survives the check:** partial discrimination is still information. In the same run the *easy*
classes tracked the score cleanly (restatement concentrated high, unrelated low) while the hard
boundary went flat — evidence that the judge discriminated what was easy and failed at exactly the
distinction that mattered. So the honest verdict was not "the score is signal-free" but **"this
confound is unbroken, and breaking it needs an instrument the judge cannot supply"** — in that case,
a human's labels on a sample drawn to span the strata *and* to include the judge's own
self-disagreements.

## Why the deferral's *shape* matters more than its accuracy

Wrong attributions are normal; unrecoverable ones are the problem. A negative
result recorded as **"deferred, and here is the falsifiable trigger that would
reopen it"** stays alive. The same result recorded as *"too slow — dropped"*
closes the question permanently, and nothing ever revisits it, because there is
no artifact naming what would change the answer.

So: when you record a capability as absent, record the trigger that would
falsify that. It costs a sentence, and it is the difference between a finding
and a dead end.

## Instance

ISDA E13 (2026-08-05). A local 35B model was wanted as a second rater family.
Measured through the local agent CLI's `ask` loop: >900 s cold with no return,
then ~12 minutes warm while the daemon's own meter showed ~10 calls, ~31 K
tokens in and ~353 out. Recorded as a deferral — *warranted but too expensive*
— with a named trigger: **one document end to end inside 10 minutes producing a
schema-valid ledger.**

Later the same day, the same model, same hardware, fed the document and
protocol as one prompt to the plain completions endpoint: **105 seconds**, a
valid evidenced ledger, clean stop. The rating task was never agentic — it
reads one document and emits one JSON object — and the loop was pure overhead.
A second factor compounded the misreading: the model is a reasoning model that
spends most of its budget in `reasoning_content`, so a `max_tokens` sized for
the answer alone truncated the reply to *empty*, which is indistinguishable
from a hang at the call site.

Note what did work. The trigger was the recovery mechanism — it named a
concrete, cheap re-test, so revisiting cost one probe instead of a rebuilt
argument. Everything downstream that had been reasoned from "there is no second
family available" was wrong for half a day, and was corrected by a single run.

Related: [[knowledge/epistemics/a-check-routed-through-your-own-model-validates-the-model-not-the-target]] ·
 ·

