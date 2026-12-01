# forge/

Agent working directory for pipeline-scale research (`/forge-master`), and operational build campaigns (`/auriga`).

**Two-audience model:** This README serves **dispatched agents** (referenced by the forge or auriga preamble). `.claude/skills/forge-master/SKILL.md` and `.claude/skills/auriga/SKILL.md` serve **orchestrators** (the main session planning topology, waves, and integration). Conventions that subagents must follow live here.

## When to Use Forge

Use the forge pattern when orchestrating **3+ parallel units** or **2+ pipeline layers**. For simpler work (1–2 serial subagent calls), direct dispatches without dual-write suffice.

- **`/forge-master` (Epistemic pipelines):** Open-ended research, multi-angle architecture/design triangulation, cross-domain synthesis. Governing value: **fidelity over economy**.
- **`/auriga` (Operational campaigns):** Driving an enumerated action space (3+ build, fix, migration, or sweep units) to shipped behind mechanical gates. Governing value: **capability per dollar**.
- **`regula athanor run` (Recipe state machine):** Headless recipe execution (`instruments/athanor/`, invoked via `regula athanor run`; live catalog via `regula athanor recipes`) when an existing recipe fits cleanly or individual stages need nested subagent recursion.
- **Forge-lite (Single-agent below threshold):** Write one file to `forge/output/<topic>.md` with a summary section at the top and full analysis below; no handle and no manifest.

## Directory Structure

Always use per-pipeline subdirectories whenever a manifest exists (both manual orchestration and Athanor):

```
forge/
├── README.md                          # Subagent conventions (this file)
├── handles/{pipeline-name}/           # Compressed summaries / campaign reports (<500 words; gitignored)
│   ├── layer0-{concern-a}.md
│   ├── layer0-{concern-b}.md
│   └── layer1-synthesis.md
├── output/{pipeline-name}/            # Full analyses, evidence, and build logs (unlimited; .md tracked)
│   ├── layer0-{concern-a}.md
│   ├── layer0-{concern-b}.md
│   └── layer1-synthesis.md
├── sessions/                          # Operator pipeline & campaign manifests ({pipeline-name}.manifest.md)
├── proposals/                         # Staged doc-only proposals (pending -> applied/ or closed/)
└── recipes/                           # Reusable pipeline templates
```

Pipeline names and concern names are 2–4 word slugs in the precise editorial or engineering register (describing content focus, never agent identity). **Handle paths are single-writer:** every unit in a layer gets its own `layerN-{concern}` path.

---

## Conventions for Subagents

**You are reading this because your prompt includes a forge or auriga preamble. Follow these conventions exactly.**

### 1. Dual-Write, Handle First

Write your handle (`forge/handles/{pipeline}/layerN-{concern}.md`, max 500 words) **FIRST**, then write your full output (`forge/output/{pipeline}/layerN-{concern}.md`). Handle-first ordering guarantees the checkpoint survives if you hit a turn or quota limit.

- **In `/auriga` build campaigns (`role: builder`):** Your **very first action**, before any code analysis or editing, is to write a stub handle with `Status: started` and the unit's goal, then overwrite it with the final report once gates pass.
- **If a harness refuses a `Write` to a report path:** Do not route around it with shell redirects; place the complete artifact in your final response so the orchestrator can save it.

### 2. Frontmatter Contract (Both Files)

Every handle and full output begins with YAML frontmatter:

```yaml
---
type: forge
role: gatherer | analyst | synthesizer | distiller | builder | verifier
created: 'YYYY-MM-DD'
pipeline: pipeline-name-slug
recipe: custom | auriga | gather-synthesize | assay | deep-review | distill | copia
layer: 0
goal: "One-line purpose — ALWAYS quote the string if it contains colons"
triggered-by: operator
tags: [forge, recipe-name, role]
---
```

### 3. Handle Formats by Role

#### A. Epistemic / Research Handle (`gatherer` | `analyst` | `synthesizer` | `verifier`)

```markdown
# <Concern Name> — Handle

**Agent:** <agent-type> (Layer N)
**Timestamp:** YYYY-MM-DDTHH:MM:SSZ
**Full output:** forge/output/<pipeline>/layerN-<concern>.md
**Manifest:** forge/sessions/<pipeline>.manifest.md
**Sources:** <comma-separated input files or handles>
**Compression ops:** <which of adiectio / detractio / transmutatio / immutatio you applied>

## Key Findings
- **[Claim headline]** (`[measured]` | `[read in source: path:line]` | `[from doc: path]` | `[inferred]`): ...

## Recommendations
- ...

## Open Questions
- ...
```

**Mandatory Evidence-Tier Tags:** Every load-bearing claim in a handle MUST carry its evidence tier (`[measured]`, `[read in source]`, `[from doc]`, or `[inferred]`) and exact `file:line` or command exhibits. Never compress away the distinction between a documented claim and a live measurement.

##### Compression Operations (*Quadripartita Ratio*)

| Operation | Latin | What You Are Doing |
|---|---|---|
| **Addition** | *adiectio* | Adding context, cross-references, or implications not in the source |
| **Omission** | *detractio* | Stripping detail to essential findings |
| **Transposition** | *transmutatio* | Reordering by load-bearing priority rather than source sequence |
| **Substitution** | *immutatio* | Replacing clusters of evidence with structural category names |

**Compression floor (`△`):** When source material has irreducible texture where meaning IS the form (theological prose, Latin/Greek verse, voice documents), flag `**Irreducible:** <note>` or use the **Meditation Handle** variant (`## Observation`, `## Dwelling`, `## What Emerges`).

#### B. Operational Campaign Report Handle (`role: builder` under `recipe: auriga`)

```markdown
# <Unit Name> — Report

**Status:** complete | partial | blocked (<one line why>)
**Gates:** <each gate command -> PASS/FAIL, verbatim tail on FAIL>
**Diffstat:** <files touched, +/- lines>
**Owned files:** <list> · **Forbidden files touched:** NONE

## Decisions
- <judgment calls made, one line each>

## Foreign-file patches
- <ready-to-apply diffs for files outside Owned files, or "none">

## Deferrals
- <anything left undone with a named observable trigger, or "none">

## Open questions
- <questions for the integrator, or "none">
```

---

## Cross-Layer Reading & Pipeline Constraints

### Reading Completed Artifacts (Orchestrators & Downstream Layers)

- **In `/forge-master` (Epistemic pipelines):** **Default to reading full outputs (`forge/output/`).** Handles are checkpoints and quick-scan summaries; reading only handles when synthesizing throws away the verbatim quotes, `file:line` citations, and primary exhibits the upstream layer paid to gather. Read handles in place of outputs only under genuine context pressure (>70% window) or for quick triage.
- **In `/auriga` (Operational campaigns):** **Default to reading handles first (`forge/handles/`).** Because mechanical gates verify the code, the integrator reads the structured handle report and spot-dips full outputs only where `## Decisions` or `## Foreign-file patches` bear weight on integration.

### Three Independent Scaling Axes

1. **Topology (Domain-shaped):** No fixed cap on total agents, width, or depth. Shape the DAG to the problem.
2. **Concurrency (~5–7 per wave):** Dispatch parallel waves of ~5–7 agents to avoid API throttling and preserve an adaptive-prompting window between waves.
3. **Synthesizer Fan-In (~5–8 inputs per pass):** Past ~8 distinct inputs, a single synthesizer flattens nuance. Introduce intermediate synthesizers (`Gatherers -> Intermediate Synthesizers -> Final Synthesizer`) and keep unbroken handle-summary chains to depth $\le 2$ (using the skip-layer escape hatch to read full outputs when deeper).

---

## Agent Profiles for Pipeline & Campaign Roles

Canonical definitions live in `scripts/claude-code/agents/*.md` and are installed into `~/.claude/agents/` (`scripts/claude-code/install-seat.py`) and, where the house runs OMP, `~/.omp/agent/agents/`.

| Role / Profile | Primary Use | Tools |
|---|---|---|
| `forge-gatherer` | Layer-0 source & codebase compression into evidence-tiered handles | `Read, Glob, Grep, Bash, Write` (`+find`, `read-summarize: false` in OMP) |
| `forge-analyst` | Single-lens analytical pass over handles + source verification | `Read, Glob, Grep, Write` (`+find` in OMP) |
| `forge-synthesizer` | Multi-handle convergence, border resolution, emergence, and seam checks | `Read, Glob, Grep, Write` (`+find` in OMP) |
| `forge-distiller` | Terminal distillation of synthesis into `knowledge/`, `tasks/`, or skills with gate checks | `Read, Glob, Grep, Bash, Write, Edit` |
| `builder` | `/auriga` & `/oeconomia` file-partitioned implementation unit (stub-first, fence-honest, foreground-gated) | `Read, Glob, Grep, Bash, Write, Edit` (`+find, lsp` in OMP) |
| `verifier` | Independent adversarial verification (orthogonal probes, old-writer migration seeds, mutant rigor; **no `Edit`**) | `Read, Glob, Grep, Bash, Write` (`+find, lsp` in OMP) |
| `architect` | Structural design (`≡` / `Σ→1`), operation-space closure, and border discrimination | `Read, Glob, Grep, Bash, Write, Edit` (`+find, lsp` in OMP) |
| `reviewer` | Code diff review against the Law's bright lines and the Principle Lattice | `Read, Glob, Grep, Bash, Write` (`+find, lsp`, `spawns: scout` in OMP) |
| `scholar` | Original-language, primary-PDF (`pdftotext`/`PyMuPDF`), and web research | `Read, Glob, Grep, Bash, WebFetch, WebSearch, Write, Edit` |
| `explorer` | Deep end-to-end runtime & codebase tracing (entrypoints, state machines, doc-vs-code drift; **no `Edit`**) | `Read, Glob, Grep, Bash, Write` (`+find, lsp`, `read-summarize: false` in OMP) |
| `distiller` | Standalone post-work knowledge & org capture across all 7 house channels | `Read, Glob, Grep, Bash, Write, Edit` |

## Lifecycle

- `forge/handles/` is gitignored working scratch (snapshot before fix-rounds via `bun run scripts/forge-snapshot.ts snapshot <label>`).
- `forge/output/**/*.md` and `forge/sessions/*.manifest.md` are tracked in git; commit outputs at wave close using explicit file pathspecs (`git add <file>...`), never mid-wave while siblings are writing.
- Distill durable insights into `knowledge/`, `tasks/`, or `inbox/decisions/`, then move fully distilled manifests from `forge/sessions/` to `archive/provenance/`.
