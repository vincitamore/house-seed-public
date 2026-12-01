# Alembic Design Brief

> *The alembic is the vessel where vapor condenses into purified liquid — transforming base material into its concentrated form through heat and separation.*

## What Alembic Is

A **quality-evaluated distillation instrument** for the materia system. It compresses input material into its irreducible essence and tells you whether the compression lost something that matters.

## What Alembic Is NOT

- **Not a summarizer.** Summaries preserve structure at reduced scale. Distillation identifies what's *novel* and discards what's retrievable, derivable, or structural.
- **Not a pipeline engine.** That's Athanor. Alembic is a recipe that runs inside Athanor.
- **Not a replacement for dual-write.** The forge already compresses at ~12:1 via handles. Alembic adds what handles lack: a quality signal.

## The Problem Alembic Solves

The forge pipeline operates **open-loop**: inputs are transformed into outputs with no feedback from output quality back to pipeline control. Specifically:

1. **Handles drop content without detection.** A gatherer compressing a 3000-word article into a 500-word handle may silently discard the one genuinely novel insight. No mechanism exists to catch this.
2. **No compression quality metric.** "Is this handle good enough?" is answered by convention and hope, not measurement.
3. **No closed-loop control.** If compression quality is poor, the pipeline doesn't know and can't adapt.

## The Delta: What Alembic Adds Beyond Forge Baseline

| Capability | Forge Baseline | Alembic Delta |
|-----------|---------------|---------------|
| Compression | Dual-write handles (~12:1) | Same compression + quality evaluation |
| Quality signal | None (convention only) | ISDA strata as objective function |
| Feedback loop | Open-loop | Closed-loop: verify step flags N-stratum losses |
| Multi-level output | Single handle size | Tweet / paragraph / page modes |
| Input normalization | Files only | Files, conversation transcripts, captured content |

**The core thesis**: Compression is already native to the forge. Quality evaluation is not. Alembic is the instrument that provides the quality signal.

## Architecture: Two-Step Athanor Recipe

### Step 1: Distill

A single-pass compression agent that:
- Reads source material (one or more files)
- Classifies content by ISDA stratum (S/R/D/C/N)
- Preserves N-stratum (novel) and C-stratum (curatorial) content
- Compresses or eliminates S-stratum (structural), R-stratum (retrievable), and D-stratum (derived) content
- Writes output at the requested level (tweet / paragraph / page)

**Prompt structure**: The distill agent receives ISDA strata definitions as part of its system prompt. It is instructed to identify and preserve irreducible content, not merely shorten.

### Step 2: Verify

A verification agent that:
- Reads the source material AND the distillation output
- Identifies any N-stratum content present in the source but absent from the distillation
- Produces a quality report: what was preserved, what was lost, confidence level
- Flags critical losses (N-stratum content dropped)

**Output**: The verify step appends a quality block to the distillation:

```markdown
## Distillation Quality
- **N-stratum preserved**: 4/4 novel insights retained
- **C-stratum preserved**: 2/3 curatorial choices retained
- **Losses**: 1 C-stratum item (section ordering choice) — acceptable
- **Confidence**: HIGH — all novel content verified present
```

Or if quality is poor:

```markdown
## Distillation Quality
- **N-stratum preserved**: 2/4 novel insights retained
- **CRITICAL**: 2 N-stratum losses detected:
  1. "The handle contract enforces ~12:1 lossy compression" — key quantitative finding missing
  2. "Council-N degenerates on shared sources" — emergent insight dropped
- **Confidence**: LOW — re-distill recommended
```

### Why Two Steps, Not Two Agents

The subagent depth constraint means a single Athanor subprocess cannot spawn nested agents for distill-then-verify. Instead, both steps run as sequential agents in a two-layer recipe:
- Layer 0: Distill agent(s) — one per source or one for all sources
- Layer 1: Verify agent — reads source + distillation, produces quality report

## Recipe Specification

```
Name: distill
Layers: 2
Layer 0: 1-N distillers (one per source file, or one for all)
Layer 1: 1 verifier
```

### Input Modes

| Mode | Input | Layer 0 Topology |
|------|-------|-----------------|
| `single` | One file or set of files | 1 distiller reads all |
| `batch` | Multiple independent files | N distillers, one per file |
| `conversation` | Session transcript | 1 distiller with conversation-aware prompt |

### Output Levels

| Level | Target Length | Use Case |
|-------|-------------|----------|
| `tweet` | 1-2 sentences (~280 chars) | Quick reference, handle summaries |
| `paragraph` | 3-5 sentences (~150 words) | Knowledge article abstracts |
| `page` | 1-2 pages (~500 words) | Full distillation with preserved context |

Default: `page` (matches handle convention).

### MCP Interface

Invoked via existing `athanor_run`:

```typescript
athanor_run({
  recipe: "distill",
  goal: "Distill the alembic design council results",
  sources: ["forge/output/alembic-design-council/layer2-synthesis.md"],
  // Optional overrides:
  // level: "paragraph",
  // mode: "single",
  // verify: true (default)
})
```

No separate MCP tool needed. Recipe-first means one entry point through Athanor.

## ISDA Integration

The `/isda` skill already defines five strata:

| Stratum | Name | Compressibility |
|---------|------|----------------|
| S | Structural | Fully compressible (formatting, headers, boilerplate) |
| R | Retrievable | Compressible by reference (facts available elsewhere) |
| D | Derived | Compressible by derivation (logical consequences) |
| C | Curatorial | Partially compressible (selection/arrangement choices) |
| N | Novel | Irreducible (genuinely new insight) |

The distill agent uses these as its objective function:
- **Eliminate**: S-stratum content (structural noise)
- **Reference**: R-stratum content (replace with pointer if needed)
- **Derive**: D-stratum content (omit; reader can re-derive)
- **Preserve selectively**: C-stratum content (keep arrangement choices that provide meaning)
- **Preserve completely**: N-stratum content (this is the irreducible essence)

The verify agent checks whether the distillation actually achieved this.

## Success Criteria

1. **Distillation produces shorter output with higher N-stratum density** than a naive summary
2. **Verify step catches at least 80% of N-stratum losses** when they occur
3. **The recipe runs in <3 minutes** for single-file distillation
4. **Output is forge-compatible** — can serve as a handle in downstream pipelines

## Future Extensions (Not In Scope)

- Iterative refinement (distill → verify → re-distill if quality is low)
- Streaming distillation (process conversation in real-time as it grows)
- Cross-document deduplication (find shared N-stratum across multiple sources)
- Integration with forge dual-write (auto-verify every handle as it's written)

## Source

This brief was produced from the `alembic-design-council` pipeline (2026-02-11), which ran an assay topology with three analytical lenses: information theory, developer experience, and architectural fit. The council's convergent finding — that the forge already IS a compression system and Alembic's value is quality evaluation — shaped this brief's architecture.
