---
type: knowledge
created: 2026-08-06
updated: 2026-08-06
tags: [licensing, forks, open-source, provenance, sovereignty, contribution, apache-2, mit]
---

# Fork license flow is asymmetric, and the forker's copyright is not theirs

When you maintain a fork and also want to contribute to a *third* project, the instinct is to treat
your fork as a reservoir you can draw from in both directions. It is not. **License compatibility
has a direction**, and the fork's copyright belongs to the upstream author, not to you.

## The exhibit

Measured 2026-08-06 while preparing a contribution to `PrimeIntellect-ai/prime-agent`:

| Repo | License | Copyright holder |
|---|---|---|
| `prime-agent` | MIT | Mario Zechner (an individual — **not** the company shipping it) |
| `amore-build` (our fork of `xai-org/grok-build`) | Apache-2.0 | SpaceXAI |

| Direction | Verdict | Why |
|---|---|---|
| prime-agent → our fork | **Permitted** | MIT is permissive into Apache-2.0; retain the MIT notice |
| our fork → prime-agent | **Forbidden** | Apache-2.0 cannot be relicensed as MIT, *and the copyright is not ours* |

Both failure modes hide in the same sentence — "it's all open source, so I can move code around."

## The two distinct constraints

They are independent, and satisfying one does not satisfy the other:

1. **License compatibility.** Permissive-into-permissive is usually fine *in one direction*.
   Apache-2.0 carries obligations (notice, patent grant, change statement) that MIT does not, so
   Apache-2.0 code cannot be re-emitted under MIT terms. Compatibility is a partial order, never
   a symmetry.
2. **Copyright ownership.** A fork does not transfer copyright. Code inherited from upstream —
   including code you have modified, insofar as the original is still recognizable — remains the
   upstream author's. **You cannot relicense what you do not own**, and being the fork's maintainer
   grants no such ownership. Your *own* net-new files in the fork are yours; the inherited surface
   is not.

Constraint 2 is the one that gets missed, because maintainership feels like ownership.

## The disposition

- **Check the LICENSE file, do not infer from ecosystem vibes.** "It's MIT-adjacent" is not a
  license finding. Read `LICENSE` and `NOTICE` in both repos and record the copyright *line*, not
  just the license name. In the exhibit above, the donor's copyright holder was an individual
  rather than the company — a fact no amount of inference would have produced.
- **When contributing upstream, write it fresh.** Even for a problem you have already solved in
  your own fork. Solving it twice is cheap; a provenance dispute in a public PR is not, and
  "I ported it from my fork" is exactly the sentence that starts one.
- **Ideas travel freely; expression does not.** You may carry across everything you *learned* —
  the approach, the bug class, the design insight. What you may not carry is the text.
- **Fork-in is the easy direction; audit it anyway.** Pulling MIT code into an Apache-2.0 fork is
  permitted but not free: notice retention is an obligation, and a fork that quietly absorbs
  third-party code without attribution has a defect that surfaces at the worst possible moment.

## The generalization

Any house that maintains forks *and* contributes upstream has this asymmetry live at every moment,
usually unexamined. The reflex to install is not "check the license" — that is too coarse and it
passes. It is:

> **Name the direction and the copyright holder before moving any code across a repo boundary.**

Two questions, both cheap, and the second is the one that actually bites.

Related: [[dual-canonical-reconciliation-discipline-for-extracted-substrate]],

