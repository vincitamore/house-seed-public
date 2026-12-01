---
type: knowledge
created: 2026-08-06
updated: 2026-08-06
tags:
  - review
  - verification
  - git
  - ci
  - epistemics
---

# A green gate is a fact about one tree state, not about a branch

A passing gate answers exactly one question: *did this command succeed against this precise tree?*
It is not a property of the branch, the PR, or the change. The moment the base moves, the tree the
gate described stops existing — and the gate's green stays visibly attached to the PR, describing
a state nobody will ever ship.

So the reviewer's question is never "did the gates pass?" It is **"did the gates pass against the
tree I am about to publish?"** Those diverge silently and by default.

## The exhibit

A config-tool repo's PR #4 added a verb, reported `bunx tsc --noEmit` clean and `bun test` 245 pass / 0 fail,
and the numbers were entirely honest. Between the branch point and the review, PR #3 merged into
`master`. The claimed gates therefore described a tree that had been superseded — accurate about
the branch, silent about the merge.

The fix is cheap and mechanical: branch from **current** base, merge the PR into it, run the gates
**there**.

```
git checkout -b review-prN master
git merge origin/<pr-branch> --no-edit
bunx tsc --noEmit ; bun test          # this run is the one that describes what ships
```

In that instance the merge result was also clean, so nothing was caught — which is the point worth
internalising. **The check earns its keep by being cheap and unconditional, not by usually finding
something.** A discipline only run when you suspect trouble is not a discipline.

## Why the gap is real rather than pedantic

Git merges *text*, and gates check *behaviour*. Two changes can each be individually correct, merge
without a single conflict, and produce a broken tree — the **semantic conflict**. One branch renames
a function while another adds a caller; one tightens a registry while another adds a row that the
new rule rejects; one changes a shared allowlist while another depends on the old one. No conflict
marker appears anywhere, and both branches are green.

This is not a niche concern — it is precisely what **merge queues** exist to solve: they refuse to
trust per-branch green and re-run gates against the actual prospective merge, serially. A repo
without a merge queue has not removed the problem; it has moved the problem onto the reviewer.

Two riders on a repo with drift-guard tests specifically (this one has several — allowlist parity
specs, registry-vs-doc pins): those are exactly the tests a semantic conflict trips, and exactly the
ones that pass on both branches independently.

## The general shape

The claim generalizes past merges, and the family is worth recognising because each member has bitten
this house separately:

- **A lint count is a fact about a command, not a file** — the same number moved by ~1,000 depending
  on whether `--lua` was passed; a count without its invocation is not a measurement
  (`config-tool/worklog/findings/lint-counts-depend-on-the-invocation.md`).
- **A fast gate passing is not evidence about a slow one** — typecheck green says nothing about a
  test suite; "I ran a gate" silently becomes "I ran the gates".
- **A cold measurement and a warm one are different measurements** — every repeat probe runs warm,
  so a second timing is not a confirmation of the first.
- **A gate run in the wrong cwd can no-op and read as passing.**

One rule underneath all four: **a verification result is indexed by the exact conditions it ran
under, and dropping the index turns a measurement into a slogan.** Record the index beside the
number, and when the index changes, the measurement is gone — not stale, *gone*.

## The practice

1. **Before merging any PR, check whether its branch contains current base**
   (`git merge-base --is-ancestor <base> <head>`). If not, gate the merge result.
2. **Treat a contributor's reported gates as an input, never a verdict** — the same standing as an
   agent's report. Re-run them; it costs seconds.
3. **Reproduce the PR's headline claim independently**, not just its gates. If the change exists to
   produce a specific result, that result is the thing under review.
4. **Read exit codes directly, not through a pipe** — `bun test | tail` reports tail's status.
5. When recording a gate result durably, **record the invocation and the tree state with it.**

## Related


  — sibling failure in documentation: a claim whose scope is silently wider than what was verified.
- [[knowledge/architecture/patterns/skill-authoring-disciplines]] — the review mechanics for this
  repo live in its own operating skill §0.
