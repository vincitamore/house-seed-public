---
type: knowledge
created: 2026-08-21
updated: 2026-09-08
tags: [epistemics, debugging, instrumentation, iron-rod, beamng, verification]
---

# A slow report channel is an instrument problem before it is a defect problem

When a defect announces itself **only** through a channel you cannot query on demand — a log
that flushes minutes late, a nightly job's summary, a report that requires a full rebuild — the
first move is not to reason about the defect. It is to find two things:

1. **an on-demand re-trigger** for the failing subsystem, and
2. **an in-process read** of the report.

Together they collapse the iteration cost, and iteration cost is what decides whether the
investigation is a bisect or a guessing game. Below some threshold you can afford to *ask the
system*; above it you are forced to *theorize about the system*, and theorizing is where wrong
mechanisms get adopted and defended.

## The worked case

A DecalRoad rendering defect on the BeamNG island sat open for two days. The engine reported it
once per level load, from a worker thread, into `beamng.log` — which flushes lazily, sometimes
minutes behind emission. One observation cost one full reload cycle: **~4 minutes**. At that
price the investigation had produced a list of ruled-out hypotheses and a plausible-sounding
mechanism, and no fix.

The two levers existed and had not been looked for:

- `DecalRoad:regenerate()` **re-runs the batcher on demand** — the error re-emits in ~0.26 s.
- `Engine.getFrameLog()` returns the current frame's log lines **in process**, so a small
  extension scraping it per frame reads the error before the file ever sees it.

One probe now cost **~1.5 seconds**. What that bought, in order, inside an hour: material ruled
out, height ruled out, three tuning fields ruled out, the failure bisected to a two-segment span
of one road, a coordinate sweep showing the trigger is knife-edge in *absolute XY position*, a
width sweep showing it is *non-monotonic* in width, and the field whose tessellation generates
the degenerate geometry identified and confirmed robust across every previously-failing offset.
None of that was reasoning. All of it was asking.

## Why this is not merely "make tests fast"

The usual version of this advice is about the inner development loop. This is narrower and
sharper: it is about the **diagnostic** loop, where the thing you need to re-run is not your
code but *the engine's*, and the thing you need to read is not your output but *its report*.
Those two handles are often present and unadvertised — an object-level `regenerate` / `rebuild`
/ `revalidate` method, and an in-memory accessor for whatever the slow sink eventually
receives. Look for them explicitly. The cost of looking is minutes; the cost of not looking is
that every subsequent question gets answered by argument instead of by measurement.

The ║ reading is exact: the instrument resisted twice, so it earned the time spent sharpening
it once — and the compounding **exhibited immediately**, in the same session, which is what
distinguishes this from yak-shaving. Had the fast loop not paid inside its first few probes, the
right move would have been to abandon it, not to keep polishing.

## The corollary that cost the two days

**Partial output does not imply a partial cause.** The symptom was recorded as "the ribbons
render *in gaps*", and that phrasing set the search: every early probe hunted for what was
special about *parts* of a road — node spacing at the gap, terrain smoothness there, render
priority against the overlapping spine. The actual failure unit was a **vertex batch shared
across roads**: one bad batch, total loss on every segment of two runs, with distance-fade
accounting for the fading that read as patchiness. The defect's granularity was never the
symptom's granularity.

So: before localizing *within* a failing unit, establish what the failing unit **is**. A cheap
probe loop is also how you do that — the fix applied to one segment of a run brought the entire
run back, which is the observation that named the shared batch.

## Having the re-trigger without the read turns the investigation into a coin flip

The opening asks for **two** things. They are not interchangeable, and the failure mode of having
only the first is worth naming, because it is the comfortable one: a re-trigger you can run feels
like an investigation, and it produces a result every time.

It cannot produce a *cause*. A re-trigger alone answers exactly one question — *does it recur?* —
which discriminates flaky from deterministic and nothing else. Every hypothesis about **why** stays
exactly as credible as it was before the run.

Measured, 2026-09-08. A CI leg failed on two cells. The re-trigger was trivial: re-run the job. The
in-process read was **structurally absent** — the failing subsystem is a daemon spawned with
`stdio: "ignore"`, so an import failure, a bind error, a permissions refusal and a slow machine all
arrive as the identical parent-side sentence, *did not publish a live descriptor*. With that half
missing, a plausible mechanism was proposed, an instruction to reproduce on a clean state root went
out, and two readers were told to hold — and the reproduction could not have settled it either,
because it would have reproduced the sentence rather than the cause.

What actually moved it was reading the code paths and finding the accusation impossible, plus one
detail nobody had to run anything to see: the assertions passed the failing command's stderr as
their assert message, so the *diagnostic already contained* the in-process read the harness
otherwise lacked.

> **A re-trigger tells you whether. Only a read tells you why.** When you have one and not the
> other, say which you have — otherwise a green re-run gets recorded as an explanation, and the
> instrument gap that made the question hard survives to cost the next investigation too.

That last clause is the practical part. The gap closes silently the moment the leg goes green: with
the symptom gone, nobody funds the instrument, and the next failure through that same seam starts
from the same blindness. Log the instrument defect as its own item **while the symptom is still
live**, or it will not be logged at all.

Related: [[knowledge/epistemics/a-smoothed-metric-hides-the-transient-and-invents-its-echo]]
(the same platform, the same week — an instrument structurally unable to show the thing it was
trusted to show). Instrument craft for the platform:
. The defect record
.
