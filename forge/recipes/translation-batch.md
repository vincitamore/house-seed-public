---
type: forge
created: '2026-02-01'
tags: [forge, recipe, translation-batch]
---

# Recipe: Translation Batch

Formalized version of the ad-hoc translation pipeline that produced 1,340 pages of Gracian interlinear editions. N parallel scholar-translators process source texts, distiller produces the Translator's Note from observation blocks.

**Athanor recipe:** `translation-batch` — automated via `athanor_run`

## Topology

```
Source A ── Scholar-Translator A ──┐
Source B ── Scholar-Translator B ──┼── Distiller (Translator's Note)
Source C ── Scholar-Translator C ──┘
```

- **Layer 0:** Gatherers (acting as scholar-translators) — one per source chapter
- **Layer 1 (optional):** Distiller — reads full outputs to extract observation blocks into a Translator's Note
- **Depth:** 2
- **Skip-layer:** Permissive (distiller reads full outputs, not handles)

## When to Use

Batch translation of multiple chapters/sections of a source text. Each source file should be a self-contained unit (chapter, section, primor) suitable for independent translation.

## Key Differences from Gather-Synthesize

- Gatherers have higher max_turns (15) to accommodate long translations
- Gatherers get WebSearch tool for reference lookup
- No synthesizer — translations are independent, not merged
- Distiller reads full outputs (skip-layer) to extract observation notes
- The final artifact is a literary document, not an analysis

## Example

```bash
athanor_run({
  recipe: "translation-batch",
  goal: "Translate El Heroe primores 1-5",
  sources: ["sources/primor-01.txt", "sources/primor-02.txt", "sources/primor-03.txt"]
})
```
