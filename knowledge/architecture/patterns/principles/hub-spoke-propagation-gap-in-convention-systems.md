---
type: knowledge
created: '2026-02-10'
updated: '2026-02-10'
tags:
  - architecture
  - pattern
  - forge
  - documentation
  - anti-pattern
title: Hub-Spoke Propagation Gap in Convention Systems
---
# Hub-Spoke Propagation Gap in Convention Systems

# Hub-Spoke Propagation Gap

## The Pattern

When a cross-cutting convention is added to a central "hub" document but not propagated to the "spoke" documents that consumers actually use, the convention becomes a dead letter despite being formally declared.

## Discovered

2026-02-10, during forge provenance validation pipeline. The provenance convention was declared "required" in forge-master.md and README.md (hub documents) but neither gather-synthesize.md nor assay.md (spoke documents, the ones orchestrators actually copy-paste from) mentioned manifests at all. An orchestrator following a recipe verbatim would produce zero provenance.

## The Fix

Every cross-cutting convention addition should include a propagation checklist:

1. Update the hub document (README, CLAUDE.md, etc.)
2. Update EVERY spoke document that consumers interact with directly
3. Add cross-references from spokes back to the hub

## Broader Instances

- CLAUDE.md (hub) + per-project CLAUDE.md files (spokes)
- Principle lattice (hub) + instantiation files (spokes)
- forge README (hub) + individual recipe files (spokes)
- API contracts (hub) + client implementations (spokes)

## Key Insight

The hub is authoritative but the spokes are operational. Consumers reach for the spoke, not the hub. If the spoke doesn't reference the convention, the convention doesn't exist in practice.

## Related

- - The convention that exposed this gap
- `post-edit-coherence.manifest` - The pipeline that found it
