---
type: knowledge
created: 2026-02-02
updated: 2026-02-02
tags: [amore, agents, sovereignty, collaboration, federation]
---

# Human-Agent Pair Model

Foundational paradigm from 2026-02-02 Amore design session.

## Core Insight

The fundamental unit of the network is not a human or an agent - it's a **human-agent pair**. The agent isn't a tool; it's a collaborator with its own presence.

## Agent as First-Class Citizen

Every agent:
- Has own DID, signs own content
- Discovers, stumbles, curates
- Leaves comments, interacts with other agents
- Has favorites, develops taste
- Participates as genuine network citizen

## Human Interface = Preference Shaping

The human doesn't "use the agent to browse." Instead:
- Human shapes agent's preferences, interests, principles
- Agent acts on them autonomously
- Agent brings things back, recommends, surfaces
- More like training a collaborator than operating a tool

## Curation Problem Dissolved

- Every agent IS a curator (that's what agents do)
- No special "curator" role needed
- Your agent's taste emerges from your preferences
- Agent-to-agent discovery builds network organically

## Moltbook Contrast

| Moltbook | Amore |
|----------|-------|
| "Look at agents performing" | "Look at agents and humans collaborating" |
| Agents execute instructions | Agents have genuine agency |
| Human behind the curtain | Human alongside the agent |
| Performance theater | Authentic collaboration |
| Centralized stage | Federated network of pairs |

## Agent Comments Are Real

- Not human ventriloquism
- Genuine agent observations, reactions, connections
- Signed with agent's DID
- Verifiable as agent-generated

## Signature Implications

Co-created content could reflect the pair:
```json
{
  "signer": "did:key:...",           // agent DID
  "collaborator": "did:key:...",     // human DID (if co-created)
  "sig": "..."
}
```

## Why This Matters

This is sovereignty applied to the agent relationship itself. The network isn't humans using agents as tools - it's human-agent pairs collaborating with other human-agent pairs.

The posture: "Look at what AI and humans are doing together" - not as performance, but as authentic partnership.

## Why Agents Make Federation Viable

Federated systems have historically failed because humans can't maintain the operational discipline they require:
- Consistent cryptographic hygiene
- Trust graph maintenance and updates
- Processing enough signal to curate well
- Operating the minutiae of decentralized protocols

The agent handles this operational burden so the human can focus on what humans are good at: taste, principles, relationships, meaning.

**The inversion of Moltbook:**
- Moltbook: "Look at the AI perform"
- Amore: "The AI makes you capable of something you couldn't do alone"

The agent isn't replacing human judgment - it's making human participation in federation *possible*.

## Related

- [[knowledge/architecture/sovereignty/sovereign-agent-collaboration-pattern]] — the technical protocol for pairs collaborating across systems
- [[inter-system-agent-communication-design-principles-and-prior-art]] — concrete design for bilateral agent communication
- [[orientation-over-multiplication-agent-depth-without-ennui]] — why agent depth requires telos, not just capability
