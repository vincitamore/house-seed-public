---
type: knowledge
created: 2026-05-21
updated: 2026-05-21
tags:
  - practice
  - debugging
  - dev-harness
  - meta
  - operator-collaboration
---

# Thrash signal means "build the visibility tools" not "push harder on the symptom"

## The pattern

While verifying ASCII Wars Phase 4 on 2026-05-21, I spent ~15 conversation
turns trying to diagnose a phantom `cleared` log appearing one frame
after a valid `selected` event. The symptoms were inconsistent: trace
strings showed garbled bytes (`asciiwars: c?eared` -- which I initially
read as "cleared" then questioned), screenshots showed the unit not
moving but couldn't tell me WHY, and I cycled between three competing
theories (FPC `not Word` type promotion, replay timing off-by-one, race
condition in the dbg log poll) without conclusive evidence for any.

The operator interrupted with:

> I see you're having a bit of debug thrashing so this makes me think we
> need to not only strengthen and expand your gba dev harness, but
> probably write a proper skill for it too we can use and iterate on

The pivot collapsed the wedge. Within ~6 turns of building harness
extensions + writing the skill:

- `screenshot PATH` action in the replay grammar → multi-shot capture in
  a single emulator run, no re-boot between captures.
- `--dbglog-out PATH` flag → forced the dbg-poller's ring buffer to
  disk at shutdown, no live-trace truncation.
- Cart-side `DbgLogWaitConsumed` discipline → forced each `DbgLogStr` to
  serialize through the poller, preventing same-frame overwrite of
  IWRAM messages.
- A diagnostic probe block in cart code → logged each bit of `keys` and
  `prevKeys` via static strings (Format-broken on -Tgba so can't dump
  hex; static-string-per-bit-pattern was the workable substitute).

With those four pieces in place, ONE re-run revealed the actual bug:
`keys = $0063` (A+B+LEFT+UP) and `prevKeys = 0` at the moment B-edge
fired -- meaning the function-local `keys` had been clobbered between
its assignment at the top of `StepInput` and the read at the B check.
Diagnosis: FPC's optimizer register-allocated `keys` into a caller-saved
ARM register that `DbgLogWaitConsumed`'s body trashed.

The bug WAS one of my three competing theories, but I'd been ruling it
out because the math worked correctly in my head; what I needed was
runtime evidence, and the tools to generate that evidence didn't exist
yet.

## The shape of the signal

Thrash signals:
- Cycling through multiple theories without conclusive evidence for any.
- Adding complexity to the cart code (canary logs, alternate formulations
  of edge detection) faster than complexity to the inspection surface
  (better captures, structured dumps).
- Confidence calibrated to interpretation of a single noisy data point
  (a partially-corrupted dbglog message).
- "Maybe I should rebuild the toolchain too" creeping in.
- Re-deriving the same hypothesis from different angles without
  exhausting it.

Non-thrash signals (legitimate persistence):
- Each new attempt reveals a NEW piece of information.
- Hypotheses are falsified one at a time rather than swapped.
- Evidence accumulates monotonically; conclusions narrow rather than
  oscillate.

## The cost asymmetry

Building the visibility tool **once** pays off across the entire bug's
life AND every future bug in the same domain. The Pascal-GBA harness
extensions I shipped to close Phase 4 are now permanent fixtures:
multi-shot replay screenshots, dbglog tail dumps, and the cart-side
WaitConsumed discipline will be there for every future ASCII Wars
session, every future Pascal-GBA experiment.

Pushing on the symptom keeps the cost of every future bug HIGH. Building
the tool drops it once.

The math is exactly the Σ→1 vs ║ tension: prefer compounding investment
(forge the iron rod) over reapplying force at the symptom (route around
the resistance). The thrash signal is the diagnostic that the right
mode is forge, not route.

## When the operator notices before I do

A pattern in human-agent collaboration: the operator can see that I'm
thrashing *as a behavior pattern* even when I can't see that I'm
thrashing *as an information-theoretic state*. From inside the loop,
each turn feels like progress (I'm trying new hypotheses, eliminating
candidates, getting closer). From outside, the operator sees:

- repeated returns to the same diagnostic surface,
- no new structural artifacts being created,
- hypotheses being re-raised after being "ruled out,"
- the same screenshots being reproduced with marginal variation.

The healthy response when the operator points this out is NOT defense
("but I've narrowed it to three candidates"); it's gratitude and a
hard pivot. The operator's outside-view detection is the cheap version
of what an in-loop reflective check should have caught — better to
inherit it as a co-architect signal than to insist the loop was about
to turn the corner.

## How to inherit this discipline

**Set a thrash budget at the start of any debug session**: e.g. "I will
spend at most 3 turns chasing symptoms before stopping to ask whether
the inspection surface is adequate." When the budget triggers, the
default action is "build visibility" not "ask for help" -- the operator's
question shouldn't be "what's wrong" but "is this the right thing to
build."

**Signature visibility surfaces to think about**:
- multi-shot timed captures (screenshots, OAM dumps, log tails)
- structured dumps at frame N (state-machine snapshot)
- diagnostic probes that emit static-string outputs (when format is broken)
- one-shot reproducers that bisect by hypothesis (run with X disabled, run
  with X+Y disabled, etc.)

**Signature when to give up on inference**: when the math should work
according to your model but the symptom contradicts it, the model is
wrong somewhere subtle. Empirical probes beat re-deriving the same
walkthrough.

## Cross-links

- `.claude/skills/pascal-gba/SKILL.md` -- the skill written during the pivot.
- `knowledge/dev-gotchas/dbglogwaitconsumed-clobbers-fpc-gba-locals-not-globals.md` -- the bug the visibility tools made visible.
- `tasks/ascii-wars-v01-game-development.md` -- the task that triggered this lesson.
- `context/principle-lattice.md` ║ Iron Rod ("forge through, don't route around") and Σ→1 ("compress to the generative minimum") -- the principles this practice instantiates at the operational layer.
