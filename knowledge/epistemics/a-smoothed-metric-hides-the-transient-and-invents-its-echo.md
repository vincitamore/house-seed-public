---
type: knowledge
created: 2026-08-21
updated: 2026-08-21
tags: [instruments, measurement, epistemics, verification, performance, smoothing, transients]
---

# A smoothed metric hides the transient and invents its echo

An averaged or exponentially-smoothed statistic cannot report an event shorter than
its own time constant. That much is obvious once stated. What is not obvious — and
what makes smoothing worse than merely blind — is that the distortion runs in **both
directions at once**: the smoothed signal *suppresses* the real event and *fabricates*
a train of smaller ones that never happened.

Both halves were exhibited by one instrument on one afternoon.

## The exhibit

Hunting stutter in a game level, three frame-time signals were available:

| Signal | On a single 547 ms stall |
|---|---|
| `ui_imgui.GetIO().Framerate` (moving average) | reported a **33 ms maximum** — the freeze was *invisible* |
| engine `dtReal` (smoothed) | decayed 98 → 60 ms over **4 seconds**: **~40 "hitches"** logged for one event |
| engine `dtRaw` (per-frame wall clock) | one 547 ms frame, neighbours normal |

The first signal licensed "the level is smooth" while the level froze for half a
second at every set piece. The second, adopted as the fix for the first, produced a
tidy exponential ramp that reads exactly like *chronic mild stutter* — a completely
different diagnosis pointing at a completely different cause. Only the third says
what happened.

## Why the fabricated echo is the dangerous half

A hidden event leaves the investigator with no signal, and no signal eventually
prompts a better instrument. A **fabricated** event leaves them with a rich, plausible,
internally-consistent signal that supports a confident wrong conclusion. The decay
curve even has the shape of a real phenomenon (thermal throttling, a leak, a warm-up),
so it invites causal stories rather than suspicion.

The tell is the **shape**, not the magnitude: *real transients are spiky and
uncorrelated; a monotone decay from a peak is the fingerprint of a filter relaxing,
not of a system misbehaving.* A run of "hitches" whose magnitudes descend smoothly in
time order is one event seen through a low-pass filter.

## The rule

> Before trusting a metric to detect a transient, establish that its **time constant
> is shorter than the event's duration** — and prefer the rawest available signal for
> detection, keeping the smoothed one only for trend. When a metric's documentation
> does not state whether it is smoothed, assume it is, and probe with a known
> injected transient.

The probe is cheap and decisive: cause a stall of known length, and check whether the
instrument reports one event of roughly that size. An instrument that returns a
*different count* of events has failed, even when the total magnitude looks right.

## Riders

- **Aggregation for reporting is not aggregation for detection.** An average frame
  time is the correct headline and the wrong alarm. Keep both; never let the headline
  serve as the gate.
- **The instrument's own defect is the easiest to miss**, because it is the thing you
  are looking *through* rather than *at* — the same structure as
  [[a-capability-measured-through-a-harness-measures-the-harness-too]]. Here it was
  found only because the data's *shape* was wrong, not its values.
- This is the temporal case of
  [[../architecture/patterns/a-checker-must-dominate-the-checked-on-the-axis-it-checks]]:
  the axis is time resolution, and a filter with a 4-second tail cannot dominate a
  500 ms event.
- A smoothed gate is a **success-shaped failure** in the sense of
  [[a-success-shaped-failure-needs-its-probe-before-first-use]] — it returns a number,
  the number is in range, and the defect is present.
