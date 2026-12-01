---
type: knowledge
created: '2026-02-07'
updated: '2026-02-07'
tags:
  - anthropic-api
  - prompt-caching
  - cost-optimization
  - athanor
title: Anthropic Prompt Caching Mechanics and Pricing
---
# Anthropic Prompt Caching Mechanics and Pricing

## Key Mechanics (Feb 2026, from official docs)

### Cache Hierarchy
Cache prefixes created in order: `tools` → `system` → `messages`. Changes at any level invalidate that level and all subsequent levels.

### Minimum Cacheable Length
- **Opus 4.6 / Opus 4.5**: 4096 tokens minimum
- **Sonnet 4.5 / Opus 4.1 / Opus 4 / Sonnet 4**: 1024 tokens minimum
- **Haiku 4.5**: 4096 tokens minimum

Requests below the minimum are processed without caching even if `cache_control` is set.

### cache_control Placement
Place `cache_control: { type: "ephemeral" }` on the **last block** of each cacheable section. Up to 4 breakpoints per request.

### TTL Options
- Default: 5 minutes (refreshed on each use, no extra cost to refresh)
- Extended: 1 hour (`ttl: "1h"` in cache_control, costs 2x base input instead of 1.25x)
- 1hr blocks must appear before 5min blocks in the request

### Pricing (Opus 4.6)
| Type | Price/MTok | Multiplier |
|------|-----------|------------|
| Base input | $5.00 | 1.0x |
| Cache write (5min) | $6.25 | 1.25x base |
| Cache write (1hr) | $10.00 | 2.0x base |
| Cache read | $0.50 | 0.1x base |
| Output | $25.00 | — |

### 20-Block Lookback Window
The system checks for cache hits by working backwards from your explicit breakpoint, checking up to 20 blocks. If you have >20 content blocks before a breakpoint, you need additional breakpoints closer to early content.

### What Invalidates Cache
- Tool definition changes → invalidates everything
- Web search/citations toggle → invalidates system + messages
- Tool choice changes → invalidates messages only
- Thinking parameter changes → invalidates messages only
- Image changes → invalidates messages only

### Thinking Block Caching
- Thinking blocks cannot be explicitly cached with `cache_control`
- BUT they get cached alongside other content in subsequent tool-use turns
- When cached, thinking blocks DO count as input tokens when read
- Non-tool-result user content causes all previous thinking blocks to be stripped

### Usage Fields
```
total_input = cache_read_input_tokens + cache_creation_input_tokens + input_tokens
```
- `input_tokens` = tokens AFTER the last cache breakpoint (not total input)
- `cache_read_input_tokens` = tokens read from cache
- `cache_creation_input_tokens` = tokens written to cache

## Implications for Athanor

1. **System+tools below 4096 threshold**: Our ~900 token system+tools won't cache on Opus 4.6. Accept this for short agent conversations; caching engages naturally after a few turns as messages accumulate.

2. **Interactive session benefits most**: Long conversations with stable system prompt get 90% cost reduction on cached prefix after turn 1.

3. **Keep thinking params stable**: Changing thinking config mid-conversation invalidates message cache. Set `thinking: { type: "adaptive" }` once and don't change it.

4. **Tool definitions are cheapest to cache**: Tools cache independently of system/messages. Adding cache_control to last tool = cached tools across all turns.

5. **1hr TTL for agent pipelines**: If pipeline agents take >5min between spawns of same-role agents, consider 1hr TTL. Cost: 2x base vs 1.25x, but prevents cache misses.

## Related

- [[cli-headless-mode-uses-subscription-billing-agent-sdk-does-not]]

- [[claude-code-oauth-token-vs-anthropic-api-key]]
