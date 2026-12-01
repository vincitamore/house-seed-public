---
type: knowledge
created: '2026-05-23'
updated: '2026-05-23'
tags:
  - testing
  - mocks
  - vendor-integration
  - fixtures
  - ffi
  - stele
  - discipline
  - practices
title: >-
  Mock-vendor fixtures must be deliberately pessimistic about what the real
  vendor returns — optimistic fixtures hide real-world surprises
---
# Mock-vendor fixtures must be deliberately pessimistic about what the real vendor returns — optimistic fixtures hide real-world surprises

> **A mock vendor adapter's job isn't to make tests pass — it's to *force the consumer to handle the worst the real vendor might return*. If the mock returns the format/shape/encoding the consumer expects, the test passes but the real call fails. The discipline: every mock fixture should embody at least one plausible-but-uncomfortable property the real vendor exhibits (unexpected format, wrong content-type, missing field, retry-needed status). Optimistic mocks ship green builds that fail in production.**

## The pattern that bit Stele Week-9

The Week-6 `MockVendorAdapter` for xAI Imagine in Stele was structured naively. Tests went like:

```rust
let mock = MockVendorAdapter::new("xai-imagine");
mock.put_fixture("test-model", "test prompt", vec![1, 2, 3, 4, 5]); // ← arbitrary bytes

// ... test exercises materialize + asserts the bytes round-trip ...
```

The mock returned whatever bytes the test handed it. Tests verified:

1. Materialize calls the adapter
2. Bytes land in CAS  
3. Cost-ledger entries get recorded
4. Retries fire on transient errors

What the mock **didn't** test:

5. The bytes might be a *different image format than the consumer expected*
6. The Content-Type might disagree with the bytes' magic
7. The vendor's payload might have legitimate but unexpected fields
8. The bytes might be valid in one decoder + invalid in another

So when the real xAI call landed in Week 9, the bake pipeline (which hard-coded PNG decode) hit `Invalid PNG signature` on a real JPEG. Every Week-6 mock test was green. Production was broken.

## The structural fix

The mock's fixtures must encode *real-vendor-shaped surprises* by construction. For Stele's xAI mock, the corrected discipline:

```rust
let mock = MockVendorAdapter::new("xai-imagine");

// Pessimistic fixture #1: real xAI returns JPEG, not PNG.
mock.put_fixture(
    "grok-imagine-image-quality",
    "test prompt",
    include_bytes!("../fixtures/real-xai-response-shape.jpg").to_vec(),
);

// Pessimistic fixture #2: real xAI sometimes returns near-key-color
// fringe pixels that need the chroma-key envelope test.
mock.put_fixture(
    "grok-imagine-image-quality",
    "second prompt",
    include_bytes!("../fixtures/hot-pink-fringe.jpg").to_vec(),
);
```

Tests now exercise the *failure modes the real vendor produces*, not the *happy path the developer imagined*. The format-detection fix would have been forced at mock-design time, not discovered at production time.

## Where optimistic mocks come from

The instinct toward optimistic mocks is the same instinct that produces 100% line coverage that misses real bugs: the developer writing the mock has a mental model of what the vendor should return, and reaches for the canonical/textbook case. Without external pressure (a real call, a different developer's mental model, a vendor-side surprise), the mock crystallizes the developer's assumptions.

The fix isn't more tests — it's *better fixtures*. Specifically:

| Optimistic mock | Pessimistic mock |
|---|---|
| Returns bytes the consumer asked for | Returns bytes the vendor *actually* returns |
| Returns 200 OK on the happy path | Returns 200 OK with subtly-shaped payload |
| Returns the canonical Content-Type | Returns the Content-Type that's documented but rarely thought about |
| Returns the field the consumer reads | Returns extra fields the consumer might collide with |
| Returns the encoding the language libs default to | Returns the encoding the vendor's billing department insisted on |

## How to source pessimistic fixtures

The cheapest path: **record one real vendor call, sanitize it, commit it as a fixture**. Stele's Week-9 path:

1. The `materialize_real_xai` test (`#[ignore]`-gated) makes a real call once.
2. The vendor's response bytes land in `.anvil/cas/` content-addressed.
3. Copy one of those blobs into `tests/fixtures/` (rename for clarity; strip any auth headers if relevant).
4. The mock now serves real-vendor bytes — including the JPEG format, the actual quality settings, the actual size distribution.

This is sometimes called "vendor capture" or "VCR-style testing" in other communities. The key discipline: the fixture is a *recording*, not a *fabrication*. The vendor's reality replaces the developer's mental model.

## Why this matters more than usual at the FFI boundary

Most testing-discipline principles are generally applicable but not life-or-death. This one is sharper at FFI / vendor-API boundaries because:

1. **The cost of a real call is high** (money, rate limits, auth state). You can't lean on real calls as the default test mode.
2. **The vendor's behavior changes without notice.** A vendor that returned PNG yesterday might return JPEG today; your mocks won't notice.
3. **The consumer code path is often a single funnel** (one `decode_image` function, one `parse_response` parser). A single missed assumption breaks every dependent feature.
4. **The failure mode is delayed.** Vendor behavior surprises don't manifest at compile time, deploy time, or even first-request time in some cases. They land when the specific real-vendor edge case happens to fire.

The combination — expensive real tests + drifting vendor behavior + funnel-shaped consumer code + delayed failure — makes optimistic mocks especially toxic. The pessimism discipline is the cheapest insurance.

## When to apply this principle

Whenever you build:

- A vendor adapter (HTTP API, RPC client, SDK wrapper)
- A protocol parser (binary format, text format, hybrid)
- A streaming consumer (websocket, server-sent events, message queue)
- A file-format ingester (image, audio, video, archive)
- An LLM completion handler (response shape varies wildly across providers + model versions)
- Any other component that consumes bytes/messages from a system you don't control

For any of those, ask before shipping the mock: **what's the most uncomfortable real-world property of this vendor that my mock currently hides?** If you can answer, embed that property in the mock. If you can't answer, do one real call + record what happened + use that as the fixture.

## Cross-links

- `projects/stele/crates/stele_anvil/src/vendor/mock.rs` — Stele's current mock (still optimistic in v0)
- `projects/stele/crates/stele_anvil/tests/incremental_build_under_one_second.rs` — Week 6 test that exercised the mock + passed despite the latent format bug
- `projects/stele/games/glyph_assets/tests/materialize_real_xai.rs` — Week 9 real-vendor test that surfaced the bug
- `knowledge/dev-gotchas/image-pipelines-consuming-vendor-fetched-bytes-must-auto-detect-format-xai-imagine-returns-jpeg-with-image-jpeg-content-type-not-png.md` — the specific gotcha this principle would have prevented
- The "VCR-style testing" pattern from the Ruby ecosystem; `nock` in JS; `responses` in Python — all variants of "record real responses, replay as fixtures"
- — sibling testing/porting-discipline article from the same Stele session
- — same shape in a different domain: a partial result (a happy-path mock; a reader-mode extraction with an empty body) resembles success closely enough to be mistaken for the whole, until checked against what the real source actually returns
