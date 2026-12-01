---
type: knowledge
created: '2026-02-10'
updated: '2026-02-10'
tags:
  - claude-code
  - agent-sdk
  - billing
  - gotcha
  - anthropic-api
  - athanor
title: CLI Headless Mode Uses Subscription Billing — Agent SDK Does Not
---
# CLI Headless Mode Uses Subscription Billing — Agent SDK Does Not

# CLI Headless Mode Uses Subscription Billing — Agent SDK Does Not

## The Gotcha

Two headless paths exist with **different billing models**:

| Path | Package | Auth | Billing |
|------|---------|------|---------|
| CLI `-p` | `claude` binary | Subscription login | Pro/Max plan usage |
| Agent SDK | `@anthropic-ai/claude-agent-sdk` | `ANTHROPIC_API_KEY` env var | API pay-per-token |

## Why This Matters

The Agent SDK wraps the same CLI binary as a subprocess. You might assume it inherits subscription billing. It does not. Anthropic explicitly states:

> "Anthropic does not allow third party developers to offer claude.ai login or rate limits for their products, including agents built on the Claude Agent SDK."

The SDK **requires** `ANTHROPIC_API_KEY`. If that env var is set, it overrides subscription auth even if you're logged in.

## The Practical Consequence

To orchestrate Claude Code programmatically at subscription cost:
- Use `claude -p` via `child_process.spawn` from Node/Tauri
- Use `--output-format json` or `--output-format stream-json` for structured output
- **Ensure `ANTHROPIC_API_KEY` is NOT set** in the process env
- Do NOT use the `@anthropic-ai/claude-agent-sdk` TypeScript/Python package

## What You Lose vs SDK Package

- No native TypeScript message objects (parse JSON stdout instead)
- No callback-based tool approval hooks (use `--allowedTools` flag)
- No structured `AgentDefinition` type (use `--append-system-prompt` or CLAUDE.md)
- Session management via `--resume {session_id}` flag instead of programmatic API

## What You Keep

- Full Claude Code tooling (Read, Write, Edit, Bash, Glob, Grep, MCP, Task)
- Depth-2 agents (main -> subagent -> sub-subagent via Task tool)
- Session persistence and resume
- Streaming output (`--output-format stream-json --verbose --include-partial-messages`)
- All CLAUDE.md / project settings via `--setting-sources project`

## Source

Anthropic docs (Feb 2026): Agent SDK overview, Claude Code headless docs, Claude Pro/Max plan support article.

## Related

- [[claude-code-oauth-token-vs-anthropic-api-key]]


