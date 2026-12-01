---
type: knowledge
created: 2026-04-12
updated: 2026-04-12
tags: [forge, athanor, orchestration, subagents, mcp, architecture-pattern, dynamic-mode]
---

# Dynamic Forge-Master Mode — Built-in Agents + Forge Preamble as Athanor Alternative

## The pattern

For forge pipelines where no individual agent needs to spawn further subagents, dynamic forge-master mode strictly dominates Athanor MCP subprocess dispatch. The main session uses the built-in `Agent` tool with a forge preamble embedded in each agent prompt. Agents dual-write their own handles and outputs to pipeline-namespaced paths. The main session authors the manifest up front. No `claude -p` subprocesses, no recipe constraints, faster per-agent turnaround, full prompt-shape control.

Use Athanor when nested recursion is genuinely needed (an agent itself needs Task access to spawn sub-agents) or for long-running unattended/dream-initiated pipelines where state-machine recovery matters. Use dynamic mode for everything else.

## Why Athanor exists in the first place

Built-in subagents (`general-purpose`, `scholar`, `architect`, etc.) do **not** have Task/Agent tool access. Only the main Claude Code session can spawn subagents. This is an empirical finding from 2026-02-07: a `general-purpose` agent confirmed directly that "The Task tool for spawning subagents is not available in my tool set."

Athanor solves this by spawning `claude -p` subprocesses. Each subprocess is a sovereign main session with full Task access, so Athanor-dispatched agents can themselves spawn further subagents. The engine handles plan expansion, manifest provenance, handle validation, error recovery. The cost is subprocess-spawn latency and the loss of fine-grained prompt control — Athanor templates agent prompts from recipes, not from the problem's actual shape.

## What the dynamic mode does differently

When the pipeline is shallow (no nested recursion required), the main session can dispatch Layer 0 agents using the built-in `Agent` tool directly. This is cheaper (no subprocess spawn), faster (no CLI startup), and more flexible (the main session crafts each prompt by hand from the problem, not a recipe template).

The only thing missing from a built-in agent dispatch is: the agent doesn't automatically know forge conventions. Athanor injects them via its recipe templates. Dynamic mode injects them via a **forge preamble** the main session writes into each agent's prompt — explicit `HANDLE_PATH`, `OUTPUT_PATH`, frontmatter requirements, handle format, compression ops vocabulary, and the dual-write discipline.

When agents receive the forge preamble, they write their own handles and outputs to the pipeline subdirectory. The main session authors the manifest, launches agents in parallel, reads handles as they complete, and proceeds to the next layer. No backfilling. No artifact mis-placement. Identical downstream consumability to an Athanor run.

## Cost comparison

| Factor | Athanor subprocess | Dynamic mode |
|---|---|---|
| Per-agent cost | `claude -p` subprocess spawn + recipe template + max_turns | Single `Agent` tool call |
| Subagent nesting | Supported (each subprocess has Task access) | Not supported (built-in agents have no Task) |
| Prompt control | Recipe-templated, parameters only | Per-agent hand-crafted |
| Topology | Recipe-selected from catalog | Designed per problem |
| State machine recovery | Yes (engine handles errors, retries, resume) | No (main session responsibility) |
| Unattended/dream runs | Yes | No (needs operator-in-loop) |
| Cross-agent coordination | Via handle files | Via handle files |
| Manifest authoring | Automatic via engine | Main session writes it |

For most interactive research, design, and analysis work — where the operator is present, the problem doesn't match a cataloged recipe, and no agent needs to spawn sub-agents — dynamic mode wins on every axis except state recovery.

## The forge preamble — the mechanism that makes it work

Without the preamble, a built-in agent returns text inline, and the main session must backfill artifacts. With the preamble, the agent writes its own handle and output to the explicit paths in the prompt, following the frontmatter and structural conventions. The preamble is the conventions contract.

A minimal preamble includes:

1. **Dual-write instruction** — write handle first, then output.
2. **Explicit paths** — `HANDLE_PATH` and `OUTPUT_PATH` for this specific agent, including pipeline subdirectory and layer/concern naming.
3. **Frontmatter template** — `type: forge`, `role`, `pipeline`, `recipe`, `layer`, `goal`, `triggered-by`, `tags`.
4. **Handle structure** — sections (Key Findings / Recommendations / Open Questions) and metadata (Agent, Timestamp, Full output path, Manifest path, Sources, Compression ops).
5. **Compression floor** — instruction to flag irreducible content rather than destroy it, meditation variant for contemplative material.
6. **YAML colon gotcha warning** — quote values containing `: ` to prevent silent parse failure.
7. **The actual task** — explicit sources to read, explicit goal for this concern.

The full template lives in `.claude/skills/forge-master/SKILL.md`.

## When to fall back to Athanor

- An agent itself needs to spawn further subagents (nested recursion).
- Long-running unattended pipelines where state-machine recovery matters.
- Dream-cycle-initiated pipelines (Mercury uses Athanor).
- Problems that match existing recipes cleanly enough that custom topology design is overhead.
- Problems that benefit from the engine's automatic retry + handle validation + plan expansion.

## The "recipe basin" trap

The dominant anti-pattern when using Athanor is **reflexively picking a recipe from the catalog** and force-fitting the problem into that topology. Athanor's `mcp__examen__athanor_recipes` lists 11 recipes, and the default cognitive move is to scan the list and pick the closest match. This works when a recipe fits. It fails when the problem wants a topology nobody has named — three analysts on one corpus plus a scholar fetching web sources plus a synthesis plus a distiller, for instance.

Dynamic mode escapes the basin by starting from the problem: what are the concerns, what are the sources, what agent type fits each, what's the synthesis shape. Recipes become patterns to draw from, not a menu to order from.

First observed in practice on the 2026-04-12 `bible-compiled-model` pipeline — research on the Bible-as-compiled-model idea. The topology was four Layer 0 concerns (data audit, prior art, theoretical grounding, architecture primitives) + one Layer 1 synthesis. This doesn't match `gather-synthesize` cleanly (different agent types per concern, main session self-assigned one concern, scholar agent wrote its own handle inline). Dynamic mode produced the pipeline shape the problem actually wanted. The first run missed the manifest and dual-write conventions because the main session treated agent outputs as returned text; fix was to formalize the forge preamble in the `forge-master` skill.

## Related knowledge

- `forge/README.md` — forge conventions for subagents (what the preamble enforces)
- `forge/recipes/forge-master.md` — orchestrator checklist (now superseded by the forge-master skill for interactive dynamic mode)
- `forge/recipes/provenance.md` — manifest format and lifecycle
- `.claude/skills/forge-master/SKILL.md` — the invocable skill with full preamble template
- Empirical finding on subagent Task access: 2026-02-07 test, documented in `forge/recipes/forge-master.md`
- — forge pipeline topology
- — alternative orchestration
