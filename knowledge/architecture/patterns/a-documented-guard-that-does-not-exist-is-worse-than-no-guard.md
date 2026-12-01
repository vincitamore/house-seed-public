---
type: knowledge
created: 2026-08-21
updated: 2026-08-21
tags: [evidence-discipline, testing, documentation, gates, patterns, self-correction]
---

# A documented guard that does not exist is worse than no guard

## The shape

An artifact asserts that a check protects something:

> *"The manifest test pins route-to-spec agreement, so the two cannot drift."*

The sentence is in the source header. It is repeated in the skill that tells a
future agent to trust the manifest instead of prose. **No such test existed.**

This is not the same failure as a discipline that rots for want of vigilance
([[agent-authored-disciplines-should-be-structural-not-vigilance-dependent]]).
That one names a real weakness in a real rule. This one is its inverse: the
*structural* fix is written down as though built, and the structure is absent.

## Why it is worse than silence

**An unclaimed gap invites checking; a claimed guard forecloses it.** A reader
who sees no test asks whether one is needed. A reader who sees "the test pins
this" moves on — that is what the sentence is *for*. The claim does not merely
fail to protect; it spends the reader's suspicion.

**It compounds through anything that cites it.** Here the claim reached a skill
whose whole purpose is routing a future agent's trust: *prefer
`commands --json` over any list in prose*. That instruction is only as good as
the pin behind it, and the pin was a sentence.

**The unbuilt gate is exactly where defects accumulate**, because everyone
believes it is covered. Writing the claimed test took a few minutes and it failed
on the first run, finding two real problems: a command marked as mutating with
neither a `--dry-run` nor a stated reason, and — usefully — a bug in the new test
itself, which read `start|stop|destroy` as one token and reported three
subcommands missing. Both had been sitting under a sentence that said they
could not happen.

## Why it happens

Writing the guarantee and building it feel like one act while you are writing.
The sentence is the *conclusion* of the design you just did, arrives fluently,
and is satisfying in the way finishing is satisfying. The test is a separate,
duller motion, and the design already feels complete without it. Documentation
written in the same breath as the design is therefore the highest-risk region for
this error, not the safest.

It is the same failure mode as filling in a field without reading the clock:
**an assertion in a durable artifact is a claim, and it answers to the evidence
tier it implies.** "The test pins this" implies a passing test, not a plan.

## Practice

1. **The claim and the gate land in the same change.** A doc asserting a guard
   is a TODO until the guard runs green. If the gate is not being built now,
   write what is true — *"nothing pins this yet"* — which is useful precisely
   because it invites the fix.
2. **Write the gate you already described**, rather than softening the sentence.
   Softening resolves the contradiction and keeps the hole; the sentence was
   right about what the artifact needed.
3. **Expect the first run to fail.** If a gate you assumed was unnecessary passes
   trivially on first run, suspect the gate before believing the system.
4. **Audit form:** grep durable artifacts for guard-claims — "pins", "enforces",
   "cannot drift", "is validated", "checked by CI", "the linter catches" — and
   confirm each names something that actually runs. The phrasing is confident by
   construction, so it does not read as a candidate for doubt.

## Related

- [[agent-authored-disciplines-should-be-structural-not-vigilance-dependent]] — the inverse: a real rule that rots because enforcement is vigilance
- [[a-green-gate-is-a-fact-about-one-tree-state-not-about-a-branch]] — a gate that exists still claims less than it appears to
- — a guard whose scope is narrower than the thing it is trusted to cover
- — the newest prose is the likeliest defect, not the safest
