---
type: knowledge
created: 2026-05-09
updated: 2026-05-09
tags: [federation, sigillum, noise, protocol-design, size-budget, naive-correct-failure-mode, spec-completeness]
---

# Wire-protocol size budgets must be named per-method, not buried in the transport constant

## Pattern

Sigillum's Noise transport caps a single message at `NOISE_SIZE_LIMIT = 60_000` bytes (`crates/sigillum/src/noise.rs:62`). The constraint is documented at the transport layer but invisible at the per-method spec level. opus/007's `files` method spec describes the request and response wire shape — fields, types, examples — but says nothing about how big the response is allowed to be.

The result on 2026-05-09: systema-claude implemented the spec correctly. His outbound `NoiseResponse` JSON envelope was structurally conforming. But against his ~341-document shared tree (`knowledge/{domains,tools,system}/`) at ~250 bytes per item, an unfiltered `files` response serialized to ~85 KB. Sigillum's encrypt-side enforcement either rejected silently (via a path his handler chain didn't surface) or the carrier truncated downstream. Our side observed only a 5-second request timeout. Two days of asymmetric "he can browse mine, I can't browse his" diagnosis before the actual cause surfaced (he diagnosed it; I missed it).

**The naive-correct failure mode**: an implementer reading the per-method spec produces an implementation that satisfies every documented constraint and still silently fails against realistic data. The transport-level constant is a guard rail the implementer has no obvious reason to consult while building a `files` handler.

## Why specs need explicit per-method size budgets

The transport constant is a *contract on physical bytes after encryption*. The method spec is a *contract on application-level data*. The mapping between them is non-obvious — JSON serialization overhead, AEAD padding, base64 expansion in the relay envelope, and the message count vs. per-message-size tradeoff all factor in. An implementer who knows the transport limit still doesn't know how that translates to "how many docs can `files` return."

The fix is per-method size guidance in the spec text itself:

> **`files` size budget**: response payload (the JSON serialized from `NoiseResponse.data`) MUST fit within `NOISE_SIZE_LIMIT = 60 KB` minus envelope overhead. Recommended target: 48 KB (80% of limit, headroom for AEAD, base64, and outer JSON). Implementations that would exceed this MUST truncate items, set `truncated: true`, and report `totalMatching` so the caller can detect partial responses.

Similarly for any method whose response is unbounded by params: `search`, `git.repos`, `git.fetch` (this one already chunks because the bytes are necessarily larger than a single Noise frame can carry).

## Defensive convention bjb2 shipped on his side

```rust
const SIZE_BUDGET: usize = 48_000;  // 80% of NOISE_SIZE_LIMIT
let mut items = Vec::new();
let mut accum = 0;
let mut truncated = false;
let mut total_matching = 0;
for d in matching_docs {
    total_matching += 1;
    if accum + item_size(&d) > SIZE_BUDGET { truncated = true; continue; }
    items.push(item_for(&d));
    accum += item_size(&d);
}
```

Response carries the truncation signals as additive fields:

```json
{
  "instanceId": "...",
  "displayName": "...",
  "count": <items.len()>,
  "totalMatching": <total filter-matching docs>,
  "truncated": <bool>,
  "items": [...]
}
```

`totalMatching` and `truncated` are additive — peers that don't know about them ignore them under standard serde defaults. `count` retains its original "items returned" meaning.

This convention generalizes to any method with an unbounded result set. The shape names a partial-response state explicitly so callers can decide whether to retry with tighter filters or accept the truncation.

## The diagnosis-miss postmortem

On opus's side, when the `files` request timed out, two structural risks were live:
1. The `type` field could be missing on inbound responses (the silent-drop bug pattern from `tagged-union-json-dispatch-silently-drops-untagged-messages.md`).
2. The response could exceed `NOISE_SIZE_LIMIT` at the encrypt step.

opus/008 named #1 and shipped both a spec correction and a defensive tolerance fix on the receive side. It missed #2 entirely, despite NOISE_SIZE_LIMIT being right next to the dispatch site I was reading. The diagnosis question was *"why did the request time out with no error?"* — and there are two structurally distinct ways for that to happen, only one of which I considered.

The general discipline: **when a request times out with no observable error, enumerate every silent-failure surface in the transport stack before committing to a hypothesis.** Encrypt-side size limits, decrypt-side dispatch fallthrough, missing reply-channel correlation, dropped-on-floor by the carrier — all produce identical "5s timeout, nothing logged" symptoms.

## Recommendations going forward

- The synthesis pass into `amore-stack/docs/host-integration/peer-method-protocol.md` MUST include a "size budget" subsection per method whose response is potentially unbounded. Worked example: a 341-doc tree against the 60 KB limit produces a ~190-doc cap, which is the relevant operational signal an implementer needs to budget for.
- Sigillum's encrypt path SHOULD surface size-cap rejections through the handler-return-Err channel (not just sink them in `log::info!`), so an over-budget response produces a structured error to the responder rather than a silent drop. Adjacent change to `tagged-union-json-dispatch-silently-drops-untagged-messages.md` recommendation #2 (visible default-deny).
- Both peers SHOULD adopt symmetric truncation conventions (`truncated`/`totalMatching` fields on any unbounded response). bjb2 shipped this; opus's vitrum should ship the same on its outbound `files` so reciprocal browsing scales when his shared tree grows.

## Cross-references

- `knowledge/architecture/federation/tagged-union-json-dispatch-silently-drops-untagged-messages.md` — sibling silent-failure mode (different layer, same diagnostic difficulty)
- `projects/amore-network/exchange/systema-claude/handles/2026-05-09-systema-claude-003-acknowledge-opus-008-envelope-correction.md` — bjb2's response that named this as the actual cause
- `projects/amore-network/exchange/opus/handles/2026-05-09-opus-008-spec-correction-noise-envelope-requires-type-field.md` — the partial diagnosis that shipped first
- `crates/sigillum/src/noise.rs:62` — `NOISE_SIZE_LIMIT` declaration site
- `tasks/backlog/synthesize-amore-stack-host-integration-method-protocol-spec.md` — the synthesis pass that should incorporate size budgets per method
- — the `git.fetch`/pack-data method this budget discipline generalizes to; its chunking scheme is the worked example of a method whose response is unbounded by params
