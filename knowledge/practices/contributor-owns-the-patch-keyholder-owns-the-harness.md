---
type: knowledge
created: 2026-09-03
updated: 2026-09-03
tags: [collaboration, upstream, deployment, evidence, sovereignty, cloudflare, slopcannon, practices]
---

# Contributor owns the patch, key-holder owns the harness

When we contribute to a repo whose production we cannot deploy, the division of labor is fixed by who holds the keys, not by who understands the bug better:

- **The contributor owns the code fix**: branch, tests, PR, and the claim of which function it touches.
- **The key-holder owns production**: reproduction, logs, candidate/preview deployment, verification, promotion.
- **Keys never move.** A deploy the contributor cannot run is the border of the collaboration, not a defect of the work; asking for keys to "just check" collapses the border and the accountability with it.

Three rules follow, and each was paid for on the SLOPCANNON download defect (upstream issue #3, 2026-09-03):

1. **One author per function.** Claim the function on the issue before patching it. When the key-holder's agent takes a function, the contributor writes the reproducing test or reads the log instead of a parallel rewrite. Two candidate patches to the same boundary cannot be verified independently on one production, and the second one arriving masks whether the first worked.

2. **A production-defect PR is a candidate until the harness returns bytes.** Two code reads agreeing (the contributor's and an audit agent's) are one evidence tier: the same source, read twice. PR #8 shipped on that tier as "the fix", deployed, and changed nothing; the correction cost more than the patch. Write *candidate* in the PR, the issue, the task and any handoff until the key-holder's real authenticated request against the deployed version returns the artifact.

3. **Name the exhibit you need before the next patch.** For a Worker that throws: the exception message and stack for one named request (`CF-RAY` / request id), or a tail window while the contributor retries with the credential that reproduces it. The one patch that needs no trace is the instrument that makes the next crash legible (an outer safety catch that answers JSON with a request id and logs the stack); everything else waits.

The loop, end to end: contributor patches a branch → a preview/zero-traffic version is deployed with secrets the contributor cannot see → the key-holder (or the contributor, on request, with the reproducing credential) runs the real request and returns status, request id, headers, and the exception line → only after the artifact downloads does the key-holder promote by hand.

The pattern is the ⊕ political flame with the ⊕ finite rider attached: every claim of "fixed" owes an exhibit, and the contributor knows where its warrant does not reach (the production it cannot observe). Its vice is the same as ⊢ structural's: crediting the agreement of two readings of one source as if it were two witnesses.

Instance doctrine: amore `.amore/skills/slopcannon-dev/SKILL.md` §8.1; campaign: the memory reflex: `memory/claude-code/feedback_evidence_before_assertion.md` (agents agreeing is input, never verdict).
