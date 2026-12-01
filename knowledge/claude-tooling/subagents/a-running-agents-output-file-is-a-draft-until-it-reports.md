---
type: knowledge
created: 2026-08-27
updated: 2026-08-27
tags:
  - subagents
  - orchestration
  - epistemics
  - measurement
  - gotcha
---

# A running agent's output file is a draft until the agent reports — and a draft is indistinguishable from a result

An agent writing a deliverable to disk produces a file that **looks finished at every
moment of its construction**. It has a title, headings, a summary table, populated
rows. Nothing in it says "still being written." Read it early and you get numbers with
all the surface properties of measurement and none of the warrant.

## The lived case (2026-08-27)

An agent was dispatched to write a WCAG audit to a site's accessibility-audit file.
The file appeared, so it was read: an executive summary stating **22 findings — 3 blocker / 9 major / 10
minor**, plus a fully populated remediation table. That was recorded in a task file
and shipped in two commit messages.

The agent then completed and reported **24 findings — 7 blocker / 9 major / 8 minor**.
Between the read and the report it had re-verified its own claims, caught an internal
miscount, and added three findings from a deeper pass. Every number published from the
early read was wrong.

The corrections were not cosmetic:

- Three **contrast failures were promoted from minor to blocker**, including a 2.68:1
  pair carrying *gas safety* information — recorded from the draft as a minor
  placeholder-text issue.
- Error non-association became a blocker in its own right.
- A whole major finding (`lang="es"` never set on hand-translated content) did not
  exist in the draft.

The severity distribution inverted while the file kept looking authoritative.

## Why it is deceptive rather than merely wrong

Ordinary staleness announces itself — a missing file, a partial line, a truncated
table. An agent's deliverable does none of that, because the agent writes whole
sections at a time and revises them in place. The document is *coherent* at every
intermediate state. Coherence is what we normally use as the tell, so the tell is gone.

The same shape as [[../../epistemics/a-success-shaped-failure-needs-its-probe-before-first-use]]:
the artifact wears the shape of success throughout, so the usual heuristic passes on a
state that has not earned it.

## The other direction: a revision can silently DROP items

The section above is about reading too early. Same day, the same report exhibited the
opposite hazard, and it is the more dangerous one because the final artifact looks
*better*.

The draft carried a finding `M7 — form error-message text fails 4.5:1 (3.82:1)` and a
finding `M8 — footer legal-bar text fails 4.5:1 (4.07:1)`. The agent then revised,
re-verified its own claims, caught an internal miscount, added three findings from a
deeper pass, and reported a cleaner, better-numbered final set. **Both of those
contrast findings are absent from the final report.** Grepping it for `footer-legal`
and for `4.07` returns zero hits.

They were not wrong. Two sibling units and the integrator independently re-measured
them at 3.82:1 and 4.05:1, both real failures. They simply did not survive a
renumbering.

The final report also asserted that dark mode passes. A unit that checked rather than
trusting that line found two dark-mode pairs at 3.29:1 and 3.13:1.

**Why this is worse than reading a draft.** A draft read gives you numbers that later
change, and the change is visible when the agent reports. A dropped finding produces
no signal at all. The final document is internally consistent, better verified, and
shorter, and every quality heuristic reads it as an improvement. Nothing anywhere says
"two items used to be here."

Rules, in addition to those below:

- **Diff the draft against the final when you have read both.** Not for the numbers you
  already re-derived, but for *items that vanished*. `grep` the final for a distinctive
  token from each draft item you remember.
- **Treat an enumerated finding list as a floor, never a ceiling.** Brief downstream
  work to sweep the whole surface rather than to close the enumerated items. Three
  independent units converged on failures the enumeration had lost; a campaign scoped
  strictly to "close findings 1-24" would have shipped believing it was done.
- **A count that goes DOWN across a revision deserves the same scrutiny as one that goes
  up.** Fewer findings after re-verification is the expected shape of honest work, which
  is exactly what makes it good cover for loss.

## Rules

1. **The completion notification is the only signal that the file is done.** Not the
   file's existence, not its apparent completeness, not a watcher firing on its
   creation. Waiting on `[ -f <path> ]` answers "did it start writing," never "did it
   finish."
2. **If you must look early, label it.** Reading a partial deliverable to decide
   whether to keep waiting is fine. Copying a number out of it into a task file, a
   commit message, or a reply is not — those are permanent and they lose the caveat.
3. **When it reports, re-derive the load-bearing numbers from the finished file.** Do
   not trust the agent's own summary either — it is a claim like any other. Count the
   table rows. In this case a row-by-row count confirmed the agent's final figures and
   contradicted an earlier grep of the same file that had missed two rows whose
   severity cell carried trailing prose (`Major*`, `Minor (as a code finding…)`).
4. **The same hazard runs the other way**: do not *write* to a file a running agent
   owns. Concurrent writes to a file an agent is rewriting will be clobbered or will
   clobber. Name file ownership explicitly in the dispatch brief, and treat the owned
   paths as off-limits until the agent reports.

Corollary for tooling: anything that automates migration or rewriting of a shared file
must not assume single-writer. See
[[../../architecture/patterns/agent-authored-disciplines-should-be-structural-not-vigilance-dependent]].
