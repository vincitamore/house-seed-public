---
type: knowledge
created: 2026-08-27
updated: 2026-08-27
tags:
  - delegation
  - agents
  - verification
  - risk
  - practices
---

# Do not delegate transcription of authoritative values out of a degraded source

There is a class of work that looks mechanical, is trivially dispatchable, and should never
go to an agent: **reading authoritative numbers out of a source the machine cannot read
cleanly, and republishing them as fact.**

Rate tables from a scanned ordinance. Dosages from a photographed label. Figures from a
faxed financial statement. Legal citations from a bad photocopy. Measurements from a
scanned drawing.

## Why this class specifically

Most delegation risk is bounded by verification: dispatch, read the report, check the gates,
catch the error. Three properties defeat that here, and they have to hold together:

1. **The output is plausible.** An OCR error produces `$0.0847` where the ordinance says
   `$0.0347`. It is a well-formed rate. It sits correctly in the column. Nothing about it
   looks wrong, and no schema, type-check, or lint will ever object.
2. **Verification requires the same degraded read.** Checking the work means going back to
   the same unreadable scan. A second agent reading it is not an independent check; it is a
   correlated one, and two agents can agree on the same misread.
3. **The consequence lands on someone outside the loop.** A resident is billed at the wrong
   rate. A patient takes the wrong dose. The person harmed is not the person who could have
   caught it, and they usually cannot tell that anything went wrong.

Remove any one and it is ordinary delegable work. Together they make it a category where an
agent's confidence is exactly as high on the wrong answer as on the right one.

## The exhibit (2026-08-27)

An accessibility remediation found that a public body's published rate ordinances are
**image-only scans with zero extractable text**, and the rates page renders only a
"Download PDF" link. A resident using a screen reader cannot read the rates by any
route. The obvious fix is to put the rates in HTML.

The obvious fix requires transcribing rate values out of the scans. It was **not
dispatched**. It was filed as a task with the transcription marked as requiring human
verification against the ordinances, alongside a prior policy question about whether the
ordinance PDF remains the publication of record.

The accessibility failure is real and the deadline is fixed. Shipping wrong rates to fix it
would be worse than the failure.

## The rule

**An agent may find, inventory, triage, and estimate this work. It may not perform it.**
Those are cleanly separable, and the finding half is genuinely valuable: the same unit that
was told not to touch the values produced a full 157-file inventory, a cost triage, an
obligation ranking, and an 8-to-12-day estimate.

Where it must be automated, the automation has to make errors **loud rather than silent**:
require two independent extraction methods and refuse on disagreement, surface confidence
per field rather than per document, and keep a human on the diff. That is a different
project from "have an agent read the PDF."

## The tell

Ask what happens if the agent is confidently wrong, and **who finds out**. If the answer is
"nobody, until it reaches a third party," the work is in this class regardless of how
mechanical it looks. Related: [[knowledge/epistemics/a-green-gate-proves-what-it-measures-not-what-it-claims]]
— here there is no gate to be green, which is worse.
