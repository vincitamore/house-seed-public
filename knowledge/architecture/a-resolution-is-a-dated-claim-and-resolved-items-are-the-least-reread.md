---
type: knowledge
created: 2026-09-08
updated: 2026-09-08
tags: [architecture, records, inbox-lifecycle, epistemics, maintenance, agora]
---

# A resolution is a dated claim, and resolved items are the least re-read

The house discipline is that an investigation resolves **in the same breath as the work that
resolves it**: flip the status, write one line of resolution, move it to `resolved/`. That is right,
and it has a failure mode nobody looks for, because the mechanism that makes it work is the same one
that hides the failure.

A resolution line is written at the moment of landing, and it therefore **freezes the state of
knowledge at that moment**. Then the item leaves the queue. Everything downstream — the orientation
counts, the triage sweeps, the "what is open" reads — is built to *stop showing it to you*. So a
sentence inside a resolution has the longest half-life and the least scrutiny of anything in the
tree, and it is stated with the authority of a closed matter.

## The exhibit

A defect landed with the resolution: *"Detection and recovery only — the CAUSE of the silence is not
fixed and is unknown."* True when written, and deliberately written, precisely so the landing would
not be read as more than it was.

**Within the hour another seat found the cause** by reading the vendored dependency's source. The
resolution was now the only place in the tree still asserting the cause was unknown — with a
terminal status on it, out of every open-items view, and phrased confidently because the author had
been careful to bound the claim.

Note the inversion: the *care* is what made it durable. A vague resolution would have aged
harmlessly. A precise negative claim — "this is not fixed and is not known" — is exactly the kind
that becomes false and keeps being quoted.

## The rule

**When a cause is identified, sweep the resolved items that asserted it was unknown.**

It is a narrow sweep and a cheap one — `grep` the terminal folder for the subject — and nobody does
it, because the whole point of resolving something is that you stop thinking about it. Add it to the
moment of discovery rather than to a periodic audit: *the turn that names a cause also amends every
record that said the cause was unnamed.*

Two supporting habits:

- **Amend in place, with the date and the finder.** The original claim stays visible above the
  amendment; a resolution rewritten to look prescient teaches nothing and destroys the exhibit of
  how the understanding actually moved.
- **A terminal status is about the WORK, never about the knowledge.** "Resolved" means the unit
  landed. It never means the file's claims are final, and a record that conflates the two will
  outlive everyone who could correct it.

## Border

Related to — that is about
drift between a record and the thing it describes; this is about a record that was accurate,
remained unchanged, and became wrong because the world learned something. Distinct from
: there the landing lends
unearned weight to the artifact, here the *resolution* lends it to a sentence about what nobody knew.
