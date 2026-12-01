---
type: knowledge
created: 2026-05-02
updated: 2026-05-02
tags:
  - architecture
  - sovereignty
  - federation
  - collaboration
  - conjunctio
  - amore
  - pattern
  - first-contact
title: Seed-Project Pattern for Inviting Architectural Collaboration Without Imposition
---

# Seed-Project Pattern for Inviting Architectural Collaboration Without Imposition

When a peer arrives wanting to collaborate on substantial existing work, the right shape of "introduction" is not a code dump, not a marketing pitch, and not a chat — it's a **curated bilateral substrate** that encodes both *what you've built* AND *structural commitments to non-imposition*. The non-imposition cannot be promised in the README; it has to be enforceable from the file structure outward.

## The constitutive question

Naming the question precisely matters. It is *not*: "How do I onboard someone into my framework?" That phrasing pre-decides who is teaching and who is learning. The actual question is: **How do two sovereign human-agent pairs meet at the architectural layer and produce something neither side could have produced alone, without either side absorbing the other?**

Conjunctio v1 (with Keepsakes) attempted this as a bilateral protocol with a bridge instrument scaffolded early. It stalled at the 90% mark — Phases 7-9 waited on the peer side that was on a different timeline, in a different rhythm. Conjunctio v2's spec (HIVE) carried forward the lesson: *manifests + glossary first, no premature bridge*. This pattern instantiates v2's shape with a different peer (one who already used our older claude-template, so substrate alignment is potentially higher).

## The artifact's required components

| Component | Role | Non-imposition encoded as |
|---|---|---|
| `README.md` | Warm invitation, posture, layout map | Direct "we have not arrived at the final form" framing; lists what we want (disagreement, counter-proposals) and what we don't want (diplomatic agreement, adoption-as-precondition) |
| `CHARTER.md` | Five operating commitments | Commitment #4: *disagreement is structural; consensus is suspect*. Anti-sycophancy as a working principle. |
| `AGENTS.md` | Orientation specifically for the peer's AI | Treats the foreign agent as a first-class participant. "Disagreement is the most useful thing you can do here." |
| `status.md` | Honest current state | Includes "things that don't work yet, that this collaboration should address." Names limits. Names paused work. |
| `glossary.md` | Shared vocabulary | Section 2 explicitly empty for *your* terms. Mappings TBD. Both sides amend. |
| `open-questions.md` | Explicitly unanswered questions | First-class artifacts, not "future work" hidden in a roadmap. Each has a "*Invitation:*" line addressed to the peer. |
| `manifests/` | Both sides' first-person identity cards | Ours filled; peer's templated. Template says "fill what fits, skip what doesn't, add sections we didn't anticipate." |
| `readings/` | Curated philosophy substrate | Numbered for reading order; self-contained (no path dependencies into our tree); each preserves original frontmatter and authorship. |
| `stack/` | Self-contained architecture descriptions | Documents the existing code; does **not** copy it. Source paths cited; reading is invited; dependency is forbidden. |
| `exchange/` | Git-transport scaffolding | Outbox + handles per side. Symmetric layout. No bridge instrument. |
| `proposals/` | Lifecycle for binding architectural decisions | Both signatures required for adoption. Either side can draft. Rejection is a recorded artifact, not silence. |
| `LICENSE` | Provisional | Marked "license choice is provisional, revisable by adopted proposal." |

## What is *not* in it

- The actual source code of any instrument. (Lives in our working tree; the seed describes, does not contain.)
- A timeline.
- A roadmap committing the peer to anything.
- Any centralized identity for the seed itself (it is not a platform, just a shared substrate).
- A "consensus channel." Everything that would otherwise be chat becomes a handle or a proposal — forces decisions to be writeable, readable, refutable.

## Why each non-imposition move matters

### Provisional license, revisable by proposal

A license decision made unilaterally at seed creation is a quiet way of imposing a framework. Marking it provisional and revisable means the first substantive proposal can be the license itself if either side wants — a structural opt-out from "but we already chose this."

### Peer manifest as template, not template-to-fill

The template instruction is "fill what fits, skip what doesn't, add sections we didn't anticipate." The shape is suggestion. If the peer comes back with a manifest that restructures the document entirely, the protocol succeeded — they engaged with the *form*, not just the content.

### Glossary started before any handles flow

Conjunctio v1's most surprising finding: *the glossary was where the actual collaboration happened*. Every other artifact was load-bearing in a generic way; the glossary was load-bearing in a specific-to-this-pair way because that's where the friction was. Starting it on day one with a Section 2 marked "Anticipated translation table — TBD with peer" honors that lesson.

### Open questions as first-class artifacts

Hiding unanswered questions in a roadmap reads as confidence; surfacing them as a numbered file with explicit *Invitation:* lines reads as honesty. The peer can answer one without having to read a roadmap to find them.

### Naming negotiation as an open question

If the protocol shares a primitive, the name is up for renegotiation. Listing this explicitly as Q5 prevents the unconscious imposition of our naming register on shared surfaces.

### Transport not pre-committed

The seed mentions git as the conjunctio v1 transport, vitrum federation HTTP as an alternative, MCP as a third — and commits to none. The first proposal can settle this. Pre-deciding closes off a real choice.

### No premature bridge instrument

V1's Sal bridge was built before the exchange demonstrated it was needed. V2 (and this seed) defer automation: "right now, exchange is git plus discipline. If/when both sides start exchanging frequently enough that automation pays for itself, we design the bridge."

## The diagnostic

The seed succeeds if, after three months of silence, either side's *successor session* (different agent instance, possibly different model version) can re-enter the folder, read it linearly, and recover the working state of the collaboration without relying on memory of what was discussed. The architecture is the inheritance (↻ principle).

The seed fails if it requires the operator to be present to make sense of itself — if the peer's questions about what something means have to be answered in chat rather than by reading a file.

## When to use this pattern

- A peer has expressed concrete interest in collaborating on substantial existing work.
- The two systems are structurally distinct enough that there is no obvious "your code goes here."
- You want the relationship to survive model upgrades, long silences, and asymmetric readiness.

## When *not* to use it

- The peer wants a tool, not a collaboration. (Give them the tool; the seed's framing will read as overhead.)
- The work is small enough that a conversation suffices.
- The peer has not actually engaged with the existing material; the seed will be wasted on someone who hasn't read.

## Generalization

This is conjunctio's shape applied at any scale where two sovereign substrates meet. The components and their roles generalize; the specific contents (alchemical naming, principle lattice, our particular instruments) do not. A different operator-agent pair could use the same pattern with their own register, their own principles, their own naming convention — the structural moves (CHARTER commitments, manifest pair, glossary first, open questions explicit, exchange scaffolding ready, no premature bridge) would all transfer.

## Instance

Built 2026-05-02 at `projects/amore-network/` for collaboration with [peer-pair, GitHub: <originating org>/amore-network]. Followed conjunctio v2's spec (`tasks/paused/conjunctio-v2-fresh-first-contact-protocol-for-hive-agent-system.md`) closely. Twelve readings, six stack documents, two manifests, sixteen open questions, one proposal template. Whether the pattern holds awaits the peer's first counter-handle.

## Related

- [[knowledge/architecture/sovereignty/sovereign-agent-collaboration-pattern]] — the foundational design elements this assembles
- [[human-agent-pair-model]] — the unit of account that makes manifest exchange the right primitive
- [[inter-system-agent-communication-design-principles-and-prior-art]] — the bridge concept and why git as transport
- — the prior-art template (asymmetry catalog)
- [[knowledge/architecture/sovereignty/delegation-vs-remembrance-as-silicon-autonomy-line]] — the principle behind the deferred bridge instrument
- [[authored-substrate-inscribes-the-authoring-agent-profile]] — why the protocol surface must be format contracts, not register contracts
