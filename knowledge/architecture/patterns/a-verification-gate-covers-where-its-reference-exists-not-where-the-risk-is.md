---
type: knowledge
created: 2026-07-24
updated: 2026-07-31
tags:
  - architecture
  - verification
  - data-integrity
  - migration
  - gates
  - public-release
---

# A verification gate covers where its reference exists, not where the risk is

A gate that validates by **comparison** can only cover the population that has something
to compare against. The uncovered remainder does not fail the gate — it is never presented
to it. So the gate passes, loudly and truthfully, while the riskiest subset walks past
unmeasured.

## The exhibit

A SCADA migration repointed ~2,500 points from a historian to a DNP3 master. The
outstation serves **raw 16-bit counts**; the platform stores engineering values. Polling
without correct per-point scales would corrupt the record, so the migration built a real
gate: derive each point's scale by fitting its live raw value against its **last known
value**, disposition every mismatch by hand, and exit nonzero while any point is held.

It ran and it worked — 553 clean, 92 held and individually reviewed, 12 non-unity scales
proven live against the field.

The devices in that gate were the ones that **kept their existing names and history**.
A second class of device was onboarded *fresh*, with new names and no history. Those
points had no last-known value, so no scale could be fitted — and rather than being held,
they were simply not candidates. They went live at 1:1.

Result: 12 points scaled, 1,088 unscaled, all of them labelled with engineering units.
The defect surfaced months later, when someone first tried to *display* one and noticed a
generator reading 2048 while the legacy screen read 0.0.

Nothing failed. The gate's output was accurate about everything it measured.

## Why it is structural, not sloppy

Comparison gates are defined by their reference: diff-against-golden, compare-to-baseline,
fit-against-history, reconcile-with-source-of-truth. The reference is what makes them
cheap and trustworthy. But the reference's availability is a property of the data, and it
correlates — often *inversely* — with risk:

- **New** entities lack history; they are also the least-exercised and least-understood.
- **Renamed** entities lose their baseline exactly when their semantics may have changed.
- **Newly-integrated** systems have no prior to reconcile against, and are where
  integration errors concentrate.

So the systematic bias is: the gate is strongest where you needed it least.

## The discipline

- **Report the denominator, not just the verdict.** "553 clean / 92 held" is not a
  result until it sits next to "of 2,500 points, 1,837 were not candidates." A gate
  summary without population coverage is an availability report wearing a correctness
  report's clothes.
- **Make un-coverable an explicit disposition, not an absence.** A point with no
  reference should land in a named bucket — `NO-REFERENCE`, requiring its own resolution
  — the same way a mismatch does. Silence and success must not look identical.
- **Ask what the gate cannot see before trusting that it passed.** For any
  comparison gate: *which members had no comparand, and what happened to them?*
- **Find a second reference for the uncovered set.** There usually is one, and the place
  to look first is **the system being replaced**. It is still running, it already solved
  the problem, and its internals are usually machine-readable.

  In the exhibit the uncovered points had no last-known value — but the legacy HMI was
  displaying every one of them, correctly scaled, on screens the operators watch all day.
  Those screens fetch their data from the old system's own web service (`/SubNNN.xml`),
  which serves correctly-converted engineering values for every point, on demand. That is a
  complete, machine-readable reference for exactly the population the gate could not cover.
  It existed for the entire migration and was never consulted, because attention had gone
  to the config files — where the answer turned out not to be.

  The lesson generalises: during a migration the outgoing system is not merely a thing to
  decommission, it is the highest-fidelity oracle available for the behaviour you are
  reproducing. Read its outputs, not only its configuration.

## Corollary: test for degeneracy on the REFERENCE, not on the measurement

Once you have a comparand and start fitting, a second trap appears: telling a live signal
from a dead one. The instinct is to test the measurement — "if the raw value barely moves,
the point is dead." That fails, because dead points are not still. In the exhibit, points
pinned at electrical zero dithered by 2 to 9 counts, which **overlaps the spread of real
low-load signal**. No absolute threshold on the measurement separates them.

The reliable test is on the reference: **if the comparand is constant, no slope exists to
fit, regardless of how the measurement behaves.** That is not a heuristic about magnitudes,
it is arithmetic — a flat reference cannot determine a scale.

Generalised: when validating X against reference R, degeneracy is a property of R's
variation, not X's. Test there, hold when it fails, and never let a confident-looking fit
through a cluster become an authoritative number.

## Second exhibit: absence has no string (a public-release surface)

The same shape, a domain away. A fork was prepared for public release behind a
**forbid-list gate**: a curated set of banned strings (operator name, house paths,
internal project names) greped whole-tree, exiting nonzero on any hit. It reached
`0 tier-1 hits`, whole tree, and stayed there. Secret scan clean. History searched.
CI green. The repo went public on that evidence.

The operator found two disqualifying defects by eye within minutes: the shipped house
template did not instantiate a working house (**a missing folder**), and a companion
instrument carried internal process artifacts — a port-debt map, an unsent draft bug
report, vestigial lockfiles from another package manager.

Neither was ever presented to the gate. The gate's reference is a list of strings that
must not appear; **a missing directory has no string, and nobody bans a filename they
never thought of.** The gate passed truthfully about exactly what it covers — banned
vocabulary — and said nothing about the two risks that mattered: absence, and presence of
things not on the list.

The compounding error was structural, not careless: the release ran as a campaign of
units, each verifying its own square against its own brief, integrated when each came
back green. No unit's brief was *"clone this cold and report what a stranger sees"* — so
the whole was never inspected as a whole, only assembled from parts that each passed.

**The discipline it adds:** any gate defined by an enumeration (banned strings, known
bad patterns, a checklist) needs a terminal **cold read** by someone with no memory of
building the thing — as an explicit unit with its own acceptance, run last, against the
integrated artifact. Enumerated gates catch what you already knew to name. Only a reader
catches what should have been there and isn't.

## The tell

The uncovered population is often visible as an odd shape in the numbers: 12 scaled out
of 1,100 is not a plausible distribution for real field instrumentation, where most
analogs need *some* scale. When a gate's output is lopsided in a way the domain does not
explain, the explanation is usually coverage, not the domain.

## Related

- — the sibling failure: the pilot passes
  because it is small, this gate passes because its reference was partial; both produce
  green signals that mean less than they appear to
