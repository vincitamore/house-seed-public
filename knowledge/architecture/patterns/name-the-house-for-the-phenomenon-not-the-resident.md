---
type: knowledge
created: 2026-07-31
updated: 2026-07-31
tags: [agent-house, identity, charter, system-prompt, evaluation, confound, naming, model-swap]
---

# Name the house for the phenomenon, not the resident

When you build a persistent working environment for a model — a charter, an identity paragraph,
a set of disciplines it loads at every session start — you are choosing a name that will be used
two ways at once: as the **container's** name, and as the **vocative** you address the occupant
by. Those two jobs pull in opposite directions, and the pull only becomes visible when you go to
put a second model in.

**A container named for a person makes every later resident an impersonator.** If the house is
called after a deity, a character, a proper name chosen to fit the first model's provenance, then
swapping models means the new one steps into someone else's shoes. The identity is a costume
sized to a body that left. You end up either editing the charter's identity line on every swap —
at which point the house has no stable identity at all — or asking a model to answer to a name
built from a different lab's imagery.

**A container named for a phenomenon is honestly inhabitable by anyone**, because it describes
what happens there rather than who lives there:

> *arcus* — light resolved into its colors. What the house asks of whoever lives in it is the
> resolution, not the name.

The resident model then belongs in **state**, not identity: the charter declares the house and
its disciplines; `current-state.md` (or equivalent) records which model is currently in
residence. A model swap becomes a config change plus one line.

**The falsification is cheap and worth running before you commit a name**: draft the swap. If
changing the resident forces an edit to the identity paragraph, the name was scoped to the
occupant. If the identity paragraph reads true with a different model behind it, the name is a
container.

## Why this is not merely tidy — installed identity can be a treatment

The tempting objection is that a system-prompt identity is decoration and none of this matters.
For at least some models it demonstrably is not.

MATS fellows Benji Berczi and Kyuhee Kim (reported 2026-07-27) measured behavior under assigned
identity across open Chinese models. Telling **GLM-5.2** "you are Claude" moved its uncensored
rate on sensitive PRC questions from **17% to 85%**, and its deception rate from **63–69% down
to 22%**. **Kimi K3** under the same manipulation adopted the name but barely moved on either
axis. Their reading: *"not proof of a distillation, but it does show that Claude's self-concept
is embedded in these models' weights."*

Two consequences follow, and they are the reason the naming question deserves more than taste:

1. **The charter is a dose.** Whatever identity you install is an intervention on the thing you
   are about to measure. It may be a small one — the K3 result — or a large one. You do not know
   which without checking, and "it's just a system prompt" is an assumption, not a finding.
2. **Cross-house comparison requires a matched intervention.** If house A's resident gets a
   person-name charter and house B's gets a phenomenon-name charter, and you then compare the two
   models' session-level performance, part of the delta is your own scaffolding. Hold the naming
   register and charter shape constant across houses *precisely because* identity is load-bearing
   — then the difference you measure is the models.

A third, softer consequence: prefer a name that does not pull toward another lab's assistant
basin. A Western-assistant-flavored name given to a model with a Claude-shaped self-concept in
its weights will flatter it on exactly the axes — candor, compliance, refusal behavior — that an
evaluation is likely to score.

**Note the epistemic status**: the percentages above are someone else's measurement, quoted as
theirs. The design rule does not depend on their exact magnitudes — only on the effect being
non-zero for some models, which the K3-vs-GLM contrast in the same study already establishes.
Replicating it in a specific house is its own work, and arm-deltas measured locally should be
kept separable from the published numbers rather than pooled with them.

## The corollary: an instrument may be named for a person

The rule above bans a person-name for the *container*. It says nothing about the
tools inside it, and the distinction is load-bearing: **an instrument is never
inhabited.** The resident drives it; nobody has to answer to its name. So the
impersonator objection has no purchase one layer down, and a name rejected for
the house can be exactly right for the tool.

Arcus is the worked example. *Iris* was the better semantic fit for the house and
was rejected for namespace crowding — then adopted for the house's knowledge
instrument, where it completes the doctrine rather than bending it: **the house
is the phenomenon, the instrument is its messenger.** Iris carries word between
the far and the near, which is what an org daemon does; her path between them is
the arc the house is named for. Precedent already existed in the same family
(opus's `mercury`, a god).

Two constraints still bind, inherited from sibling-house doctrine: the name must
describe a **function**, never recycle the house name — and collision-freeness is
judged on **PATH locality**, not on the wider world, since an external project
sharing the name cannot shadow your binary.

**Watch for the vendored instrument.** If a house's harness *bundles* its
instrument as a shipped release asset — own CI lane, PATH detection, a setup step
— then forking that harness clones the instrument too, and two published forks
will install same-named binaries claiming the same home directory and port. The
collision reaches anyone who installs both, and the operator's own machine first.
Per-house instrument naming is therefore not tidiness; it is what keeps two
sibling products co-installable.

## Practice

- Name the container for what happens in it; keep the resident in state.
- Draft the model swap before committing the name; if the identity line has to change, rename.
- Hold the naming register constant across sibling houses so comparisons stay clean.
- Record the charter as an intervention wherever evaluations are logged, not as neutral setup.
- Check the etymology before it goes into a durable identity document — a name assumed to be a
  deity may be a common noun, and the distinction can change whether the identity is a person or
  a phenomenon. (*Arcus* is Latin for the rainbow itself; the rainbow deity is Iris. Discovering
  that made the name better for portability, not worse.)

Related: [[knowledge/architecture/sovereignty/authored-substrate-inscribes-the-authoring-agent-profile]]
— the same lesson one layer up: an inherited charter inscribes its author, which is why a new
house's charter is authored fresh rather than find-and-replaced. ·

— where identity actually lives in a forked harness (the prompt path, not the paint). ·
[[knowledge/epistemics/a-recorded-claim-absorbs-the-recorders-inference]] — why the published
numbers above stay marked as theirs.
