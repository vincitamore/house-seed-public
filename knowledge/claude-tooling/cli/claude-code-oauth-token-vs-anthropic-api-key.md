---
type: knowledge
created: '2026-02-07'
updated: '2026-02-07'
tags:
  - claude-code
  - anthropic-api
  - auth
  - gotcha
title: Claude Code OAuth Token vs Anthropic API Key
---
# Claude Code OAuth Token vs Anthropic API Key

# Claude Code OAuth Token vs Anthropic API Key

## The Gotcha

Claude Code exposes `CLAUDE_CODE_OAUTH_TOKEN` (format: `sk-ant-oat01-...`) in its environment. This is **not** a raw API key. It cannot be used with the Anthropic SDK (`@anthropic-ai/sdk`) for direct API calls.

## Token Types

| Token | Format | Source | Use |
|-------|--------|--------|-----|
| API Key | `sk-ant-api...` | console.anthropic.com | Direct API calls via SDK |
| OAuth Token | `sk-ant-oat01-...` | Claude Code session | Internal Claude Code ↔ API auth |

## Environment Variables

In a Claude Code session:
- `ANTHROPIC_API_KEY` — present but **empty**
- `CLAUDE_CODE_OAUTH_TOKEN` — present, populated, but not usable for raw API
- `ANTHROPIC_BASE_URL` — `https://api.anthropic.com`

## Implication for Athanor

Building a custom agent harness requires a separate API key from console.anthropic.com with its own billing. Cannot piggyback on Claude Code's auth.

---
*Discovered 2026-02-07 while setting up Athanor research spikes*

## Related


- [[cli-headless-mode-uses-subscription-billing-agent-sdk-does-not]]

