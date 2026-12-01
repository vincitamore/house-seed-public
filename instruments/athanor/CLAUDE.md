# Athanor

> The alchemist's furnace — a vessel designed for sustained, slow transformation. Not the fire itself but the container that makes the fire productive over time.

## What This Is

A recipe-driven pipeline engine for forge-style multi-agent orchestration. Uses CLI `-p` subprocesses as sovereign main sessions, each with Task tool access for Opus-powered subagents. Runs on subscription billing ($0 marginal cost).

## Why It Exists

The forge system proved the orchestration *design* (handles, layers, directives, dual-write). The Opus synthesis identified that forge-master's 13-step checklist describes a deterministic state machine ready for automation. Athanor is that automation — it consumes recipe definitions as configuration and executes them.

## Architecture

**CLI subprocess model** (validated in Phase 0.5 spikes):
```
Node orchestrator (src/engine/)
  └── claude -p "directive" [sovereign main session, has Task]
        └── Task → forge-gatherer/forge-analyst/forge-synthesizer [Opus subagent]
```

Effective depth-3: Node → CLI session → Task subagent. Each `claude -p` is a full main session, not a subagent.

## Tech Stack

- **Runtime**: Bun
- **Language**: TypeScript
- **Orchestration**: `claude -p` subprocess via `child_process.spawn`
- **Billing**: Subscription (ANTHROPIC_API_KEY stripped from env)
- **Agent model**: pinned per trigger at the spawn boundary (`pipelineModelFor` in `src/cli/claude.ts`) — operator-triggered pipelines run `PIPELINE_MODEL_ID` (`claude-opus-4-8`), Mercury dream pipelines (`--triggered-by mercury-dream`) run `DREAM_PIPELINE_MODEL_ID` (`claude-sonnet-5`). Applied to both the `claude -p` main sessions and the `--agents` subagents; pipelines never inherit the operator's interactive CLI default model (before 2026-07-02, main sessions carried no `--model` and inherited the session default).

## Project Structure

```
athanor/
├── CLAUDE.md              # This file
├── src/
│   ├── index.ts           # CLI entry point
│   ├── cli/
│   │   └── claude.ts      # CLI subprocess wrapper (claudeQuery, claudeStream, claudeParallel)
│   ├── engine/
│   │   ├── types.ts       # PipelineState, AgentAssignment, PipelineEvent
│   │   ├── pipeline.ts    # PipelineEngine (state machine)
│   │   ├── layer.ts       # LayerRunner (sequential agent execution)
│   │   └── error-recovery.ts  # Re-dispatch logic from forge-master table
│   ├── recipe/
│   │   ├── types.ts       # RecipeDefinition, LayerSpec, AgentSlot
│   │   ├── gather-synthesize.ts  # GS recipe config
│   │   ├── assay.ts   # Assay recipe config
│   │   ├── registry.ts    # Recipe lookup
│   │   └── builder.ts     # Recipe + params → concrete PipelinePlan
│   ├── validation/
│   │   └── handle.ts      # Handle validator (word count, sections, output ref)
│   ├── provenance/
│   │   └── manifest.ts    # Manifest writer (create, log, finalize)
│   └── agents/
│       ├── registry.ts    # AgentRole → capabilities/defaults
│       └── prompt-builder.ts  # Build orchestrator + agent prompts
├── mcp/                   # Bundled MCP server source (athanor_run, _status, _results, _list, _recipes) — uncompiled + absent from the harness .mcp.json; the CLI below is the live surface
│   ├── src/index.ts
│   ├── package.json
│   └── tsconfig.json
├── spike/                 # Phase 0-0.5 research (preserved for reference)
├── design/                # Architectural design docs 01-07
├── package.json
└── tsconfig.json
```

## Usage

```bash
# Gather-synthesize pipeline
bun run pipeline -- \
  --recipe gather-synthesize \
  --goal "Analyze forge conventions" \
  --sources forge/recipes/gather-synthesize.md,forge/recipes/assay.md,forge/recipes/forge-master.md

# Assay pipeline
bun run pipeline -- \
  --recipe assay \
  --goal "Audit forge system" \
  --sources forge/README.md \
  --concerns '{"1":["internal-consistency","completeness-gaps","overhead-efficiency"]}'
```

## Key Concepts

- **Recipe**: Typed configuration defining pipeline topology (layers, agents, skip-layer policy)
- **Prompt overrides**: Recipes carry `promptOverrides` per role — same agent role behaves differently per recipe
- **PipelinePlan**: Concrete execution plan built from recipe + user params
- **Dual-write**: All agents produce handle (<500 words) + full output. Handle first.
- **Skip-layer policy**: Permissive (GS) or Restrictive (assay), per recipe
- **Error recovery**: Re-dispatch once with +2 turns, then skip (non-critical) or abort (critical)
- **Manifest**: Provenance record with YAML plan, append-only execution log, outcome section

## Design Principles

From the principle lattice:

- **⊕ Sovereignty**: We control orchestration, scheduling, and provenance
- **║ Iron Rod**: Forge through Claude Code's depth ceiling via subprocess architecture
- **≡ Structural Correctness**: Forge conventions enforced at runtime (handle validation, dual-write)
- **1→7 Single-Source Multiplicity**: One engine, many recipe topologies
- **Σ→1 Irreducible Form**: Recipes are the irreducible spec; the engine is their direct implementation

## Key References

- `../../forge/README.md` — Convention authority (handle format, dual-write, naming)
- `../../forge/recipes/` — Recipe specifications (human-readable)
- `design/07-phase-05-headless-sdk-spike.md` — Phase 0.5 results and decision matrix
- `../../knowledge/architecture/mercury/cli-subprocess-as-sovereign-main-session-depth-3-agent-architecture.md`
- `../../knowledge/claude-tooling/cli-agents-flag-overrides-subagent-model-selection.md`
- `../../knowledge/architecture/forge/parallel-pipeline-execution-validated-handle-namespace-required.md`

## Status (2026-04-27)

Phase 1 stable. Parallel execution validated. 12 recipes in registry: gather-synthesize, assay, deep-review, knowledge-consolidation, dream-digest, translation-batch, substrate-health (renamed from `project-health` 2026-05-11), distill, intent-learning, self-orient, copia, chunk-synthesize.

- Engine: ~1,500 lines TypeScript, all recipes compile clean
- Recipes: 12 total (counts above match `instruments/athanor/src/recipe/registry.ts`)
- Prompt overrides: recipes carry role-specific prompt templates via `promptOverrides` field. dream-digest revised 2026-04-22 (P1–P16 meta-architecture review); source-mix invariant added 2026-04-27 (anti-recursive-self-sourcing).
- MCP: the bundled `mcp/` server defines 5 tools (`athanor_run`, `_status`, `_results`, `_list`, `_recipes`) but is not currently registered in the harness; the CLI (`bun run pipeline`) is the live invocation surface
- Parallel: 2 concurrent pipelines validated, handle namespacing prevents collision
- Handle paths namespaced: `forge/handles/{pipeline-name}/layerN-concern.md`
- Inherited into opus on 2026-04-17 fork

## Post-fork calibration notes (2026-04-27)

Athanor was inherited from materia on the 2026-04-17 opus fork. Recipe content and engine architecture transferred intact (validated by ≥4 healthy dream cycles per week post-fork). Model-specific tuning lives in recipe `promptOverrides`; the dream-digest 04-22 rework was the first significant prompt-level recalibration for 4.7 behavior. No engine-level changes needed for fork.
