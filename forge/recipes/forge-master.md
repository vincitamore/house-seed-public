---
type: forge
created: '2026-02-01'
tags: [forge, recipe, forge-master]
---

# Recipe: Forge Master

Pipeline orchestration guide. The main session IS the forge master -- it reads a recipe, plans the pipeline, dispatches agents, and consumes results.

## Why Interactive Only

**Empirical finding (2026-02-07):** The `general-purpose` built-in subagent type does NOT have Task tool access. It can Read, Write, Glob, Grep, Bash — but cannot spawn subagents. This was tested directly: a `general-purpose` agent confirmed "The Task tool for spawning subagents is not available in my tool set."

This means autonomous forge masters (subagents that dispatch other subagents) are **architecturally impossible** in current Claude Code. The main conversation session is the only entity that can spawn Task subagents.

## Orchestration Checklist

When running a forge pipeline:

1. **Read the recipe** for the pipeline type (`gather-synthesize.md` or `assay.md`)
2. **Clean forge/** if starting a new pipeline: `rm forge/handles/*.md forge/output/*.md`
3. **Plan**: assign concern names, choose agent types, identify source files
4. **Create manifest**: Write `forge/sessions/{name}.manifest.md` with status `planning`, Plan block (YAML), empty Execution Log. See `provenance.md` for format.
5. **Append** `pipeline | status: running` to manifest execution log
6. **Launch Layer 0**: All agents in parallel (all in one message, `run_in_background: true`)
7. **Wait** for completion, **read all handles**. Append per-agent events to manifest log (started/completed/error). Append `layer 0 complete (X/Y)`.
8. **Check**: all handles present? Any quality issues? Any missing that need re-dispatch?
9. **Launch Layer 1+**: Agents with handle paths in their prompts. Append events to log.
10. **Repeat** until final layer
11. **Read** final synthesis handle
12. **Finalize manifest**: Update frontmatter status + completed timestamp. Append `pipeline | status: {final}`. Write Outcome section.
13. **Decide**: distill to knowledge/? Update a task? Archive the forge output?

## Error Recovery

| Problem | Response |
|---------|----------|
| Missing handle, full output exists | Read full output, proceed, note gap |
| Missing both files | Re-dispatch agent ONCE with max_turns+2 |
| Second failure on same agent | Proceed without if non-critical, abort if critical |
| Off-topic output | Do NOT re-dispatch. Note drift, synthesizer works around it |
| Low-confidence flag in handle | Read corresponding full output for verification |

## Pipeline Manifest (Required)

Every forge pipeline at threshold (depth >= 2 or width >= 3) gets a manifest. The manifest replaces the previous optional pipeline report with a structural, incrementally-written provenance artifact. See `forge/recipes/provenance.md` for full format and lifecycle.

## Cost Budgeting

| Pipeline | Total Agents | Estimated Turns |
|----------|-------------|-----------------|
| gather-synthesize (3 wide) | 4 | ~32 (3x6 + 1x8 + orchestrator reads) |
| assay (3 analysts) | 7 | ~56 (3x6 + 3x8 + 1x8 + orchestrator reads) |
| assay + distiller | 8 | ~59 (above + 1x3) |

Agent cost cap: 8 agents per pipeline execution.

## Convention Change Checklist

When adding or modifying a cross-cutting forge convention, propagate to ALL of these:

- [ ] `forge/README.md` (lifecycle, handle format, or conventions section as applicable)
- [ ] `forge/recipes/forge-master.md` (checklist steps, error recovery)
- [ ] `forge/recipes/gather-synthesize.md` (prerequisite note, orchestrator script)
- [ ] `forge/recipes/assay.md` (prerequisite note, orchestrator script)
- [ ] `forge/recipes/provenance.md` (if the convention interacts with provenance)

Hub documents (README, forge-master, provenance) are authoritative but spoke documents (individual recipes) are what orchestrators copy from. If the spoke doesn't reference the convention, the convention doesn't exist in practice.

## Dynamic Mode: `/forge-master` Skill

Implemented 2026-04-12. The `/forge-master` skill at `.claude/skills/forge-master/SKILL.md` provides the interactive alternative to this recipe-driven orchestration mode. When invoked, the main session designs the pipeline topology from the problem rather than selecting from the recipe catalog, and prompts built-in subagents with a forge preamble so they dual-write handles and outputs themselves (no backfilling, no `claude -p` subprocesses).

**Choose between modes:**

- **This recipe (Athanor-mediated)** — use when an existing recipe fits, when nested subagent recursion is needed, when running unattended/dream-initiated pipelines.
- **`/forge-master` skill (dynamic)** — use when the problem wants a topology that doesn't match a cataloged recipe, when you want creative per-agent prompt control, when the pipeline is shallow (no nested recursion).

See also `knowledge/architecture/forge/dynamic-forge-master-mode.md` for the architectural rationale and the "recipe basin" anti-pattern.
