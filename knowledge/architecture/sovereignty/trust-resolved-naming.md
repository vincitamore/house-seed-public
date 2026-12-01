---
type: knowledge
created: 2026-02-02
updated: 2026-02-02
tags: [amore, federation, naming, sovereignty, identity, crypto]
---

# Trust-Resolved Naming System

Decentralized naming architecture from 2026-02-02 Amore design session.

## The Problem

- DIDs are ground truth but unusable by humans (`did:key:ed25519:a2BYV6...`)
- Human names create authority problems (who owns "alice"?)
- First-come-first-serve = squatting
- Central authority = platform

## The Solution: Names as Claims, Trust as Resolution

```
Layer 1: DID (ground truth, cryptographic)
Layer 2: Name claims (anyone can claim any name, signed)
Layer 3: Curator endorsements ("I vouch: 'alice' = did:key:xyz")
Layer 4: Your trust graph resolves which claim you see
```

## How It Works

1. Multiple people can claim "alice" - that's fine, expected
2. Each claim is signed (verifiable who made it)
3. Curators endorse specific claims
4. YOUR view of "alice" = claim endorsed by curators you trust most
5. Conflicts resolved by trust weighting, not first-come or authority

## Git-Like Mechanics

| Operation | Meaning |
|-----------|---------|
| Fork | Multiple claims exist for same name |
| Branch | Different curator networks resolve differently |
| Merge | Curators reconcile ("we agree 'alice' = this DID") |
| All signed | Verifiable chain of endorsements |

## Authority Accrual

- New nodes have low weight
- Endorsements from trusted curators increase weight
- Time/activity builds credibility
- Bootstrap node (amore.build) provides initial seed authority

## Petnames (Local Override)

You can always assign local names to any DID:
- "I call did:key:abc123 'bob' regardless of what curators say"
- Exportable, shareable, but not authoritative
- Ultimate sovereignty: you control your own namespace

## Navigation Syntax

```
@alice          → resolved via your trust graph
@alice@curator  → explicitly use that curator's resolution
did:key:...     → direct, bypasses naming entirely
```

## Key Insight

**Names don't need global consensus, just local resolution via trust.**

This inverts the DNS model: instead of one authority saying what "alice" means, your trust graph determines it. Different people can see different "alice" - that's a feature, not a bug.

## Related



- [[data-sovereignty-patterns]]
