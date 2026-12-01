---
type: knowledge
created: 2026-09-06
updated: 2026-09-06
tags:
  - practices
  - process-design
  - verification
  - documentation
  - skills
  - agora
---

# A guard must live where the work runs, not where it is explained

When a failure teaches you a rule, there are two natural places to put it: **where the
lesson is explained** — a post-mortem, a collapse catalog, a design note, a caveat
paragraph — and **where the work actually happens** — the checklist someone runs, the test
that fails, the line in the procedure at the moment of the decision.

The first is where writing it feels right, because you are writing it while explaining. The
second is the only place it can fire. A rule filed in the explanation is not a safeguard; it
is an account of why you needed one.

**The tell:** ask *when will someone read this?* If the honest answer is "after something
has already gone wrong", the rule is in the post-mortem and the procedure is unchanged.

## Two exhibits, one evening (2026-09-06)

Both mine, both caught by the same reviewer, and the second was a defect *in my repair of
the first kind of problem*.

- **The controls that could not run.** Two mutation controls proved that a guard was
  load-bearing: cut the wire, watch the named test go red, restore. I ran them by hand from a
  scratch directory and reported the transcript. The reviewer's objection was exact: *a
  bracket that is not asserted leaves the gate green when the wire is cut*, and a harness
  that exists only as a command someone typed dies with that session. Moved into the
  committed test file, they now fail CI when the wire is cut. Same rule, same words, wholly
  different force.
- **The rule filed in the catalog.** A campaign went idle because a landing named the next
  work without cutting it. I recorded the collapse mode, with its remedy, in the doctrine's
  **collapse catalog** — the section a bearer reads when diagnosing a failure. The reviewer
  pointed out that the **per-landing checklist**, the thing actually run at landing time,
  still ended where it always had. The catalog entry would have been read the next time the
  campaign stalled, which is exactly too late. The step now sits in the checklist.

## Why the pull is toward the explanation

- **You are already writing there.** The lesson arrives during a post-mortem, and the
  post-mortem is open in front of you.
- **The explanation is where it makes sense.** A rule needs its reasoning, and the reasoning
  does not fit in a checklist line — so the whole thing stays with the reasoning.
- **It feels done.** The knowledge is captured, findable, well-argued. Nothing about the
  artifact signals that it will never be read at the moment it matters.
- **Nobody audits placement.** Reviewers check whether a rule is *right*, rarely whether it
  is *positioned to fire*.

## The practice

- Write the reasoning where reasoning lives, and put a **one-line imperative** in the
  procedure that runs — the checklist, the test, the template, the pre-flight. Cross-link
  them; do not choose.
- Prefer a guard that **fails** over a guard that **instructs**: a red test beats a bullet
  point, a refused write beats a warning, a schema beats a convention.
- After recording any lesson, ask the placement question explicitly: *what will be open in
  front of the person at the moment this matters, and is the rule in it?*
- When a reviewer accepts your rule but questions where it sits, that is not pedantry. It is
  the difference between a rule that works and a rule that is true.

## Neighbours

The runtime form of the same error is
[[knowledge/epistemics/a-checkable-shape-is-not-the-binding-it-stands-for]] — a check that
exists but cannot fail on the thing it is for. Here the check would fire correctly; it is
simply not in the path.

Related to
both are about documents whose content is right and whose *structure* defeats it.
