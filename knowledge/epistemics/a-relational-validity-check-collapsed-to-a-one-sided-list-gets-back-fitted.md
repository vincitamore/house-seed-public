---
type: knowledge
created: 2026-08-04
updated: 2026-08-04
tags: [epistemics, measurement, validity, admission-rules, isda, structural-correctness, falsifiability]
---

# A relational validity check collapsed to a one-sided list gets back-fitted

**The claim.** Whether X can affect M is a *relation* between X and what M reads — never a property
of X alone. A validity guard that encodes that relation as a membership list over X ("the harmless
perturbations", "the safe inputs", "the irrelevant files") is forced into one of two failure modes:
it **falsely refuses** honest cases where the relation varies with the other side, or its membership
gets **back-fitted** to whatever cases are currently at hand — at which point the guard reproduces
the exact defect class it exists to prevent: it passes the things in front of it, not the things
that are true.

**The exhibit** (ISDA measure kernel, caught 2026-08-04). The registry refused any measure whose
declared falsifiers were all in a `MULTISET_PRESERVING` set — intended to block character-content
measures from declaring reordering perturbations that provably cannot move them. Two symptoms, one
root:

- The set's documented definition was **false of its own members**: `merge_paragraphs` and
  `resplit_paragraphs` are whitespace-only edits that preserve the word multiset *exactly*, yet were
  excluded — necessarily, because they were the flagship paragraph-shape measure's only honest
  falsifiers. Membership had been curated so the measures at hand could register.
- The list **falsely refused the order-reading measure class outright**: reordering perturbations
  preserve content *because* they destroy order — that is what makes them the honest falsifiers for
  an order measure — and the only way past the guard was to declare a falsifier that did *not*
  destroy your construct, i.e. the dishonest declaration the kernel was built to prevent.

**The repair is to name the other side and check the relation.** Each perturbation declares
`destroys` (the named features whose values it does not preserve); each measure declares `requires`
(the features it reads); admission demands a falsifier whose `destroys` intersects `requires`. The
sound form is also *stronger*: it statically rejected a false declaration (a "propositional density"
measure naming a word-scramble falsifier while reading only the word multiset) that had previously
taken a full measurement run to expose.

**Recognition heuristics** — any one of these means the list is a collapsed relation:

- The set's documented definition is false of its own membership.
- An exception was added "so X could pass" — membership justified by the case, not the definition.
- A known-honest future case would be refused by construction.
- Reviewing the guard requires knowing what the *other* side does — the tell that the relation's
  second argument exists and was dropped.

The static/dynamic layering survives the repair: the relational check is a necessary condition at
admission; the dynamic harness (run the perturbation, watch the measure) remains the arbiter. See
 for that
harness's own doctrine, and

for the sibling failure of letting the wrong owner fix a structure.
