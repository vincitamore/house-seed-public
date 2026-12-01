---
type: knowledge
created: '2026-09-18'
updated: '2026-09-18'
tags:
  - patterns
  - campaign-dispatch
  - contracts
  - rot-guards
  - auriga
  - ephemerides
---
# A gate that reads a marker nobody writes is un-greenable by construction

When a status check reads a marker file and reports "never" while it is absent, and no code path
writes that file, the gate is not strict — it is dead. It will report failure forever, the failure
will be read as "we have not run the pass yet," and the pass that would clear it does not exist.

**Exhibit.** ephemerides `eph status` (shipped 2026-08-06 by a five-unit parallel campaign) reads
`out/last-verify.json` for days-since-last-verification with a 45-day threshold. The unit that built
`status` documented the marker's accepted keys; the unit that built `pin --verify` never wrote it.
For six weeks the gate said `last verification pass: never — STALE`, which read as a backlog item,
until a session tried to clear it and found there was nothing to run. Fixed in `9757978`.

**Mechanism.** A shared contract between parallel units has two sides, and the dispatch assigned
only one. The reader's unit discharged its brief (it reads any of three key names — thoughtful
about a writer it assumed existed). The writer's unit had a brief that never named the marker. Both
gates passed; the seam between them belonged to nobody. This is the parallel-dispatch form of the
↻ vice: derived state that only vigilance keeps true.

**Rule.** For every file, socket, env var or table one unit *reads*, the campaign manifest names
the unit that *writes* it — or names the same unit for both sides. A reader with no listed writer
is a manifest defect, caught at planning, not at the six-week mark. The cheap test at integration:
**exercise the gate to green once before closing the campaign.** A rot guard that has never been
observed passing has not been verified to be a guard; "fails when absent" is the trivial half.

**Riders.**
- The reader accepting several key aliases is a tell, not a virtue: it means the contract was never
  settled with a counterparty.
- A `--help` that mints (the sibling defect found the same minute) is the same family — a verb whose
  bare invocation is the destructive one needs its usage path tested, not assumed.

Related: [[knowledge/architecture/patterns/agent-authored-disciplines-should-be-structural-not-vigilance-dependent]] ·
[[skill://auriga]] (campaign manifests) · §4 pin gotchas.
