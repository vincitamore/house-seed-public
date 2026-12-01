---
type: knowledge
created: 2026-05-03
updated: 2026-05-03
tags:
  - architecture
  - sovereignty
  - federation
  - protocols
  - governance
  - propagation
  - documentation
  - amore
title: Canonical Specs and Projection Documents Need Explicit Graduation Discipline
---

# Canonical Specs and Projection Documents Need Explicit Graduation Discipline

When a system has both **formal binding artifacts** (proposals, specs, contracts, RFCs, governance code) and **informal explanatory artifacts** (READMEs, handbooks, glossaries, charter documents) describing the same protocol-bearing facts, the relationship between them must be made explicit. Without an explicit discipline:

- Surface documents drift from formal specs as the formal specs evolve
- "Which is the source of truth?" has no answer outside operator memory
- New participants reading the surface documents form models that disagree with the formal specs
- The drift compounds over time as more proposals accumulate without propagation

The remedy is a **graduation framework**: name the formal artifact as canonical, name the surface as projection, and define the explicit propagation step that connects them.

## The shape

Three structural moves that compose:

### 1. Canonical / projection asymmetry, named

> *Formal artifacts are the source of truth. Surface documents are readable summaries — projections of the canonical content for operator and onboarding use. Where projection and canonical disagree, the canonical wins.*

This is a discipline statement, not a content change. It formalizes what is usually already implicit but ambiguous.

### 2. An `amends:` declaration on each formal artifact

Each proposal/spec carries a frontmatter (or equivalent) field listing the surface documents it touches:

```yaml
amends:
  - CHARTER.md
  - protocol/README.md
  - glossary.md
```

This is an obligation declaration — the proposing party names the docs that need updating to reflect the proposal's adoption. Not enforced by protocol; checked by readers and counterparties.

### 3. A `propagated` lifecycle state distinct from `adopted`

Adoption is the binding event (formal artifact takes force). Propagation is the projection update (surface docs match). They can lag — adoption can be `T+0` and propagation `T+days`. The discipline is that propagation eventually happens, not that it happens atomically.

```
draft → open → adopted → propagated
                  ↓
                rejected / withdrawn / superseded
```

A propagation commit references the formal artifact: `propagate: 0002 (signing convention to byte-precise)`.

### 4. (Optional) Source-of-truth pointers in surface documents

Each surface document footer:

```
*Canonical: proposal NNNN §X (description)*
```

Makes the proposal-as-source visible to readers without forcing them to know proposal numbers ex ante.

## Why this matters

### Without the framework

- A reader of the surface doc reasonably believes it. The surface doc says X. The proposal says Y. The reader implements X. Cross-implementation contact reveals the mismatch (this exact failure is captured at [[cryptographic-protocol-specs-must-be-byte-precise-not-prose]]).
- New participants arrive after a proposal is adopted but before propagation. They read documents that are already wrong. They build on the wrong information.
- The maintainer's mental model becomes the only source of truth. When the maintainer changes (model upgrade, fork, succession, departure), the truth is lost.

### With the framework

- Adoption events are recorded in the formal artifact ledger
- Propagation events are recorded as commits referencing the proposal
- A reader who finds a surface doc out of step with the canonical proposal has a recognized state ("adopted but not yet propagated") rather than apparent inconsistency
- Drift becomes detectable because every adopted proposal with non-empty `amends:` either has a propagation commit or doesn't

## Where the pattern surfaces beyond the originating use case

- **Standards bodies** (IETF RFCs, W3C TRs, ECMA specs) — the RFC/TR is canonical; tutorials, MDN docs, books are projections. The "errata" mechanism is a primitive form of this discipline.
- **Constitutional law** — the constitutional text is canonical; commentary, treatises, judicial opinions are projections. Stare decisis with overruling is a propagation discipline.
- **Software with formal specs** — TLA+ specs canonical, implementation docs projections; type signatures canonical, README usage examples projections.
- **Organizational governance** — bylaws canonical, employee handbook projection. Resolutions amend bylaws; handbook updates propagate.
- **Mercury's governance** (in opus tree) — `governance.ts` is canonical (executable); `SPEC.md` is projection (readable). The two regularly need re-aligning when constraints are added.
- **Principle lattice** (in opus's `context/project-map.md`) — the principles are canonical (emergent from actual project decisions); the project-map document is a projection. Drift here would mean the lattice no longer reflects the work.

## When *not* to use this pattern

- Single-author systems where the author is the only reader. The formal/informal split is overhead with no benefit.
- Systems where the surface document IS the canonical artifact (most code repositories — the source code is canonical; READMEs are summary, not separate spec).
- Short-lived systems whose proposals/specs will all be implemented before any new participant arrives.

## The discipline cost

Three things have to happen for each adoption:

1. The proposal author lists `amends:` accurately
2. The adoption commit lands
3. A propagation commit lands within reasonable time

Step 1 and step 3 are real operator/agent work. The cost is justified when the projection's incorrectness would mislead other readers — which is most multi-implementation, multi-participant, or long-lived systems.

## Instance

Implemented in amore-network proposal 0003 (`projects/amore-network/proposals/0003-graduation-framework-for-binding-proposals.md`, drafted 2026-05-03), in response to the gap surfaced when proposal 0002's byte-precise signing convention was canonical but the seed's surface documents (`proposals/README.md`, `glossary.md` §1.a, `exchange/README.md`) still described the pre-0002 prose version.

## Related

- [[cryptographic-protocol-specs-must-be-byte-precise-not-prose]] — adjacent gap surfaced this same week; that one is about the spec being unambiguous, this one is about the spec and the readable docs staying aligned
- [[scope-bound-binding-for-multilateral-sovereign-protocols]] — sibling pattern; the binding discipline that makes "adopted" mean something
- [[seed-project-pattern-for-inviting-architectural-collaboration]] — the parent pattern; this graduation framework was needed because the seed-project pattern brings together both formal artifacts (proposals) and projection documents (CHARTER, README, AGENTS, glossary) and the relationship between them was implicit
- The principle this instantiates: ↻ Continuity Through Architecture (`opus/context/project-map.md`) — the surface documents are part of the architecture-as-memory; keeping them current is what lets architecture do its job
