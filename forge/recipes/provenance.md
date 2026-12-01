---
type: forge
created: '2026-02-01'
tags: [forge, recipe, provenance]
---

# Recipe: Pipeline Provenance

Pipeline manifests capture the complete execution trace of a forge pipeline — what ran, what it read, what it produced, and whether it succeeded. Manifests make pipelines reproducible and auditable.

## Why

Without provenance, forge pipelines are fire-and-forget. You can inspect individual handles and outputs, but reconstructing *what happened* requires reading every file and inferring the topology. Manifests make the topology explicit and the execution verifiable.

This also enables:
- **Reproducibility**: Re-run a pipeline from the same starting state
- **Debugging**: When a synthesis is wrong, trace which agent diverged
- **Auditability**: Observable instruction chains (see sovereign collaboration pattern)
- **Resume**: Pick up a failed or aborted pipeline from the last successful layer

## Manifest Location

```
forge/sessions/{pipeline-name}.manifest.md
```

One manifest per pipeline execution. The `{pipeline-name}` is a 2-4 word slug matching the pipeline's purpose (e.g., `forge-self-audit`, `gracian-bibliography`, `capture-system-review`).

Manifests are **durable artifacts** — exempt from forge's default transience. They persist across sessions via `.gitignore` negation. Completed manifests whose pipelines have been fully distilled should be moved to `archive/provenance/`.

## Manifest Format

A manifest has three sections: **frontmatter** (pipeline metadata), **plan block** (immutable topology written once at creation), and **execution log** (append-only event stream).

```markdown
---
pipeline: {pipeline-name}
recipe: gather-synthesize | assay | custom
goal: {1-line purpose statement}
started: {ISO timestamp}
completed: {ISO timestamp or null}
status: planning | running | complete | partial | failed | aborted | paused
depth: {max layer number}
width: {max agents per layer}
total-agents: {count}
resumed-from: {path to prior manifest, if resuming}  # optional
---
# Pipeline: {Pipeline Name}

## Sources
- path/to/source-1.md
- path/to/source-2.md

## Plan

```yaml
agents:
  - concern: {slug}
    layer: 0
    type: forge-gatherer
    handle: forge/handles/layer0-{slug}.md
    output: forge/output/layer0-{slug}.md
    sources:
      - path/to/source-1.md
      - path/to/source-2.md
  - concern: {slug}
    layer: 1
    type: forge-analyst
    handle: forge/handles/layer1-{slug}.md
    output: forge/output/layer1-{slug}.md
    sources:
      - forge/handles/layer0-{slug}.md
  - concern: synthesis
    layer: 2
    type: forge-synthesizer
    handle: forge/handles/layer2-synthesis.md
    output: forge/output/layer2-synthesis.md
    sources:
      - forge/handles/layer1-{slug-a}.md
      - forge/handles/layer1-{slug-b}.md
```

## Execution Log
<!-- Append-only. Never edit or delete prior entries. -->
- {ISO timestamp} | pipeline | status: running
- {ISO timestamp} | {concern} | started
- {ISO timestamp} | {concern} | completed | handle written
- {ISO timestamp} | pipeline | layer 0 complete (N/N)
- {ISO timestamp} | {concern} | started | attempt 1
- {ISO timestamp} | {concern} | completed | handle written
- {ISO timestamp} | pipeline | status: complete

## Outcome
{1-3 sentences: what the pipeline produced, where it was distilled to, what was learned.}
```

### Plan Block Rules

- Written **once** at creation, **never modified** afterward
- Uses YAML inside a code fence for machine parseability
- Each agent entry must list explicit source paths (no "All L0 handles" — enumerate them)
- The plan is the immutable record of intent; the execution log records what actually happened
- Include the manifest path in each agent's prompt (e.g., `Manifest: forge/sessions/{name}.manifest.md`) so agents can populate the optional Manifest field in their handles
- When multiple agents at the same layer read overlapping sources, note the overlap in the plan:

```yaml
overlap:
  - sources: [path/to/shared-source.md]
    agents: [concern-a, concern-b]
    note: "Both read full text; convergence in findings = signal, not redundancy"
```

This tells the synthesizer: when `concern-a` and `concern-b` agree on something from a shared source, that's independent analytical convergence (high confidence), not redundant extraction. When they only share a source and disagree, the tension is more interesting. Without overlap tracking, the synthesizer can't distinguish "they both read the same paragraph" from "they independently concluded the same thing."

### Execution Log Conventions

Each entry follows the format: `{timestamp} | {concern-or-pipeline} | {event} | {optional detail}`

**Events:**
- `started` — agent launched (optional: `attempt N` for retries)
- `completed` — agent finished (detail: `handle written`, `partial — no handle`, etc.)
- `error` — agent failed (detail: description of failure)
- `skipped` — orchestrator decided agent was unnecessary
- `status: running` — pipeline execution begins
- `status: complete` — all agents finished successfully
- `status: partial` — pipeline finished with some agents incomplete
- `status: failed` — pipeline could not produce its goal
- `status: aborted` — orchestrator stopped the pipeline early (detail: reason)
- `status: paused` — pipeline suspended for later resumption
- `status: resumed` — pipeline resumed (detail: `from: {prior-manifest-path}`)
- `layer N complete (X/Y)` — layer summary with success count

**Retry tracking:** A retry for concern `foo` appears as a new `started | attempt 2` entry. The prior `error` entry remains in the log, preserving the full audit trail.

## Lifecycle

### 1. Plan Phase

Orchestrator creates the manifest with status `planning` in frontmatter. Writes the Sources section and the Plan block (YAML). Execution log is empty. This happens BEFORE launching any agents.

### 2. Execution Phase

Orchestrator appends to the execution log as events occur:
- Append `pipeline | status: running` before launching the first agent
- Append `{concern} | started` when each agent is launched
- Append `{concern} | completed` (or `error` or `skipped`) when each agent finishes
- Append `layer N complete (X/Y)` at each layer boundary

The frontmatter status field is NOT updated during execution — the log is the source of truth. This avoids read-modify-write on the frontmatter.

### 3. Completion Phase

Orchestrator updates frontmatter: sets `status` to final value, sets `completed` timestamp. Appends final `pipeline | status: {final}` to log. Writes the Outcome section.

## Overhead

Manifest overhead per pipeline: `N + 2` tool calls, where N is the number of layer boundaries (one append per layer boundary, plus create and finalize). For a typical 2-layer council pipeline: 4 tool calls. Each append is a single Write operation (no read-modify-write needed since appending to the end of the file).

**Skip** for forge-lite (single agent, no pipeline). No manifest needed when there's no topology to record.

## Manifest as Provenance Chain

The `sources` field in each plan entry creates a directed acyclic graph:

```
source-1.md ──→ layer0-topic-a (handle) ──→ layer1-analysis (handle) ──→ layer2-synthesis
source-2.md ──→ layer0-topic-b (handle) ──↗
```

Any handle can be traced back to its original sources through the manifest. This is the temporal equivalent of the observable instruction chain principle from the sovereign collaboration pattern — trust is verifiable, not assumed.
