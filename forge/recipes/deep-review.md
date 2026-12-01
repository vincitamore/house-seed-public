---
type: forge
created: '2026-02-01'
tags: [forge, recipe, deep-review]
---

# Recipe: Deep Review

Multi-perspective code or system review. N analysts examine source material from different lenses, synthesizer identifies tensions between perspectives as primary insight.

**Athanor recipe:** `deep-review` — automated via `athanor_run`

## Topology

```
                    ┌── Analyst A (security)      ──┐
Sources ── [L0] ────┼── Analyst B (architecture)   ──┼── Synthesizer
                    └── Analyst C (completeness)   ──┘
```

- **Layer 0 (optional):** Gatherers — one per source file, extract structure for analysts
- **Layer 1:** Analysts — one per concern/lens, using `{concern}` placeholder
- **Layer 2:** Synthesizer — reconciles perspectives, focusing on tensions
- **Depth:** 3
- **Skip-layer:** Restrictive (analysts see overlapping material)

## When to Use

Same source material, different review lenses. The value is in what the lenses *disagree* about — a security reviewer says "lock it down," an architecture reviewer says "keep it open for extensibility." That tension IS the insight.

## Default Concerns

`security`, `architecture`, `completeness` — override via `concerns: {"1": ["your", "lenses"]}`

## Example

```bash
athanor_run({
  recipe: "deep-review",
  goal: "Review authentication system",
  sources: ["src/auth/"],
  concerns: {"1": ["security", "architecture", "completeness"]}
})
```

## Key Difference from Assay

Assay produces a neutral synthesis. Deep review's synthesizer is explicitly instructed to foreground *tensions* between perspectives rather than resolving them into consensus. The priority list acknowledges trade-offs rather than flattening them.
