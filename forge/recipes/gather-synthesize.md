---
type: forge
created: '2026-02-01'
tags: [forge, recipe, gather-synthesize]
---

# Recipe: Gather-Synthesize

The most common forge pattern. N gatherers fan out over source material, 1 synthesizer fans in over their handles.

**Prerequisite:** Read `forge/recipes/forge-master.md` for the orchestration checklist, error recovery, and manifest steps. Create your pipeline manifest (forge-master step 4) before launching agents, append events at each layer boundary (steps 5-9), and finalize after the last layer (step 12). See `forge/recipes/provenance.md` for manifest format.

## Topology

```
Sources ──┬── Gatherer A ──┐
          ├── Gatherer B ──┼── Synthesizer ── Final Output
          └── Gatherer C ──┘
```

- **Layer 0:** Gatherers (read sources, produce handles)
- **Layer 1:** Synthesizer (read handles, produce synthesis)
- **Depth:** 2
- **Width:** 3-5 gatherers per synthesizer

## Naming Convention

```
handles/layer0-{concern-a}.md     output/layer0-{concern-a}.md
handles/layer0-{concern-b}.md     output/layer0-{concern-b}.md
handles/layer0-{concern-c}.md     output/layer0-{concern-c}.md
handles/layer1-synthesis.md       output/layer1-synthesis.md
```

Replace `{concern-x}` with a 2-4 word content slug. Replace `synthesis` with a more specific name when the synthesis has a clear topic (e.g., `layer1-improvement-proposal`).

## Max Turns

| Role | max_turns |
|------|-----------|
| Gatherer | 6 |
| Synthesizer | 8 |

## Orchestrator Script

### Step 1: Launch Gatherers

Launch all gatherers in parallel. Each gets:

```
Task(forge-gatherer, "
  Read forge/README.md for output conventions. Follow them exactly.

  Your task: <specific gathering task for this concern>.

  Read: <list of source files or paths>

  Write handle to: forge/handles/layer0-<concern>.md
  Write full output to: forge/output/layer0-<concern>.md
", max_turns=6)
```

Key points:
- Use `forge-gatherer` by default. Substitute `scholar` (needs web search), `architect` (needs Bash), or other domain agents when forge-native tools are insufficient.
- First line is the forge preamble (always include)
- Assign distinct concern names to prevent file collisions
- List specific source files -- do not say "explore the codebase"
- Launch all gatherers in the same message for parallel execution

### Step 2: Read Handles

After all gatherers complete, read only the handles:

```
Read forge/handles/layer0-<concern-a>.md
Read forge/handles/layer0-<concern-b>.md
Read forge/handles/layer0-<concern-c>.md
```

Scan for: gaps, contradictions, open questions. If a handle is missing (dual-write failure), read the corresponding full output instead.

### Step 3: Launch Synthesizer

```
Task(forge-synthesizer, "
  Read forge/README.md for output conventions. Follow them exactly.

  Your task: <synthesis goal -- what the final output should be>.

  Read these handles:
  - forge/handles/layer0-<concern-a>.md
  - forge/handles/layer0-<concern-b>.md
  - forge/handles/layer0-<concern-c>.md

  If any handle is insufficient, you may read the corresponding full output in forge/output/.

  Write handle to: forge/handles/layer1-synthesis.md
  Write full output to: forge/output/layer1-synthesis.md
", max_turns=8)
```

Key points:
- Explicit permission to dip into full outputs (controlled skip-layer access)
- The synthesis goal should describe the desired output, not just "synthesize these"
- Synthesizer should address convergence, tensions, and emergent insights

### Step 4: Consume Result

Read `forge/handles/layer1-synthesis.md`. If the handle is sufficient, proceed. If more detail is needed, read the full output.

Distill anything worth keeping to `knowledge/` or `tasks/`.

## Error Handling

For general error recovery (missing files, off-topic output, low-confidence flags, re-dispatch limits), see `forge/recipes/forge-master.md`.

Recipe-specific cases:

| Problem | Response |
|---------|----------|
| Synthesizer produces no handle | Read full output; the synthesis is still usable |
| Stale handles from prior session | Verify timestamps; re-run gatherers if sources have changed |

## Scaling

At width > 5, consider splitting into two gather-synthesize passes with a final merge:

```
Gatherers A-C ── Synth 1 ──┐
                            ├── Final Synth
Gatherers D-F ── Synth 2 ──┘
```

This adds depth (now 3 layers) so grant the final synthesizer skip-layer access to Layer 0 full outputs for any claims it needs to verify.
