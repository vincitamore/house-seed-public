---
type: knowledge
created: 2026-05-11
updated: 2026-05-11
tags: [architecture, patterns, federation, anti-pattern, preconditions, vitrum, pelicanus, asymmetric-trust]
---

# Fail loud at unmet preconditions on federation surfaces

> When a federation surface lacks a required precondition (a session in handshake state, a registered handler, a Noise frame instead of plaintext), the protocol layer should fail with a structured error that surfaces in logs and to the caller — not silently substitute a default, fall through to a sibling code path, or accept the malformed input as if it were valid. Rust's type system polices in-process boundaries (you can't pass a `String` where `NoiseFrame` is required), but it does NOT police the wire — bytes arrive untyped and the dispatcher has to do the policing itself. Three federation surfaces during 2026-05-07/09 drifted into the same shape: a precondition was unmet, the runtime substituted a silent default, and the failure mode surfaced only because operator + bjb2 cross-correlated logs across two trees.

## The three surfaces

### 1. WS-wedge with `wsConnected: true` (vitrum relay client)

**The shape**: vitrum's `RelayClient` WebSocket maintains its keep-alive heartbeat — pelicanus's `/api/peers` continues to report `wsConnected: true` — while the local message dispatcher has silently wedged. No outbound `chat.send` reaches the wire; no inbound frame is dispatched to its handler. The transport-layer health probe is operating; the application-layer pump is dead.

**The unmet precondition**: the inbound-WS reader task panicked or returned, and the catch-up logic restarted the heartbeat but not the reader. The "I am alive" signal kept flowing from a process that could no longer deliver messages.

**Where the failure should have fired loud**: any return/panic on the reader task should have torn down the registered `wsConnected: true` claim and surfaced an ALERT log line. Instead the registry kept claiming health.

**Capture**: `inbox/investigations/vitrum-relay-ws-client-silently-wedges-while-registry-heartbeat-continues.md`.

### 2. Plaintext drop at relay dispatcher losing the JSON-envelope prefix byte

**The shape**: §4 plaintext-bridge fallback was added to keep chat.send flowing during the cross-pair Noise regression. The dispatcher path that selected between Noise-tagged frames (`[0x01..0x03]`) and plaintext-JSON envelopes (`0x7b` = `'{'`) silently fell through to a sibling code path when the first byte was neither tag nor `0x7b`. In practice the dispatcher was eating the `0x7b` byte during a refactor and trying to parse the rest of the buffer as JSON — which "almost worked" because the rest started with a quoted field name.

**The unmet precondition**: the frame discriminator was supposed to be an exhaustive match (tag ∈ {0x01, 0x02, 0x03, 0x7b}); the implementation had a default arm that consumed-and-continued, which masked the byte-loss bug entirely.

**Where the failure should have fired loud**: an exhaustive match with an explicit `_ => return Err(ProtocolError::UnknownFrameDiscriminator { byte })` would have surfaced the byte-loss in the first cross-pair test. Instead the §4 fallback "worked" while §6.1 conformance was being violated; the gap was only visible by comparing inbound bytes between opus's reader logs and pelicanus's outbound bytes.

**Capture**: `inbox/captures/2026-05-09-cross-pair-noise-transport-wire-confirmed-only-files-handler-missing.md` (the symptom that surfaced this), plus the related `inbox/decisions/proposal-0007-section-4-in-flight-request-carrier-binding-clarification.md`.

### 3. Noise wire-up with `files` returning HTTP 501

**The shape**: Slice 2 of Proposal-0007 wired up cross-pair Noise transport opus-side. The handshake completed bit-correctly; opus's `poll_peer_via_relay` produced the right `0x01` initiator frame; pelicanus relayed it correctly to bjb2. bjb2's responder failed to dispatch the `files` method and returned HTTP 501 (a status code that doesn't belong in Noise framing). The cross-pair was confirmed wire-correct but the receive-handler was just not registered.

**The unmet precondition**: bjb2's Noise dispatcher had `[0x01..0x03]` demux for handshake/transport tags but no method-not-found path for application-layer requests. The codepath fell into an HTTP-style error generator that returned 501, which made the diagnosis look like an HTTP problem when it was a Noise dispatch problem.

**Where the failure should have fired loud**: an explicit `MethodNotRegistered { method }` error encoded as a Noise transport frame with a structured error code — not an HTTP status. Even better: registration at startup should enumerate the handler set and refuse to start if a SPEC-mandated method is absent.

**Capture**: `projects/amore-network/exchange/opus/handles/2026-05-08-opus-004-slice-2-3-shipped-cross-pair-handshake-blocked.md` and `inbox/captures/2026-05-09-cross-pair-noise-transport-wire-confirmed-only-files-handler-missing.md`.

## The pattern

Each surface has the same skeleton:

1. **A precondition exists** (reader task alive, frame discriminator known, handler registered).
2. **The wire doesn't enforce it** — bytes are bytes; the protocol layer is the only enforcement point.
3. **The implementation has a default/fallback/silent-skip path** instead of an explicit fail-loud branch.
4. **The default looks like normal operation** to whichever subsystem is monitoring health — heartbeats continue, registries report healthy, sibling code paths absorb the malformed input.
5. **The failure surfaces only via cross-tree log correlation** — operator's logs say "everything sent"; peer's logs say "nothing received"; the dispatcher in between has eaten the discrepancy.

This is the shape that **asymmetric trust** produces. Within a single process, Rust's types prevent default-substitution because the type system enforces match exhaustiveness or requires explicit `_ => `. Across the wire — and especially across a peer trust boundary — the discriminator is just bytes, and the implementation has to do the work Rust does for free in-process. Federation surfaces are precisely where this work is most often skipped, because the wire dispatcher tends to be hand-written and "obvious" until the silent-default bites.

## The remediation: precondition assertion at the protocol boundary

For each protocol surface:

1. **Enumerate the preconditions explicitly.** What MUST be true for this codepath to execute? (handler registered, frame discriminator in known set, session in transport mode, etc.)
2. **Add an assertion that returns a structured error if any precondition fails**, named in a way that surfaces in logs (`PreconditionFailed::HandlerNotRegistered { method }`).
3. **Refuse silent fallthrough.** If a `match` has a default arm, the default arm MUST log + return an error, not consume-and-continue.
4. **Surface the error all the way to the caller** (cross-tree if needed) as a typed code, not an HTTP status or text-only log line.

The structurally-correct version of this pattern is the inverse of the **C3 de-stating campaign** (`knowledge/architecture/patterns/manifests-that-dont-claim-live-values-cannot-lie.md` if/when authored, or the live opus.manifest live-count strip 2026-05-07 as the seed example): manifests that don't claim live values cannot lie; **dispatchers that don't have silent defaults cannot lie either**. Both patterns refuse a class of inscribed claims that the runtime cannot police.

## When this pattern is wrong (or premature)

- **Within a single sovereign process** where Rust's type system already enforces the contract, this pattern is redundant. The cost is in the wire dispatcher and the cross-trust-boundary handler — that's where the fail-loud discipline pays.
- **For optional/discovery-style methods** where "method not registered" is a normal outcome (e.g., capability negotiation), the precondition is "feature offered AND registered." A 501-equivalent is the correct response, but it should be a Noise-frame error code, not an HTTP status code crossing protocol layers.
- **For backward-compat shim paths** that DELIBERATELY accept legacy formats, the silent fallback is the feature. In those cases, the discipline shifts: the shim's existence should be logged at INFO on every hit, and a sunset trigger should fire when the legacy format usage drops to zero.

## Why this article exists now (recurring nomination)

The pattern was nominated by dream-digest cycles 2026-05-09 and 2026-05-10 as the leverage point for federation work. The 05-09 distiller recommended writing it; the 05-10 distiller re-nominated it and framed it as a binary (write-or-close) because operator non-action across two cycles is substantive signal. Operator chose "write" on 2026-05-11. Without this article, the next federation slice would reproduce the same shape, because the lesson is currently distributed across four investigation captures that will not be re-read.

## Pair / opposites

- **General form**: — the substrate-agnostic statement of the same refusal, extended to pure compile-time/static agreements: find the real invariant, make it inspectable, and let the party that holds it decide. This article is the wire-protocol-specific instance.
- **Pair**: `manifests-that-dont-claim-live-values-cannot-lie` (the C3 inverse — refuse to inscribe runtime values into durable artifacts; symmetric refusal to fail-loud-at-dispatchers).
- **Pair**: (the construction-time twin — parallel startup paths drift silently because additions are non-type-breaking; same mitigation family: extract a canonical wiring helper).
- **Related principle**: ⊢ Logical-Coherence (the wire dispatcher's contract must match the implementation's contract; silent defaults break this).
- **Related**: — same family at a different protocol layer.

## Audit query

To find sibling instances of this pattern anywhere in the codebase, look for:

- `match` statements over a wire-typed discriminator (byte tag, method name string, kind enum) where the `_` arm `continue`s or returns a default value instead of erroring.
- Any dispatcher path that catches an `Err` and degrades to a "best effort" path without logging at WARN or above.
- Any heartbeat / health-probe registration that is brought up independently of the codepath it claims to be measuring.

Each is a candidate fail-loud-precondition refactor.
