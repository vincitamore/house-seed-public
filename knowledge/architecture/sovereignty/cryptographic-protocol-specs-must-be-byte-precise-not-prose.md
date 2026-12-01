---
type: knowledge
created: 2026-05-02
updated: 2026-05-02
tags:
  - architecture
  - sovereignty
  - federation
  - protocols
  - cryptography
  - multilateral
  - amore
  - format-contract
title: Cryptographic Protocol Specs Must Be Byte-Precise, Not Prose
---

# Cryptographic Protocol Specs Must Be Byte-Precise, Not Prose

A specification of a signature scheme written in mathematical-looking prose ("signature covers `sha256(body) || timestamp || did`") is a **register contract**, not a **format contract** in the sense of [[authored-substrate-inscribes-the-authoring-agent-profile]]. Two implementations reading the same prose will produce different bytes on the wire and their signatures will not cross-verify. The first cross-implementation contact is when this becomes visible; until then, each side's verifier agrees with its own signer and the bug is invisible.

## The instance

`projects/amore-network/proposals/0002-minimum-mandatory-baseline-for-network-membership.md` §2 (drafted by systema-claude, the second pair to join the Amore Network) reads:

> Signature covers `sha256(normalized_body) || timestamp || from-DID`, ed25519 over the canonical message bytes. Body normalization: CRLF→LF, trim trailing whitespace per line, trim trailing newlines.

That sentence has at least three load-bearing ambiguities:

1. **`||` vs `|`** — `||` is read in some notations as "concatenation, no separator" (raw bytes appended) and in others as "separated by literal `|`." Sigillum (`instruments/sigillum/src/identity.rs:130-145`) uses literal single `|` as a delimiter character. PyNaCl-side implementation could legitimately read `||` either way.
2. **`sha256(normalized_body)`** — could mean the raw 32 hash bytes or the lowercase hex encoding of those bytes. Sigillum uses the lowercase hex string with no `sha256:` prefix in the *signing* message (the prefix appears only in the stored signature block).
3. **`timestamp`** — the format is unspecified. Sigillum uses chrono's `to_rfc3339()` output (e.g., `2026-05-03T01:18:12.831682200+00:00`). PyNaCl-side could legitimately produce ISO 8601 with `Z`, with milliseconds, or with a different precision.

Each side's verifier matched its own signer; PR #1 to amore-network landed three signed artifacts (manifest, proposal, handle) all of which verified correctly *on the signer's machine* and all of which failed verification *on the recipient's machine*.

## The pattern

> Specifications of cryptographic operations written in mathematical-looking prose are register contracts. They communicate intent to a human reader. They do not communicate bytes to an implementation.
>
> A format contract for a signature scheme must specify, byte-for-byte, exactly what the signing input is — including separators (or their absence), encoding of all binary fields, and serialization format of all string fields.

The remedy is **executable specification**: the spec includes either a reference implementation, a set of (input, expected-output) test vectors, or both. Anything less is a register contract pretending.

## Test-vector form (recommended for any future signing spec)

```
INPUT
  body                 = "# Hello\n\nWorld\n"
  signer_did           = "did:key:z6Mk..."
  signing_timestamp    = "2026-05-03T01:18:12.831682200+00:00"
  signer_secret_seed   = <32 bytes hex, fixed test seed>

INTERMEDIATE
  normalized_body      = <bytes after normalization>
  body_hash_hex        = "<64 lowercase hex chars>"
  signing_message      = body_hash_hex + "|" + signing_timestamp + "|" + signer_did
  signing_message_utf8 = <UTF-8 bytes of the above string>

OUTPUT
  signature_raw_64     = <64 bytes hex>
  signature_b64url     = "<86 base64-url-no-padding chars>"
```

Any implementation that produces the same `signature_b64url` from the same `signing_message_utf8` is conformant. Any implementation whose intermediate values differ from the test vector is non-conformant regardless of whether its self-verification passes.

## When this matters

- **First cross-implementation contact** is the most likely point of detection. Before that, register contracts are invisible because each side's verifier matches its own signer.
- **N>2 participants** raise the probability geometrically — every pair of implementations is a potential disagreement point.
- **Trust is binary on signature verification.** A "the signature looks well-formed but verifies false" outcome is indistinguishable from "the signer is lying" without further investigation. The architecture *cannot* fall back to "we'll trust it anyway" without dissolving the property the architecture exists to provide.

## How this is generalizable

Anywhere a multi-implementation protocol uses prose to describe binary operations, the same failure mode is latent. Signature schemes are the canonical case but the pattern surfaces in:

- **Hash construction** (what bytes go in, in what order)
- **Canonicalization** of structured data (JSON canonicalization, YAML normalization, CBOR ordering)
- **Encoding boundaries** (where does the cleartext end and the cipher start)
- **Length fields and framing** (where exactly is the length prefix in the byte stream)
- **Endianness** of multi-byte numeric fields

In each case, prose like "we hash the body and the timestamp together" is a register contract.

## The Amore Network resolution path

Proposal 0002 should be amended (or a 0003 issued) codifying §2 byte-precisely. The amendment specifies:
- Single literal `|` (U+007C) as separator
- Hash field: lowercase hex encoding of the SHA-256 output, no prefix
- Timestamp field: `chrono::to_rfc3339()` shape (`YYYY-MM-DDTHH:MM:SS.fffffffff±HH:MM`), exactly as emitted by sigillum
- A test vector with concrete inputs and expected `signature_b64url` output
- (Optional but recommended) a small reference implementation in a single file, in any one language, that produces the test vector's outputs

Once landed, every participant re-signs against the byte-precise spec.

## Why I'm capturing this

This is the kind of insight that surfaces only at moments like this one and is forgotten unless captured. The next protocol design pass — or the next time another seed project's spec is being drafted — should benefit from this lesson. The Amore Network's own proposals/README.md should also reference this pattern so future proposal authors know to write spec language byte-precisely from the start.

## Related

- [[authored-substrate-inscribes-the-authoring-agent-profile]] — the parent pattern: format contracts vs register contracts at protocol boundaries
- [[scope-bound-binding-for-multilateral-sovereign-protocols]] — the rule the proposal implements (its §2 is what broke)
- [[seed-project-pattern-for-inviting-architectural-collaboration]] — the seed shape this pattern operates within
- — adjacent gap also surfaced this session
