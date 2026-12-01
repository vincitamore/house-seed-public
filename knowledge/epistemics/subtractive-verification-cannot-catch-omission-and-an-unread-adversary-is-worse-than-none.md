---
type: knowledge
created: 2026-08-06
updated: 2026-08-06
tags: [epistemics, verification, review, pipelines, adversarial, completeness, omission]
---

# Subtractive verification cannot catch omission, and an unread adversary is worse than none

Two failures with one root, both exhibited in a single session, both invisible from inside the loop
that produced them.

## The exhibit

A 22-agent pipeline produced six synthesis and adversarial artifacts for a high-stakes document.
The orchestrator read **two** of them — the evidence audit and the typography brief — built the
document, and shipped it believing it verified.

The evidence audit is **subtractive by construction**: it takes a claim set and removes what fails.
It caught three real overstatements and prevented a false claim from shipping. It worked perfectly,
and it was structurally incapable of noticing that the corpus's single most valuable asset was
absent from the claim set entirely.

The operator read the result and said, in effect, *this undersells what I actually do, and it makes
me wonder what else you missed.*

He was right. The unread `adv-completeness.md` — commissioned for exactly that question — was
holding: authored PyTorch training code (against a fit-matrix assertion of *"no PyTorch authorship
and no training code in the corpus"*), eight merged upstream pull requests (against an assertion of
*"approximately zero"*), an unsummed test total across fourteen projects, and a structural link
between two instruments that two separate survey agents had each seen half of.

## Failure one: subtractive verification is not completeness verification

**A pass that removes false claims and a pass that surfaces missing true ones are different
operations, and doing the first well produces a strong and entirely unearned feeling of rigor.**
Every claim that survived was verified. The document was *accurate*. It was also missing the best
thing in it.

The asymmetry that makes this durable:

- **Subtraction is self-announcing.** A false claim, once found, names itself and demands an edit.
- **Omission is silent by nature.** Nothing in the artifact points at what is not in the artifact.
  There is no error to trip over, no gate to go red. The only signal is someone who knows the
  territory saying "this feels thin."

So the two passes need **separate triggers**, not one "verification" step. Ask *"is every claim
here true?"* and then, as a distinct question with its own artifact, *"what is true and not here?"*

## Failure two: commissioning an adversary is not consuming it

**A pipeline output nobody reads is worse than one never commissioned**, because it converts a real
gap into a *believed-covered* gap. The orchestrator had correctly predicted the failure mode,
correctly designed an agent against it, and then reported coverage it had not obtained. The
commission itself became the evidence.

Note the selection bias in *which* artifacts got read: the two consumed both matched the
orchestrator's existing model of the task (check the claims, set the type). The four skipped were
the ones positioned to challenge the content and the framing. **Under time pressure, the artifacts
that confirm your model of the work are the ones that feel worth reading.**

## The disposition

- **Before shipping anything a pipeline informed, enumerate its outputs and mark each read or
  unread.** `ls` the output directory against what you actually opened. This is mechanical and
  takes seconds; it is the only reliable defense, because the failure is invisible from inside.
- **A completeness pass is a separate, mandatory, named step.** Not a nice-to-have after the audit.
  If it produced an artifact, it gets read *before* the deliverable is authored, not after it is
  questioned.
- **Read the artifact that challenges your framing first**, precisely because it is the one you will
  skip.
- **Treat "an expert said this feels thin" as a high-value signal, not an aesthetic complaint.**
  Someone with territory knowledge detecting absence is doing something no gate can do. Answer it
  by opening the completeness artifact, not by defending the document.

## The general shape

Gates, audits, linters, type checkers, and adversarial reviewers are overwhelmingly **subtractive**:
they constrain a proposed set. Almost nothing in a normal toolchain is **generative** about what the
set should have contained. That is why omission survives heavily-verified processes, and why the
strongest review signal available is a domain expert's sense that something is missing.


[[a-capability-measured-through-a-harness-measures-the-harness-too]].
