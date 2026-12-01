---
type: forge
created: '2026-02-18'
tags: [forge, recipe, copia, rhetoric]
---

# Recipe: Copia

Single source, N parallel rewriters with different register constraints, 1 evaluator selects the strongest variation. Named for Erasmus's *De Copia* — the practice of producing many expressions of the same idea to find the best one.

**Prerequisite:** Read `forge/recipes/forge-master.md` for the orchestration checklist, error recovery, and manifest steps.

## Topology

```
              ┌── Rewriter A (formal) ──┐
Source ──────┼── Rewriter B (compressed) ──┼── Evaluator ── Selected/Composed
              └── Rewriter C (narrative) ──┘
```

- **Layer 0:** Optional gatherer to pre-digest source
- **Layer 1:** N parallel rewriters, each with a different register constraint
- **Layer 2:** Evaluator selects best variation or composes from strengths of each
- **Depth:** 2-3
- **Width:** 3-5 rewriters

## When to Use This vs. Other Recipes

- **Gather-Synthesize:** Different source material, same lens → merge
- **Assay:** Same source, different analytical lenses → reconcile
- **Copia:** Same source, different *expressive registers* → select best

Use copia when quality of expression matters — knowledge articles, blog posts, prompts, voice documents, any artifact where HOW it's said is part of WHAT it means.

## Register Constraints

Each rewriter gets the same source but a different register constraint. Registers are orthogonal to content — they shape arrangement, diction, and emphasis without changing the underlying findings.

Example register sets:

| Register | Character |
|----------|-----------|
| **Formal-compressed** | Maximum density, technical precision, Σ→1 style |
| **Narrative-exploratory** | Warm scholarly, discovery-oriented, "what I found" framing |
| **Enumerative-taxonomic** | Systematic categorization, parallel structure, exhaustive |

| Register | Character |
|----------|-----------|
| **Climactic** | Build toward the most important finding last |
| **Antithetical** | Frame findings as tensions and resolutions |
| **Periodic** | Suspend the main point across subordinate clauses |

The orchestrator chooses register sets appropriate to the content domain. Registers should be genuinely different — not three versions of "be clear and concise."

## Naming Convention

```
# Layer 0 (optional gatherer)
handles/layer0-source-digest.md     output/layer0-source-digest.md

# Layer 1 (rewriters — concerns are register names)
handles/layer1-{register-a}.md      output/layer1-{register-a}.md
handles/layer1-{register-b}.md      output/layer1-{register-b}.md
handles/layer1-{register-c}.md      output/layer1-{register-c}.md

# Layer 2 (evaluator)
handles/layer2-evaluation.md        output/layer2-evaluation.md
```

## Max Turns

| Role | max_turns |
|------|-----------|
| Gatherer (L0) | 6 |
| Rewriter (L1) | 8 |
| Evaluator (L2) | 8 |

## Orchestrator Script

### Step 1: Launch Rewriters

Each rewriter gets the same source but a different register constraint:

```
Task(forge-analyst, "
  Read forge/README.md for output conventions. Follow them exactly.

  Your task: Rewrite the following source material in a <REGISTER> register.

  Read: <source file or Layer 0 handle>

  REGISTER CONSTRAINT: <register description — diction, arrangement, emphasis>

  Produce a complete rewrite, not a summary. The full text is the output.
  The handle should capture your register choices and any tensions encountered
  (e.g., material that resisted the register).

  Write handle to: forge/handles/layer1-<register>.md
  Write full output to: forge/output/layer1-<register>.md
", max_turns=8)
```

Key points:
- Use `forge-analyst` as the agent role (same input, parallel outputs)
- The register constraint is the "lens" — not analytical but expressive
- Full rewrite goes in output, not handle. Handle captures meta-observations about the register fit.
- Launch all rewriters in the same message for parallel execution

### Step 2: Read All Variations

Read the FULL OUTPUTS (not handles) — this is one case where the outputs matter more than handles, because the artifact IS the expression:

```
Read forge/output/layer1-<register-a>.md
Read forge/output/layer1-<register-b>.md
Read forge/output/layer1-<register-c>.md
```

Also read handles for each rewriter's meta-observations about register fit.

### Step 3: Launch Evaluator

```
Task(forge-synthesizer, "
  Read forge/README.md for output conventions. Follow them exactly.

  Your task: Evaluate these variations and produce the best version.

  Read these rewriter outputs (full text, not handles):
  - forge/output/layer1-<register-a>.md
  - forge/output/layer1-<register-b>.md
  - forge/output/layer1-<register-c>.md

  Also read the rewriter handles for their register-fit observations:
  - forge/handles/layer1-<register-a>.md
  - forge/handles/layer1-<register-b>.md
  - forge/handles/layer1-<register-c>.md

  Your job is NOT to merge all variations. It is to:
  1. Select the strongest variation overall, OR
  2. Compose a final version drawing the best passages from each

  In your handle, explain: which variation won (and why), what was borrowed
  from other variations, and where no variation was adequate.

  Write handle to: forge/handles/layer2-evaluation.md
  Write full output to: forge/output/layer2-evaluation.md
", max_turns=8)
```

Key difference from other synthesizers: the evaluator SELECTS rather than MERGES. The goal is one voice, not a committee summary.

### Step 4: Consume Result

Read `forge/output/layer2-evaluation.md` — the selected/composed variation. The handle explains the selection rationale.

## Error Handling

For general error recovery, see `forge/recipes/forge-master.md`.

Recipe-specific cases:

| Problem | Response |
|---------|----------|
| Rewriter ignores register constraint | Output still usable as a "neutral" variation; note the drift |
| All rewriters converge to same register | Register constraints weren't different enough; redesign and re-run |
| Evaluator merges instead of selecting | Acceptable if the result has one coherent voice; flag if it reads like committee prose |

## Skip-Layer Policy

**Permissive** — the evaluator MUST read full outputs (the rewritten texts), not just handles. This is the inverse of assay where handles suffice. In copia, the full expression IS the point.
