---
type: forge
created: '2026-02-01'
tags: [forge, recipe, assay]
---

# Recipe: Assay

N analysts examine the same input from different angles, 1 synthesizer reconciles their perspectives. Optional Layer 0 gatherers pre-read source material.

**Prerequisite:** Read `forge/recipes/forge-master.md` for the orchestration checklist, error recovery, and manifest steps. Create your pipeline manifest (forge-master step 4) before launching agents, append events at each layer boundary (steps 5-9), and finalize after the last layer (step 12). See `forge/recipes/provenance.md` for manifest format.

## Topology

```
                    ┌── Analyst A (angle 1) ──┐
Sources ── [L0] ──┼── Analyst B (angle 2) ──┼── Synthesizer ── [Distiller]
                    └── Analyst C (angle 3) ──┘
```

- **Layer 0 (optional):** Background gatherers pre-read sources into handles
- **Layer 1:** N parallel analysts, each examining a different dimension
- **Layer 2:** Synthesizer merges analyst handles
- **Layer 3 (optional):** Distiller compresses to final artifact
- **Depth:** 2-3 (with optional layers)
- **Width:** 3-5 analysts

## When to Use This vs. Gather-Synthesize

- **Gather-Synthesize:** Different source material per agent, same analytical lens
- **Assay:** Same source material, different analytical lenses

## Naming Convention

```
# Layer 0 (optional gatherers)
handles/layer0-{source-a}.md          output/layer0-{source-a}.md
handles/layer0-{source-b}.md          output/layer0-{source-b}.md

# Layer 1 (analysts -- the core of the council)
handles/layer1-{angle-a}.md           output/layer1-{angle-a}.md
handles/layer1-{angle-b}.md           output/layer1-{angle-b}.md
handles/layer1-{angle-c}.md           output/layer1-{angle-c}.md

# Layer 2 (synthesizer)
handles/layer2-synthesis.md           output/layer2-synthesis.md

# Layer 3 (optional distiller)
output/layer3-{final-artifact}.md     (distiller may skip handle if terminal)
```

## Max Turns

| Role | max_turns |
|------|-----------|
| Gatherer (L0) | 6 |
| Analyst (L1) | 8 |
| Synthesizer (L2) | 8 |
| Distiller (L3) | 3 |

## Orchestrator Script

### Step 0 (Optional): Launch Background Gatherers

If the analysts need pre-digested source material:

```
Task(forge-gatherer, "
  Read forge/README.md for output conventions. Follow them exactly.

  Your task: Pre-read <source files> and summarize the current state.

  Write handle to: forge/handles/layer0-<source-topic>.md
  Write full output to: forge/output/layer0-<source-topic>.md
", max_turns=6, run_in_background=true)
```

Use `forge-gatherer` by default. Substitute domain agents (e.g., `scholar` for web research) when needed.

### Step 1: Launch Parallel Analysts

Each analyst gets the SAME input handles but a DIFFERENT analytical focus:

```
Task(forge-analyst, "
  Read forge/README.md for output conventions. Follow them exactly.

  Read these Layer 0 handles:
  - forge/handles/layer0-<source-a>.md
  - forge/handles/layer0-<source-b>.md

  If handles are insufficient, you may read full outputs in forge/output/.

  YOUR FOCUS: <specific analytical angle>. Think about:
  - <guiding question 1>
  - <guiding question 2>
  - <guiding question 3>

  For each finding: describe it, assess impact, propose action.

  Write handle to: forge/handles/layer1-<angle>.md
  Write full output to: forge/output/layer1-<angle>.md
", max_turns=8, run_in_background=true)
```

Key points:
- All analysts launch in parallel (same message)
- Each gets identical input paths but distinct focus
- Guiding questions steer the lens without constraining findings
- Use `run_in_background: true` for all of them

### Step 2: Wait + Read Handles

After all analysts complete, read the handles:

```
Read forge/handles/layer1-<angle-a>.md
Read forge/handles/layer1-<angle-b>.md
Read forge/handles/layer1-<angle-c>.md
```

Look for: convergence (all agree), tension (conflicting recommendations), emergence (insights visible only across multiple angles).

### Step 3: Launch Synthesizer

```
Task(forge-synthesizer, "
  Read forge/README.md for output conventions. Follow them exactly.

  Read these analyst handles:
  - forge/handles/layer1-<angle-a>.md
  - forge/handles/layer1-<angle-b>.md
  - forge/handles/layer1-<angle-c>.md

  DO NOT read full outputs unless a handle leaves you unable to proceed.

  Also read <any reference material the synthesizer needs>.

  Synthesize into a unified proposal. Address:
  1. Convergence -- where all analysts agree (highest confidence)
  2. Tensions -- where analysts disagree (resolve with recommendation)
  3. Emergent insights -- visible only across all analyses

  Write handle to: forge/handles/layer2-synthesis.md
  Write full output to: forge/output/layer2-synthesis.md
", max_turns=8)
```

### Step 4 (Optional): Launch Distiller

If the synthesis needs compression into a final artifact (updated doc, knowledge article, etc.):

```
Task(forge-distiller, "
  Read forge/README.md for output conventions. Follow them exactly.

  Read: forge/handles/layer2-synthesis.md
  Also read: <the artifact being updated>

  Produce an updated version of <artifact> incorporating the synthesis.

  Write to: forge/output/layer3-<artifact-name>.md
", max_turns=3)
```

The distiller's output goes to forge/output/ for orchestrator review before applying.

**Terminal-node risk:** The distiller is the most vulnerable point in the pipeline -- max_turns=3, no intermediate handle checkpoint, and its output is the final artifact. If it exhausts turns before writing, the entire pipeline's distillation is lost. Mitigations: keep distiller input to one handle, verify output exists immediately, and re-dispatch promptly on failure (see forge-master error recovery).

## Error Handling

For general error recovery (missing files, off-topic output, low-confidence flags, re-dispatch limits), see `forge/recipes/forge-master.md`.

Recipe-specific cases:

| Problem | Response |
|---------|----------|
| Only 2 of 3 analysts complete | Viable if the two cover enough ground. Note reduced confidence. |
| Synthesizer cites missing detail | Grant skip-layer access to relevant Layer 1 full output |

## Scaling

At width > 5 analysts, consider splitting into sub-councils by domain:

```
Analysts A-C (domain 1) ── Synth 1 ──┐
                                      ├── Meta-Synth
Analysts D-F (domain 2) ── Synth 2 ──┘
```

Grant Meta-Synth skip-layer access to Layer 1 full outputs for verification.
