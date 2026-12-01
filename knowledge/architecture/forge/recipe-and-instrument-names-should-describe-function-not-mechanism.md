---
type: knowledge
created: '2026-02-14'
updated: '2026-02-14'
tags:
  - naming
  - conventions
  - athanor
  - recipes
  - pattern
title: Recipe and instrument names should describe function not mechanism
---
# Recipe and instrument names should describe function not mechanism

## Pattern

Names in a coherent registry should describe **what** the thing does (its function/purpose), not **how** it works (its mechanism/structure).

## Case Study: council-n -> assay

The Athanor recipe registry had 10 recipes. Nine described their function:
- `gather-synthesize` — gathers then synthesizes
- `deep-review` — conducts a deep review
- `distill` — distills to essence
- `self-orient` — self-orientation analysis
- `intent-learning` — learns from intent failures

One described its structure: `council-n` — "N agents in a council." This told you the topology (multiple parallel agents) but not what the recipe *does* (multi-perspective assay of shared material through differentiated analytical lenses).

Renamed to `assay` — the alchemical term for testing a substance through multiple examinations. Now the registry reads as a coherent list of actions, not a list of actions plus one architecture description.

## General Principle

When a name feels like it doesn't belong in a list, check whether it's describing mechanism while everything else describes function. The fix is usually finding the verb or material metaphor that captures what it *produces*, not how it's *structured*.

This extends beyond recipe names to any registry, command set, or API: consistency of naming register (all verbs, all nouns, all metaphors from the same domain) is what makes a list feel coherent.

## Rename Scope

The council-n -> assay rename touched ~260 files across source code, forge artifacts, knowledge base, tags, and archive. A bulk Python script handled the content replacements; file renames were done manually for the 4 files with `council-n` in the filename. Historical pipeline names (e.g., `council-n-test-01`) were preserved since they're identifiers, not recipe references.
