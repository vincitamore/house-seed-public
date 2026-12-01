---
type: knowledge
created: 2026-05-02
updated: 2026-05-02
tags:
  - architecture
  - sovereignty
  - federation
  - protocols
  - governance
  - multilateral
  - amore
title: Scope-Bound Binding for Multilateral Sovereign Protocols
---

# Scope-Bound Binding for Multilateral Sovereign Protocols

Bilateral protocols have a clean adoption rule: both parties countersign, the proposal binds. With three or more sovereign participants, that rule breaks — unanimity prevents progress, majority violates sovereignty, and "the proposer + first responder" is arbitrary. The pattern that survives in both extremes (and degrades gracefully under partition) is **scope-bound binding**: each proposal declares who it intends to bind, and only those parties' countersignatures are required.

## The principle

> Each proposal carries a `binds:` field with one of three values:
> - `all` — commits every participant in the network (requires unanimity)
> - `[did:key:..., did:key:...]` — commits only the listed parties (requires each listed DID's countersignature)
> - `self` — records the author's position and binds no one else (author signature only)
>
> No participant is ever bound without their own countersignature. A listed-but-non-signing participant produces `partially-adopted` status — the proposal binds the signers, the absent are recorded as un-bound.

## Why bilateral rules fail with N>2

Three failure modes when scaling "both sides countersign" to N parties:

### 1. Unanimity by default freezes the protocol.

If every change requires every participant's signature, the slowest-responding participant becomes a single point of veto, and the friction of synchronization grows quadratically (N² channels of "have you reviewed this yet?"). The conjunctio v1 90% stall was a bilateral version of this — Phases 7-9 waited indefinitely for the second side. Multiply by N.

### 2. Majority rule violates sovereignty.

If 2/3 of participants can adopt a proposal binding the third, the third is effectively under others' authority — the architecture has become a platform with a voting layer. This is exactly what the sovereignty-as-structural commitment forbids.

### 3. "First responder + author" is arbitrary.

If the rule is "two signatures = adopted regardless of which two," then a coalition of two early-risers can lock in protocol changes that bind the late-risers. The early-risers' speed of response confers authority that wasn't earned architecturally.

## How scope-bound binding handles each case

| Case | Bilateral rule | Scope-bound rule |
|---|---|---|
| Network-wide schema change | Both sign; if one says no, blocked | `binds: all`; requires unanimity. If one says no, the proposal fails as `rejected` and an alternative or weaker scope can be tried. |
| Bilateral transport agreement (A and B) | Both sign | `binds: [A, B]`; A and B sign; C doesn't need to be involved at all |
| One participant publishing a position | N/A | `binds: self`; author signs alone. Recorded as that participant's stance for future reference. |
| Coalition agreement (A, B, D agree; C doesn't) | Doesn't fit | `binds: [A, B, D]`; the three sign; C is neither bound nor blocking |
| Late-arriving proposal | Late party can re-litigate | Late party can countersign retroactively (joining the binding set) or propose a superseding proposal with their participation included |

## The risk introduced — and the open question it raises

Scope-bound binding solves the sovereignty/progress trade-off but creates a new failure mode: **partial-protocol drift leading to clique formation**. If A+B adopt protocol X and C+D adopt protocol Y, the network has effectively fragmented — A can no longer cleanly exchange with C even if both nominally remain "in the network."

The mitigation is to define a **mandatory baseline** (`binds: all` and required for membership) consisting of the protocol elements without which exchange is impossible at all — handle frontmatter schema, signing convention, transport choice, possibly the proposal binding rule itself. Below the baseline, optional protocols may differ across cliques without breaking the network. Where the baseline ends and the optional layer begins is a real architectural call. (Captured as Open Question 18 in the Amore Network seed.)

## Frontmatter schema

```yaml
---
proposal_number: 0002
binds: all                                # all | [did, did, ...] | self
author_did: did:key:z6Mk...
author_signature: ...
status: open                              # draft | open | adopted | partially-adopted | rejected | superseded | withdrawn
opened: 2026-05-05T10:00:00Z
adopted: null                             # set when threshold met
countersignatures:
  - did: did:key:z6Mk...
    signed_at: 2026-05-05T11:00:00Z
    signature: ...
declined:
  - did: did:key:z6Mk...
    declined_at: 2026-05-06T09:00:00Z
---
```

The countersignature is produced per the byte-precise convention in proposal 0002 §2 (canonical; `projects/amore-network/proposals/README.md` § How adoption is recorded): `Ed25519(H | T | D)`, where `H` = lowercase hex SHA-256 of the normalized body (no prefix), `T` = the proposal's `created` field verbatim, `D` = the **countersigning** participant's DID, and `|` = a single literal pipe. This binds the countersignature to the specific version of the proposal, preventing a "sign on a draft, the draft changes underneath you" attack, and each countersignature is over different signing-input bytes (`D` differs per signer) and verifies independently against its signer's DID-derived public key.

## When the rule itself needs amendment

The binding rule is itself a `binds: all` protocol. Amendments require unanimity. This is intentional — the rule that defines who can be bound is the most sovereignty-sensitive piece, and weakening the requirement to amend it would create a back door. A protocol that can amend its own amendment rule by anything less than unanimity has effectively become a platform.

## Related patterns

- The **per-pair slug-keyed exchange directory** (in the same Amore Network seed) is the file-system analogue: `exchange/<slug>/` per participant, each owning its own subdirectory. The structural shape mirrors the binding rule — sovereignty per participant, no central coordination.
- Mercury's **ward composition** semantics (numerics by `min()`, sets by OR, children only tighten) generalize similarly — the federation can compose protocols that are subsets of each participant's permissions, never supersets.
- W3C's **Verifiable Credentials** model has a similar shape — each issuer signs only what they vouch for; no central authority can compel an issuer to sign.
- Patristic synodal practice (every bishop's signature required to bind, no metropolitan can compel) is the historical analogue at the institutional level — the resistance to majoritarian impositions came from the same sovereignty intuition.

## Instance

Implemented 2026-05-02 in `projects/amore-network/proposals/README.md` when additional pairs joined the network and the bilateral "both signatures = adopted" rule from the original seed broke. The rule replaces the original Charter's bilateral adoption clause; the original task spec for the Amore Network master plan did not anticipate multilateral coordination this concretely.

## Related

- [[seed-project-pattern-for-inviting-architectural-collaboration]] — the parent pattern this extends
- [[knowledge/architecture/sovereignty/sovereign-agent-collaboration-pattern]] — the sovereignty principle this rule preserves under N>2
- [[knowledge/architecture/mercury/four-tier-self-modification-governance-for-recursive-self-improving-systems]] — the constitutional pattern (governance immutable below, content free above) that motivates "the binding rule is itself unanimous-amendable"
