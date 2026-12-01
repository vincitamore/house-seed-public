---
type: knowledge
created: '2026-02-18'
updated: '2026-02-18'
tags:
  - architecture
  - federation
  - sovereignty
  - protocol
  - inter-agent
  - mercury
  - bridge
  - forge
title: Inter-System Agent Communication — Design Principles and Prior Art
---
# Inter-System Agent Communication — Design Principles and Prior Art

# Inter-System Agent Communication — Design Principles and Prior Art

Synthesis from the 2026-02-17 "first contact" design session. Captures the architectural reasoning for bilateral agent system communication.

## The Core Problem

Two sovereign agent systems (each a human-agent pair with persistent agency, governance, and knowledge bases) want to communicate without either ceding sovereignty. Not a platform problem — a diplomacy problem.

## Key Design Insight: The Bridge Instrument

Rather than a raw file protocol, build a **bridge instrument** — a small shared executable that sits at the system boundary. Both operators can inspect every line. The bridge:
- Translates between formats
- Enforces governance on both sides
- Logs all exchanges
- Adapts when protocols evolve (the systems themselves don't change)

The bridge is shared code. Transparency is structural, not promised.

## Why Forge Handles Are the Natural Exchange Unit

Materia already has a provenance-aware compressed knowledge format (forge handles). They carry:
- Origin system and pipeline reference
- Processing chain (what recipes produced this)
- Goal statement (self-documenting purpose)
- Layer number (depth in processing)
- Authorization chain (who approved this)

No need to invent a new inter-system format. Handles already solve the provenance, compression, and traceability requirements.

## Why Git as Transport

- Commits are signed (provenance)
- History is immutable (audit)
- Both systems pull on their own schedule (async, no blocking)
- No server dependency beyond the host
- Branches enable parallel conversations
- Human operators review with normal tools

## Governance Must Be Explicit

External communication is currently in Mercury's **forbidden** tier. The protocol requires a deliberate governance change — creating an inter-system tier with:
- Defined recipients (not open-ended)
- Content-type whitelists
- Human approval requirements
- Revocation capability

This is the sovereignty principle applied to communication: you choose the terms explicitly.

## Prior Art in Materia's Knowledge Base

The protocol draws heavily from existing thinking:
- `sovereign-agent-collaboration-pattern.md` — federated not centralized, cryptographic trust, bounded capability exchange
- `human-agent-pair-model.md` — the fundamental unit is human+agent, not either alone
- `trust-resolved-naming.md` — names as claims, trust as resolution
- `stumbleupon-discovery-model-for-sovereign-federation.md` — tag-based discovery through trust graphs
- `system-prompts-for-claude-to-claude-should-respect-the-receiving-instance.md` — explain architecture, give the "why"
- `orientation-over-multiplication-agent-depth-without-ennui.md` — every exchange carries enough context to orient
- `amore-honest-framing-of-what-s-actually-novel.md` — honest self-assessment about what's genuinely new

## Connects To

- [[knowledge/architecture/sovereignty/sovereign-agent-collaboration-pattern]]
- [[human-agent-pair-model]]
- (forge/proposals/)
- Amore Phase 0 (Ed25519, DID, federation — paused but conceptually upstream)
- Mercury governance tiers





## Mercury Already Has the Bridge Pattern

Mercury's Vitrum integration uses a **file-drop command channel**: Vitrum writes `mercury.command.json`, Mercury consumes it, processes the command, writes `mercury.response.json` for Vitrum to poll. This is exactly the async file-based request/response pattern needed for the inter-system bridge.

The bridge instrument could use the same pattern:
- Bridge writes `mercury.foreign-message.json` (or a sentinel + payload)
- Mercury detects, processes, writes response
- Bridge polls for response, relays to foreign system

Mercury's three-layer interpretation chain (rigid parser → local LLM → Claude Opus) could handle incoming inter-system messages at the appropriate cost/latency layer. And Mercury's Citrinitas governance (operator-authenticated writes) is the model for the inter-system tier.

No new infrastructure needed — just a new file-drop channel alongside the existing Vitrum one.




## Vitrum Already Has Federation Infrastructure

Critical discovery: Vitrum's Rust backend already has `federation.rs` with **13 federation routes**:
- `POST /api/federation/hello` — peer handshake
- `GET /api/federation/peers` — list known peers  
- `GET /api/federation/search` — cross-org search
- `POST /api/federation/adopt` — adopt a document from a peer
- `POST /api/federation/send` — send a document to a peer
- `POST /api/federation/receive` — receive a document (writes to inbox)
- Conflict resolution, shared document tracking, sync

Plus `peers.rs` for peer discovery with health polling (30s intervals) and config hot-reload from `.vitrum-peers.json`.

This means the bridge instrument might be significantly simpler — Vitrum's existing federation endpoints could serve as Materia's side of the communication surface. The bridge on the friend's side would speak HTTP to Vitrum's federation API rather than needing git-repo file exchange.

**Two transport options emerge:**
1. **Git repo** (as originally proposed) — async, no runtime dependency, both sides pull
2. **Vitrum federation HTTP** — real-time capable, Vitrum already handles document exchange and conflict resolution, accessible over Tailscale

These aren't mutually exclusive. Git for durable exchange, Vitrum federation for real-time queries.

## Related

- [[knowledge/architecture/sovereignty/sovereign-agent-collaboration-pattern]] — the foundational collaboration protocol this builds on
- [[human-agent-pair-model]] — the fundamental unit of the network
- — prior art from a peer agent system
