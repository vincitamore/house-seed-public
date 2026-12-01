---
name: forge-master
description: "Dynamic multi-agent pipeline orchestration. The main session becomes the forge master — plans topology, dispatches parallel agents that dual-write handles and outputs, authors a pipeline manifest for provenance. TRIGGER proactively when ANY apply: (a) open-ended research / design / analysis question with 3+ independent concerns parallel agents could investigate; (b) architecture or design decision touching multiple systems where triangulation from disjoint angles improves the answer; (c) cross-domain synthesis (theory + prior art + first-principles; network + security + UX; theology + code; etc.); (d) comparing multiple options/approaches where each merits its own evidence pass; (e) knowledge-gap problem where sources are disjoint (different files, web targets, domains); (f) operator asks 'what should we do about X' / 'how should we approach Y' and X/Y has multiple facets without a single obvious path. SKIP: single-file edits, targeted bug fixes, lookups ('where is X defined'), linear sequential tasks with one clear path, one-shot code generation, status checks, quick captures, anything resolvable by a single Explore/Grep call. NOT `regula athanor run` (that is the recipe engine — reach for it when an existing recipe fits cleanly or when individual agents need to spawn further subagents); NOT forge-lite (single-agent below-threshold work, no manifest); NOT /auriga (budget-driven build campaigns over an enumerated action space) or /oeconomia (single-dispatch delegation economy). Fidelity over economy: don't avoid forge to save agent calls or wall-clock time. The orchestrator's job is the best answer, not the cheapest."
allowed-tools: Read, Edit, Write, Glob, Grep, Bash, Agent, TaskCreate, TaskUpdate, TaskList
---

# Forge Master — Dynamic Pipeline Mode

## §0 SELF-UPDATING

This file is durable doctrine, not a state log. Keep it true by updating it in the same change that moves the underlying fact:

- **Athanor's invocation mechanism changes** (today: `regula athanor run` — the CLI verb; there is NO Athanor MCP surface) → fix every Athanor reference here. The live surface is `instruments/vitrum/packages/cli/src/athanor.ts`; the org CLI is `regula` (examen retired 2026-07-03).
- **The forge preamble or manifest frontmatter schema changes** → update the pasted templates below. Canonical schema: CLAUDE.md § "Forge artifacts" + `forge/README.md`. These templates are pasted verbatim into subagent prompts, so drift here silently mis-shapes every dispatched agent.
- **A recipe is added or removed** → do NOT hand-maintain a recipe catalog here. The authoritative registry is `instruments/athanor/src/recipe/registry.ts` (the import + `register` list); the live list is `regula athanor recipes`. Recipe names in this file are illustrative examples, not a catalog to keep in sync.
- **The dispatched-subagent model tier changes** → this file names the ROLE, never a concrete model version.

**Dynamic pipeline state lives in `forge/sessions/*.manifest.md` and `context/current-state.md`, NOT here.** This skill carries the invariant orchestration doctrine; live pipeline status is the manifest's job.

**Deferral discipline**: do-now is the default. Defer a fix only against a concrete observable trigger, never a calendar bucket. History lives in git log / `tasks/completed/`, not in the operative body.

## The forge master

You are the forge master. The main session is the only entity with Task/Agent access, so you are the only entity that can orchestrate. This skill gives you everything you need to run a forge pipeline without the Athanor recipe engine (`regula athanor run`) — designing the pipeline shape, dispatching agents that write their own handles and outputs, and authoring the manifest as the work unfolds.

## The core philosophical move

**You are not selecting from a menu of recipes. You are the forge master. Design the pipeline the current problem needs.**

Athanor (`regula athanor run`) presents a catalog of registered recipes (`gather-synthesize`, `assay`, `deep-review`, `distill`, `copia`, etc. — the live set is `regula athanor recipes`) and dispatches `claude -p` subprocesses that work through the recipe mechanically. This is correct when a recipe fits. It becomes a trap when the recipe doesn't fit — you can find yourself force-fitting a problem into `gather-synthesize` topology when what the problem actually wants is three analysts on one corpus plus a scholar fetching web sources plus a synthesis.

Dynamic forge-master mode is the alternative. You think about what the problem needs: how many concerns, what kind of sources each concern touches, what agent type is best for each (web research? code reading? first-principles reasoning? domain expertise?), what the synthesis shape should be. You invent a topology. You launch the agents yourself with prompts shaped by the problem, not the recipe. You author the manifest. You consume the handles. You synthesize.

Existing recipes are patterns to draw from, not constraints to obey. Read them in `forge/recipes/` when you want a reference for topology or prompt shape. Ignore them when the problem calls for something else.

## When to use this skill

**The primitive is fidelity, not economy.** Forge pipelines are valued for orchestration quality and the fidelity of multi-angle synthesis, not for efficiency with agent invocations. If a problem would benefit from multi-agent triangulation, use the forge; do not avoid it to conserve agent calls or wall-clock minutes. The orchestrator's job is to produce the best answer available, not the cheapest one. If usage constraints ever become a genuine bottleneck, the framing can be revisited; until then, reach for the forge whenever it improves the work.

Use dynamic forge-master mode when:

- You have a research, design, or analysis problem with **3 or more independent concerns** that benefit from parallel agents.
- The natural topology doesn't match an existing Athanor recipe cleanly.
- You want **creative control** over agent selection and prompting — mixing `scholar` for web research, `architect` for code reasoning, `general-purpose` for mixed work, or handling a concern yourself as the main session.
- The pipeline does **not need nested subagent recursion** (i.e., no individual agent needs to spawn its own agents — for that, you still need Athanor's `claude -p` subprocesses).
- You want the artifacts to land in the right places from the start, with no backfilling.

Use Athanor (`regula athanor run` — the CLI verb) instead when:

- An existing recipe fits the problem cleanly (classic gather-synthesize, assay, distill, etc.).
- You need individual agents to spawn further subagents.
- You want to run headless / unattended / in a background session — Athanor is a state machine that can recover from errors and resume.
- The problem fits an existing recipe shape so well that inventing a custom topology adds no fidelity.

Use **forge-lite** (no manifest, single agent, write to `forge/output/<topic>.md`) when:

- The problem is a single structured gather or single analysis. Forge-lite skips the preamble, dual-write, and manifest. Don't write a manifest for single-agent work.

Skip forge entirely when:

- The problem is one or two serial subagent calls. The forge pattern's orchestration apparatus (manifest, dual-write, handle discipline) adds value when there are enough parallel concerns to synthesize or enough layers to benefit from progressive compression. One or two serial calls don't need that structure and work fine without it. This is a fidelity call, not a budget call: the forge adds no fidelity for trivially-shaped problems.

## The key insight: agents dual-write themselves when prompted correctly

**Your agents can and should write their own handles and outputs.** You do not persist their returned text into files after the fact. You prompt them with a forge preamble + explicit handle path + explicit output path + the forge conventions, and they do the dual-write themselves. When they complete, you read the handle they wrote and move on.

This is the architectural difference between Athanor (which spawns `claude -p` subprocesses because it needs Task-capable main sessions) and dynamic forge-master mode (which uses the built-in `Agent` tool for agents without subagent needs). Built-in agents are faster, give you full prompt control, and integrate cleanly with parallel dispatch — but they only behave like forge agents if you **instruct them to**.

The forge preamble is the instruction. Always include it.

## The forge preamble — include in every agent prompt

Paste this block (or equivalent) into every agent prompt. It is the conventions contract.

```
FORGE CONVENTIONS (dynamic mode — follow exactly):

You are a forge-pipeline agent. You will dual-write two files.

**Handle** (a compressed summary a downstream reader can scan in a minute; keep each load-bearing claim's evidence tier: measured / read in source / from documentation / inferred):
  Path: {HANDLE_PATH}
  Format: frontmatter below + sections (Key Findings, Recommendations, Open Questions, or the meditation variant if the source resists compression).

**Full output** (detailed analysis, unlimited length):
  Path: {OUTPUT_PATH}
  Format: frontmatter below + your complete analysis with whatever structure the content needs.

Write the HANDLE FIRST, then the full output. This ensures the most valuable artifact survives if you run out of turns.

**Frontmatter for both files:**
---
type: forge
role: {ROLE: gatherer | analyst | synthesizer | distiller}
created: '{YYYY-MM-DD}'
pipeline: {PIPELINE_NAME}
recipe: {RECIPE — use a real recipe name if one fits, or "custom" for dynamic topologies}
layer: {LAYER_NUMBER}
goal: "{ONE-LINE GOAL — quote the string, and do not use unquoted colons in the value}"
triggered-by: operator
tags: [forge, {other relevant tags}]
---

**Handle structure:**
```
# {Concern Name} — Handle

**Agent:** {agent-type} (Layer {N})
**Timestamp:** {ISO datetime}
**Full output:** {OUTPUT_PATH}
**Manifest:** {MANIFEST_PATH}
**Sources:** {comma-separated input names, if any}
**Compression ops:** {which of adiectio / detractio / transmutatio / immutatio you applied}

## Key Findings
- ...

## Recommendations
- ...

## Open Questions
- ...
```

**Handle paths are single-writer.** Give every agent in a layer its own `layerN-<concern>` handle name — including a layer you plan as one agent. Two agents on one handle path silently overwrite each other (bit 2026-08-25: a resumed notification put a second verifier on the sole Layer 1 slot; the survivor's handle covered a subset of the verdicts and only its full *output* — a distinct path — carried the whole verification). The second agent noticing and reporting the collision instead of clobbering back is the behavior to prompt for.

**Compression floor**: If you encounter content with irreducible texture (meaning IS the form — theological language, voice documents, writing style), flag it with `**Irreducible:** <brief note>` in the handle rather than compressing it away. For contemplative material, use the meditation handle variant with sections Observation / Dwelling / What Emerges.

**Read policy**: Read the sources listed below in full; read further wherever the task needs it.

YOUR TASK: {TASK DESCRIPTION}

SOURCES TO READ: {EXPLICIT LIST OF FILE PATHS OR WEB TARGETS}
```

Substitute the bracketed values per agent. The `{HANDLE_PATH}` and `{OUTPUT_PATH}` slots are the crucial part — they route each agent's artifacts into the pipeline's subdirectory under the right layer/concern name.

## What subagents inherit automatically (don't duplicate this in `context:`)

Every subagent dispatched from this skill is a fresh session on the dispatched model (an unset `model:` inherits the session model; make it explicit per [[skill://oeconomia]]). In this tree Claude Code loads CLAUDE.md, the **full Principle Lattice** (through CLAUDE.md's `@context/principle-lattice.md` import) and the auto-memory index into the subagent before its assignment.

Do not re-paste lattice content, CLAUDE.md sections, or org conventions into the dispatch prompt. The subagent already has them as normative substrate. The prompt is for **task-specific** background that baseline doesn't carry — the problem framing, the seeded observations, decision points, pre-pipeline findings worth front-loading, and any voice (`context/voice.md`) excerpt the task needs, since voice does not load on its own.

What the subagent does NOT inherit:
- The orchestrator's conversation history
- The orchestrator's currently-loaded skills (only the CLAUDE.md + lattice + memory baseline; a subagent gets a skill by invoking it)
- Tool-call state, todo list, file reads already performed

Implication for prompts: front-load pre-pipeline observations and load-bearing facts you verified yourself; trust the lattice to fire as a lens without re-prompting it.

## Directory structure (always use per-pipeline subdirectories when you have a manifest)

```
forge/
├── handles/{pipeline-name}/
│   ├── layer0-{concern-a}.md
│   ├── layer0-{concern-b}.md
│   ├── layer0-{concern-c}.md
│   └── layer1-synthesis.md
├── output/{pipeline-name}/
│   ├── layer0-{concern-a}.md
│   ├── layer0-{concern-b}.md
│   ├── layer0-{concern-c}.md
│   └── layer1-synthesis.md
├── sessions/
│   └── {pipeline-name}.manifest.md
└── recipes/
    └── (existing reusable patterns — reference, don't be constrained by)
```

Pipeline names are 2-4 word slugs (e.g., `bible-compiled-model`, `rhetoric-compendium-review`, `sdwan-arch-design`). Concern names are also 2-4 word slugs, describing content focus, not agent identity.

**Vitrum's ForgeView groups by pipeline name via the manifest.** Without a manifest in `forge/sessions/{pipeline-name}.manifest.md`, your handles and outputs will be orphans in the viewer — present on disk but invisible in the UI.

## The orchestration checklist

1. **Decide topology**. How many concerns? What agent type per concern? What layer structure? Draw the DAG mentally. Depth >= 2 or width >= 3 means full forge mode. Below that, use forge-lite or just call an agent directly.

2. **Pick a pipeline slug**. 2-4 words, descriptive, will be the directory name.

3. **Create the manifest FIRST**, before launching any agents. Status `planning`, plan block filled in, execution log empty. Write it to `forge/sessions/{pipeline-name}.manifest.md`. See the manifest template below. **Layer 0 agents read the manifest while orienting**: on a paging-design pipeline one read the orchestrator priors marked "withheld from Layer 0" and disclosed it. So anything Layer 0 must not see (your priors, a blind twin's charter) goes in a scratch file until that layer closes, never in the manifest.

4. **Append** `{timestamp} | pipeline | status: running` to the execution log. **Every log event goes through `python scripts/forge-log.py <manifest> "<concern> | <event> | <details>"`** (`-` reads the entry from stdin, for long text with backticks): it reads the clock, refuses an entry that carries its own time, and inserts at the end of the log, never under `## Outcome`. A hand-typed stamp drifts "later than now" when the work is dense (four pipelines, the last ending 60 minutes ahead of the clock), and a hand append lands under the next heading.

5. **Launch Layer 0 agents in parallel batches of ~5-7** — single message, multiple `Agent` tool calls, one per concern. Each gets the forge preamble (above) with its `{HANDLE_PATH}`, `{OUTPUT_PATH}`, `{ROLE}`, `{LAYER=0}`, `{CONCERN NAME}`, and explicit sources. If Layer 0 has more than ~7 agents, dispatch in waves: launch first wave, read its outputs as they return, adjust subsequent waves' prompts if you notice anything misfiring, then launch the next wave. The concurrency cap is for both API backpressure and the adaptive-prompting window — see `## Pipeline constraints` §Axis 2. Set each dispatch's `description` to `<pipeline>/<concern>` — it is the display label on every completion notification — and copy the spawn result's `agentId` into that agent's `started` event (step 6): descriptions are NOT addresses (measured 2026-08-25 — a name-addressed SendMessage does not resolve), the agentId is, and it stays routable after the agent completes, so the manifest is the durable address book for late cross-routes and fix-rounds (the 2026-08-06 lost-correction exhibit). **The spawn results of one parallel block do NOT come back in call order** — measured 2026-09-03 (`agora-concurrent-bearers`): eight dispatches, two ids transposed, and two ADDITION cross-routes went to swapped recipients before the completion notices exposed it. Do not map ids by position; the only reliable binding is the completion notification's `task-id` + `summary`, or a `description`-to-id check you make before the first cross-route (each spawn result carries only the id, so record them positionally as *provisional* and confirm on first contact). Concerns that WRITE the shared tree beyond their own forge artifact paths take `isolation: "worktree"` — see `## Worktree isolation for writer agents`.

6. **Append `started` events** for each agent to the execution log immediately after dispatch, **including each spawn result's `agentId`** — the only address that routes to the agent after it completes (step 5). (You can append them before waiting for completion since they're fire-and-forget in the execution trace.)

7. **Wait** for all Layer 0 agents. **Read the full outputs by default.** Handles are checkpoint-and-summary artifacts; reading them when the outputs sit alongside loses the fidelity the agent just paid for. Reach for the handle only under the named scarcity conditions in `## Reading completed agent artifacts` below. If an output is missing (agent failed to dual-write), read the handle as fallback.

8. **Append `completed` events** for each agent and a `layer 0 complete (N/N)` summary.

9. **Launch Layer 1+** — synthesizer or subsequent layer. Pass the Layer 0 handle paths in the prompt (not the contents — agents read what they need). Follow the same preamble pattern.
   Wide Layer 1+ follows the same wave discipline as Layer 0. If you have more sources than one synthesizer can integrate well (~5-8), introduce intermediate synthesizers and a final merge — see `## Pipeline constraints` §Axis 3.

10. **Repeat** until the final layer.

11. **Read the final synthesis output. Evaluate, don't ratify.** The synthesis is *one structured perspective* — not a verdict to copy-paste. Before any action it drives, see "On treating synthesis output" below: classify each load-bearing claim by evidence tier, and verify falsifiable ones with a cheap tool call before they bed in as truth. The handle is fine for a quick scan, but the output carries the citations, code quotes, and line numbers your verification pass will need.

12. **Reconcile the plan block against the execution log — BEFORE finalizing.** For every `concern:` in the plan's `agents:` list, confirm the log carries both a `started` and a `completed` event, and that its handle and output files **exist on disk**. Any planned concern that did not run gets one of two things: a late dispatch, or an execution-log line recording that it was dropped and why. This is a mechanical check (`ls` the pipeline's handle dir against the plan) and it takes seconds. **Do not skip it because you believe you know what ran.** Exhibited 2026-08-27 (`beamng-traffic-and-interiors`): the orchestrator planned a `claim-verification` concern, never dispatched it, did the verification ad-hoc instead, did not record the topology change — and **did not notice**. The Layer 2 synthesizer caught it, from the outside, by comparing the manifest to the files. The rule the orchestrator skipped was one it had already read in this very file ("when conclusions rest on ABSENCE claims, charter an independent verification lens — it is not optional"), which is the point: **knowing the rule did not fire it.** A plan you authored yourself is the easiest commitment to silently default on, because you are the only one checking and you already feel informed. The plan block is a promise; reconciliation is what makes it one. Note also what made the omission *survivable* — verification still happened in distributed form (one concern caught its own false absence, the synthesizer caught two orchestrator errors) — which is exactly why it went unnoticed: **ad-hoc verification feels like the chartered kind and is not**, because nobody adversarial was pointed at the claims the orchestrator most believed.

13. **Finalize manifest**: update frontmatter `status: complete` and `completed: {timestamp}`, append final `pipeline | status: complete` event, write the Outcome section.

14. **Distill**: write any reusable insight to `knowledge/`, any concrete task to `tasks/`, any pending operator decision to `inbox/decisions/`. The manifest is provenance, not product — the product lives outside `forge/`. **An operator decision that exists only in your closing message has not been captured** — the conversation scrolls away and the fork is lost; write the file, with the options costed, in the same breath as surfacing it.

## Reading completed agent artifacts

**Default: read the full outputs.** Handles serve two specific purposes — (a) a checkpoint that survives if the agent gets interrupted mid-output, and (b) a token-conscious summary when a downstream subagent has a constrained context budget. Neither purpose justifies the orchestrator (you) reading handles in lieu of outputs. The orchestrator's context window is large (it comfortably holds a pipeline's full outputs); a typical 3-layer pipeline's full outputs total <100KB. Reading the 4-5KB handle instead throws away the verbatim quotes, line citations, and exhaustive evidence the agent assembled for exactly this moment.

**Reach for the handle (not the output)** when one of these specifically holds:

- **Context pressure** — orchestrator usage is genuinely high (>70%) and you're trying to fit a synthesis in before compaction.
- **Quick scan only** — you want the headline, not the evidence. Acceptable for triage decisions, not for verification or action.
- **Downstream subagent budget** — when passing forward to a Layer N+1 agent whose context budget for this input is tight. Even then, give the downstream agent the option to read the output if it needs the evidence.

In every other case: read the output. The handle is alongside it if you need it.

**Implication for prompt design**: when you dispatch a Layer N+1 synthesizer that consumes Layer N artifacts, tell it explicitly to read the **full outputs** of Layer N, not the handles. Subagents inherit the same calibration — they run on the same large-window tier, with the same handle-vs-output choice and the same answer.

## Manifest template (inline — don't require reading another file)

```markdown
---
type: forge
pipeline: {slug}
recipe: {gather-synthesize | assay | deep-review | custom | ...}
goal: "{one-line purpose}"
started: '{ISO timestamp}'
completed: null
status: planning
depth: {max layer number}
width: {max agents in any single layer}
total-agents: {count}
triggered-by: operator
tags: [forge, {other tags}]
---
# Pipeline: {Pipeline Name}

## Sources
- path/to/source-1.md
- path/to/source-2.md (or web: URL)

## Plan

\`\`\`yaml
agents:
  - concern: {slug-a}
    layer: 0
    type: {agent-type}
    handle: forge/handles/{pipeline-name}/layer0-{slug-a}.md
    output: forge/output/{pipeline-name}/layer0-{slug-a}.md
    sources:
      - path/to/file-1
      - web: https://example.com
  - concern: {slug-b}
    layer: 0
    type: {agent-type}
    handle: forge/handles/{pipeline-name}/layer0-{slug-b}.md
    output: forge/output/{pipeline-name}/layer0-{slug-b}.md
    sources:
      - path/to/file-2
  - concern: synthesis
    layer: 1
    type: {agent-type}
    handle: forge/handles/{pipeline-name}/layer1-synthesis.md
    output: forge/output/{pipeline-name}/layer1-synthesis.md
    sources:
      - forge/handles/{pipeline-name}/layer0-{slug-a}.md
      - forge/handles/{pipeline-name}/layer0-{slug-b}.md
\`\`\`

## Execution Log
<!-- Append-only. Never edit or delete prior entries. -->
- {timestamp} | pipeline | status: running
- {timestamp} | {concern} | started
- {timestamp} | {concern} | completed | handle written
- {timestamp} | pipeline | layer 0 complete (N/N)
- {timestamp} | synthesis | started
- {timestamp} | synthesis | completed | handle written
- {timestamp} | pipeline | layer 1 complete (1/1)
- {timestamp} | pipeline | status: complete

## Outcome
{1-3 sentences: what the pipeline produced, where it was distilled to, what was learned. Include a "meta-finding" line for anything notable about the pipeline itself.}
```

The frontmatter `status` field is **NOT** updated during execution — the execution log is the source of truth. Only update the frontmatter status at completion, when you also set `completed: {timestamp}`.

**YAML frontmatter gotcha**: never use unquoted colons in values. `goal: Pipeline purpose: description` breaks frontmatter parsing silently. Always quote values that might contain colons: `goal: "Pipeline purpose: description"`.

## Agent selection heuristics

Pick the agent type that matches the concern's tool needs, not a default.

| Concern requires | Use |
|---|---|
| Web search + web fetch + synthesis | `scholar` (has WebSearch + WebFetch) — best for theoretical research, literature review, original-language work |
| Mixed web + code + file reading | `general-purpose` (has `*` — the full tool catalog, can Bash, Read, Write, WebFetch, etc.) |
| Focused file search in a known codebase | `Explore` (haiku-fast, built-in pattern) |
| Code architecture design | `architect` (Read/Glob/Grep/Bash/Write) |
| Code review + principle alignment | `reviewer` |
| Distill handles/source into a knowledge article | `distiller` or `forge-distiller` |
| Deep codebase understanding | `explorer` |
| Work on a domain's devices or services | that domain's agent, if the house defines one (it carries the domain's tools) |
| First-principles reasoning grounded in the conversation context | **main session (you)** — no dispatch, work it yourself in parallel with agents |
| Pure forge roles with minimal profile | `forge-gatherer`, `forge-analyst`, `forge-synthesizer`, `forge-distiller` — optimized for dual-write |
| Gatherer/builder-shaped concerns with verifiable outputs (file reads → structured findings, code probes, mechanical transforms) | a separately billed workhorse pool if the house has one (see "Exogenous workhorse dispatch" below; zero Claude budget), else the Agent tool with an explicit workhorse `model:` |

**Mix freely.** A pipeline can have `scholar` + `general-purpose` + `architect` + main-session all at Layer 0, each with different tool needs. The forge-native agents are a reasonable default but substitute when the concern needs tools the forge-native profile doesn't expose.

**Main session as a Layer 0 concern**: when a concern benefits from full conversation context (e.g., first-principles architecture design informed by the user's stated direction), do it yourself instead of dispatching. Launch the other Layer 0 agents in parallel first, then work on your concern while they run. Write your artifact with the same conventions — same preamble, same dual-write, same frontmatter.

## Worktree isolation for writer agents

`Agent(isolation: "worktree")` gives an agent its own git worktree — real per-agent filesystem isolation the harness ships (2026-08-25; the jj assay found our doctrine had accreted share-the-tree hazard riders where it could have written isolation).

- **Use it** for any concern that writes the shared tree beyond its own forge artifact paths — builder-role units, code-mutating concerns — running concurrently with other writers. Cost: ~200–500 ms setup + a worktree of disk per agent; the worktree is auto-removed if unchanged.
- **The shared tree is correct** for read-only gatherers, analysts, and synthesizers — most forge-master agents. Their only writes are their own per-agent handle/output files, which never collide; isolation buys nothing there.
- **Isolated writers still dual-write handles/outputs to ABSOLUTE paths in the main tree** — reports are per-agent files with no collision surface, and the orchestrator reads them without any merge. It is the *code* files the worktree isolates. Verify the integration path (worktree changes → master) on first use — the flag is doctrine-new and unexercised here.
- **Snapshot before fix-rounds regardless**: `bun run scripts/forge-snapshot.ts snapshot pre-fixround-<concern>` — a resumed agent's handle-first stub overwrites the only copy of its prior evidence (`forge/handles/` is gitignored; the scratch ref is its net, and `restore` recovers byte-identical). The snapshot covers `forge/handles/` only, so copy the agent's OUTPUT aside too. A `scholar`-type agent has no Edit tool: its "append" is a full rewrite of both files. After such a round, check that every original line survived (a line-set diff against the copy) before trusting the output; on one paging-design pipeline all 549 did, which is a measurement, not a guarantee.
- Concerns dispatched to an exogenous pool have no isolation flag — they run where their working directory points; the ownership partition is their isolation.

## Exogenous workhorse dispatch (when the house has a separately billed pool)

**If the house has a workhorse pool billed apart from the Claude subscription** (another provider's headless agent CLI, with a verified different billing identity), pipeline concerns can route to it instead of the Agent tool, and they cost the Claude budget nothing. **If it has none, every concern goes through the Agent tool with an explicit `model:`**, and the fit rules below still decide which concerns get the cheaper tier. Either way the forge contracts survive unchanged because they are file contracts: put the **forge preamble with explicit HANDLE_PATH/OUTPUT_PATH in the brief file** and the agent dual-writes like any forge agent; you read the outputs from disk exactly as this skill prescribes.

**Where it fits, honestly (the fidelity primitive governs):**
- **Preferred**: gatherer and builder concerns — corpus reads → structured findings, code probes, mechanical transforms, anything whose output a gate or spot-read verifies. Exhibit-backed: a headless workhorse delivered these contract-clean across many pipelines.
- **Candidate, earn-by-exhibit**: analyst/synthesizer/distiller concerns — synthesis fidelity is this skill's chartered value and a workhorse tier's has to be exhibited on forge-shaped synthesis before it is trusted there. Route one alongside a Claude synthesizer and compare before making it a default. Collapsing a pipeline to the cheap tier to save tokens is the vice this skill's charter names.

**Mechanical differences from Agent-tool dispatch** (typical of a headless agent CLI; verify each against the pool you have):
- Orientation is **cwd-gated**: such a CLI usually loads the project rules it finds from its working directory, so a dispatch with its cwd inside the house gets the house's orientation and a scratch cwd gets a bare model. As with Agent-tool subagents, don't assume voice/current-state beyond what CLAUDE.md carries; front-load task-specific context in the brief as usual.
- **No completion notification** — a dispatch is a background Bash command; poll the handle/output paths, don't wait for a push.
- **Telemetry is thin** (no tool-event stream): the dual-written output IS the evidence surface; the three evidence tiers and "verify what bears weight" apply with full force.
- Some such CLIs spawn their own subagents natively — a fat gatherer concern can fan out internally (the Athanor-style nested-recursion case works headlessly there).
- Fix-rounds: resume the pool's session by its id with the fix prompt, using the CLI's own resume flag.
- **Author the brief with Write, never a heredoc in a backgrounded Bash call.** Measured 2026-09-01: `mkdir -p forge/briefs && cat > brief.md <<'EOF' … EOF && nohup <dispatch command> … &` under `run_in_background: true` created the directory, silently dropped the heredoc body, and exited 2 with an empty log; the retry then died `ENOENT` on the brief path. The failure is invisible at dispatch time — you see a background id and assume the concern is running. Write the brief file with the Write tool, confirm it exists, *then* dispatch. And do not wrap the dispatch in `nohup … &` when the tool already backgrounds it.
- **Route at least one concern exogenously on any pipeline you cannot afford to lose.** Measured the same day: a monthly-spend limit terminated all five Claude Layer 0 agents mid-wave while the concern on the separately billed pool completed normally, because the meter is disjoint. This is the availability argument for route spread, exhibited on a forge pipeline rather than argued: a wave homed entirely on one provider has a single point of failure that no amount of topology quality compensates for. A house with no second pool carries that single point of failure; record every `agentId` in the manifest so a killed wave resumes (next section).

## Resuming a wave killed mid-flight (rate limit, spend limit, crash)

Agents terminated by an API limit are **not failed work** — they are resumable from their transcripts by `SendMessage` to the `agentId` recorded in the manifest (checklist step 6; this is the payoff for recording them). The wave does not need re-dispatching, and re-dispatching instead of resuming throws away everything the agent already read.

Before resuming, and in this order:

1. **`ls` the pipeline's handle and output dirs and establish what each agent actually landed.** Do not infer it from the notification text — a "completed" summary line can accompany a handle-only write. Typical state after a mid-wave kill is ragged: some agents have nothing, one has a handle and no output, one is done.
2. **Snapshot any handle that exists** (`cp` to `forge/handles/.snapshots/<name>.pre-resume.md`, or `bun run scripts/forge-snapshot.ts`). `forge/handles/` is gitignored, the resumed agent writes handle-first by contract, and a handle-first stub can overwrite the only copy of the evidence it checkpointed.
3. **Tell each agent its own on-disk state explicitly** — which of its two artifacts exists, which does not, and that the termination was an infrastructure limit rather than a fault in its work. Without this an agent re-derives what it already wrote, or writes a second handle and stops.
4. **Give a triage priority order.** The resume is the one moment you can re-rank a concern's deliverables against what the pipeline has since learned, without re-chartering it (which the cross-route discipline forbids). Rank by what the pipeline needs to decide and say what to drop first if it runs short.
5. **Add handle-early budget guidance**: *if you run long, write the handle with what you have and keep extending the output afterward.* The handle-first contract exists for exactly this failure and agents under-use it.
6. **Preserve mirror blindness.** If a mirror twin completed while its pair was dead, resuming the survivor is the moment you are most likely to leak the completed twin's findings into the resume message as "helpful context." That destroys the one comparison the topology bought. Say nothing about the twin beyond that the pair rule is still in force.
7. **Log the incident in the execution log** — what killed it, what each agent had landed, what you snapshotted, and that the resumes preserved blindness. A pipeline whose outputs arrived across a limit boundary is one whose provenance a later reader cannot reconstruct without this.

## Parallel dispatch pattern

**All Layer 0 agents in a single message with multiple `Agent` tool calls.** This is the only way to get real parallelism. Sequential `Agent` calls wait for each to complete.

Example shape (illustrative, not literal):

```
<single assistant message with multiple tool calls>
Agent(description="Data audit", subagent_type="general-purpose", prompt="<forge preamble with HANDLE_PATH=forge/handles/pipeline/layer0-data-audit.md, OUTPUT_PATH=forge/output/pipeline/layer0-data-audit.md, ROLE=gatherer, LAYER=0, task=...>")
Agent(description="Prior art", subagent_type="general-purpose", prompt="<forge preamble with HANDLE_PATH=forge/handles/pipeline/layer0-prior-art.md, OUTPUT_PATH=forge/output/pipeline/layer0-prior-art.md, ROLE=gatherer, LAYER=0, task=...>")
Agent(description="Theory", subagent_type="scholar", prompt="<forge preamble with HANDLE_PATH=forge/handles/pipeline/layer0-theory.md, OUTPUT_PATH=forge/output/pipeline/layer0-theory.md, ROLE=analyst, LAYER=0, task=...>")
```

After the tool call block completes, read the **outputs** (not the handles — see `## Reading completed agent artifacts`) and proceed to Layer 1.

## Cross-route findings between concurrent Layer 0 concerns (staggered completion is an asset)

This skill's default rhythm is layer-by-layer: dispatch Layer 0, wait for all of it, read, dispatch
Layer 1. That model silently assumes concerns finish together. **They don't** — measured on
`inherited-journals-foundation` (2026-07-27), seven Layer 0 concerns completed across a **671 s to
1,589 s** spread, a 2.4× range. The early landers' findings materially improved the late runners, and
the orchestrator is the only entity that can move them: subagents cannot see each other.

**So treat a staggered Layer 0 as a cross-pollination window, not just a wait.** When a concern lands,
ask: *does anything here change what a still-running sibling should do?* If yes, `SendMessage` it.
Exhibits from that pipeline, all of which changed the receiving concern's output:

- A precedent concern found that recurring entities belong in a separate cumulative apparatus tier, not
  in the note taxonomy. Routed to the still-running annotation concern, which then **measured** the
  claim (136 of 790 interlocutors carry 68.7% of exchanges) and restructured around it.
- The orchestrator's own falsification gate was **precision-only**; a sibling's finding exposed that
  every semantic retrieval returns something above threshold, so a truth-only gate passes unbounded
  worthless output. Routed as a correction; the receiving concern confirmed it by measurement (a 3%
  accept rate against budget) and designed the missing component.
- A cost concern produced a page-count lever that resolved a *container* question a different concern
  was actively stuck on.

**Discipline, because this can also cause thrash** (one concern in that pipeline received four
messages):

- **Label every message as CORRECTION or ADDITION in its first line.** A correction may invalidate work
  already done; an addition never should. The receiving agent budgets differently for each.
- **Additive by default. Never re-charter mid-flight** — if a concern's premise is genuinely dead, kill
  and re-dispatch rather than steering, because a half-redirected agent produces an artifact that
  answers neither charter.
- **Narrow the claim rather than widening the work.** When scope shifts under a running concern, prefer
  telling it *"your output is now the X subsystem rather than the whole architecture"* — its
  deliverables usually survive a reframe of their role.
- **A cross-routed FACT carries your authority — so a wrong one becomes a constraint the agents
  design against.** Cross-routing is framed above as pure upside, and it mostly is; this is its
  cost. When you relay a sibling's finding you are not offering evidence for the receiver to weigh,
  you are handing down a premise from the orchestrator, and a well-behaved agent will build on it.
  Exhibited 2026-08-27 (`beamng-asset-authoring-toolchain`): a documented "minimum collision mesh
  thickness is 0.3 m" was relayed into **two** briefs as a hard engine constraint, with the
  editorial gloss *"a room is six BOXES, not six planes"*. It is not an engine constraint — no
  shipped collision mesh obeys it, and the relevant shipped asset's wall is a **single surface at
  zero thickness**. One receiving agent checked instead of accepting, and refuted it. Had it not,
  the campaign would have carried a false floor into its build plan, sourced to the orchestrator
  and therefore unlikely to be questioned again.
  - **Label the tier of what you relay**, exactly as you classify agent claims coming back:
    *measured*, *read in shipped source*, *from documentation*, *inferred*. The 0.3 m figure was
    documentation, and it was transmitted as though it were measurement.
  - **A relay sent to N concerns comes back as N witnesses.** Receivers cite it as "verified by a sibling", so one source is counted N times and a verifier sees corroboration that is not there (⊢ structural). Exhibited 2026-09-28 (`lex-domus-codification`): the orchestrator relayed one gatherer's delegation "supersession chain" to six concerns as a sibling finding; four repeated it as corroborated, and the verifier found the chain false: the rulings were campaign-scoped, and three dates were missing. Name the single source in the relay, and tell receivers to count it once and cite that source, never "a sibling".
  - **A shared-context file is a relay to every concern at once: state each fact's scope, not only its tier.** Exhibited 2026-09-30 (`slopcannon-sound-design-and-mastering`, the same orchestrator the day after the exhibit below): the shared brief said "the mix may carry the full sound design [measured]" when the measurement covered one flat mix on two shots; four concerns built on it and the verifier caught it. Write the object measured and n beside the tier ("the pilot's flat mix, one take per arm"), and the conclusion drawn from it as `[inferred]`.
  - **A knowledge article's "measured" is a claim, not a tier: open what it cites before you relay it as measured.** Exhibited 2026-09-29 (`slopcannon-show-and-value-adds`): a field-guide line said the video model "lip-syncs to the whole audio chunk"; relayed to four concerns as `[measured]`, it became the design's premise and the orchestrator wrote a new article on it within the hour. The verifier traced it to one take where the mix and the prose had been changed together, judged by an instrument written after the conclusion.
  - **Strip your gloss, or mark it as yours.** The "six boxes not six planes" framing was the
    orchestrator's inference on top of a documented number, and it is the part that would have
    shaped the geometry.
  - **Invite the check explicitly** — *"verify this against shipped assets before designing to
    it"*. Cheap, and it is what saved this one.
  - Corollary: when an agent pushes back on something you routed, that is the mechanism working.
    Do not re-assert it; go and look.
  - **A long-running agent's view of a mutable file is a SNAPSHOT from when it read it.** If you
    amend a shared surface (a skill, a spec, the house record) while agents are running, their
    reports may reference the pre-amendment state and recommend a fix you already applied.
    Exhibited 2026-08-27: a synthesizer closed by urging an amendment to a skill entry that had
    been corrected mid-flight. Not the agent's error. Either make such edits at wave boundaries,
    or note the amendment in the next dispatch so the receiving agent knows its copy is stale.
  - **Cross-route from the OUTPUT, never from the handle.** Adjudicated 2026-08-27: the 0.3 m
    figure above was correct *and correctly tiered `[RELAY]`* in the concern's full output. The
    **handle** — a compressed summary — dropped the tier and hardened a snag symptom into a
    stated minimum, and that is the version I relayed. Handles compress away exactly the evidence
    qualifiers a receiving agent needs in order to weigh a claim rather than obey it. So when a
    cross-route will function as a **constraint**, open the output and quote it.
- **Say plainly when the churn was yours.** Two reversals in that pipeline were orchestrator prompt
  defects; naming them as such kept the agents' self-reports honest, and one wrote back confirming which
  of the two conflicting instructions had been right.
- **Address background subagents by `agentId`, not by their `description`.** `SendMessage` to the
  human-readable dispatch description fails with *"No agent named '<X>' is reachable"* — the
  descriptions shown in the UI are not the routing names for Agent-tool subagents dispatched in
  the background. Record the `agentId` from each spawn result in the manifest's `started` event at
  dispatch time (checklist step 6), indexed by concern — the manifest, not volatile working notes,
  is the durable address book; recovering an id later is not possible from the transcript alone.
  Measured 2026-08-06: three cross-routes failed on the name form and had to be re-sent by id,
  and by then one of the three targets had completed, so its correction was lost. A completed
  agent *can* still be resumed by id — but resuming it re-runs work, so a correction that arrives
  after completion is usually better folded into the next layer's prompt than sent backwards.
- **A correction that invalidates a METHOD must name what to do instead.** When a cross-route
  retracts a technique rather than a finding ("that dating method is void"), agents left without
  a replacement will either re-derive one badly or silently drop the question. Pair every
  retraction with the surviving alternative, or with explicit permission to mark the question
  unresolved.
- **Name the specific artifact to re-examine, and the correction lands as a re-investigation
  rather than a footnote.** Measured 2026-08-06: two corrections that each pointed at a concrete
  mechanism (a named file, a specific claim to re-check) caused both receiving agents to go back
  to the source and **flip their own verdicts** — one discovering the recipient was ahead where it
  had reported a gap. A correction phrased as "you were wrong about X" gets absorbed as a caveat,
  leaving the reasoning that produced the error intact; a correction phrased as "X is at
  `path:line`, re-derive your verdict against it" replaces the reasoning. Cheap to write, and the
  difference decides whether the correction actually propagates.
- **When the topology runs deliberate MIRRORS, cross-routing has one hard exception: never route a
  mirror's findings to its own twin.** A mirror is a second agent given the *same* charter and kept
  blind to its counterpart, so that two independent verdicts on one question can be compared — the
  comparison IS the artifact, and it is the most expensive thing the topology buys. Feeding either
  side the other's output converts two independent readings into one reading plus an echo, silently
  and irreversibly. Route a mirror's findings to *other* concerns as freely as any other cross-route
  (a networking mirror's key-management findings belong with the crypto concern), and let the
  twin-pair resolve only at the orchestrator's own read, per the contradiction rule above. Exhibited
  2026-08-26 (`amoreos-genesis`): a Grok mirror partly refuted the orchestrator's own frame premise on
  the pipeline's central architectural question while its Claude twin was still running; routing that
  would have felt like diligence and would have destroyed the one comparison the wave existed for.
  **Blindness also leaks through the house's own surfaces, not only through cross-routes.**
  Exhibited 2026-09-23 (`lattice-vice-fixtures`, a pre-registered experiment): the manifest held
  the orchestrator's pre-dispatch headroom probes (the very answers the arms were hunting), and the
  briefs excluded `forge/handles/` and `forge/output/` but not `forge/sessions/`; then a mid-wave
  maintenance pass pushed an investigation, a current-state line and a skill paragraph naming the
  same answers, and running arms can load a skill at any moment. Arms on an exogenous CLI leave no tool trace, so
  no arm could be certified clean and the primary analysis had to exclude the leaked classes. For a
  blind wave: keep anything the arms must not know OUT of the tree until they finish (a scratch file,
  not the manifest), name every excluded path in the brief including `forge/sessions/`, and hold
  skill, current-state and inbox edits about the subject until the wave closes.
- **Read a mirror pair for two signals, and do not confuse them.** *Independent convergence* — both
  agents reaching the same structural conclusion unprompted — is the strongest confidence signal the
  topology produces. **But it holds at the level of SHAPE and fails at the level of INTERFACE**: two
  designs agreeing there is one gated write path is not agreement about *what crosses it*, and the
  second question is where the implementation actually lives. Measured 2026-08-26 — an audit over a
  converged pair found eight seam-level findings, each *"invisible from inside any single document and
  obvious the moment two are read together,"* three of them facts the two documents state in terms that
  cannot both be built. So credit convergence for the architecture and **schedule a seam pass anyway**;
  reporting a converged pair as near-settled without that qualifier overstates it (the orchestrator did
  exactly that on this pipeline and had to correct it to the operator). **And log what each side READ,
  not only what it concluded** — decorrelation protects against shared *reasoning*, never a shared
  *source*, so two agents reading one document are one measurement wearing two coats. Recording sources
  costs a line per concern and is what later lets you re-test every banked convergence against that
  discriminator when one of them turns out to be an echo — on this pipeline that re-test cleared four of
  five and isolated the failure, instead of leaving generalized doubt over the whole set. *Framing
  divergence* is not contradiction: on `amoreos-genesis` one mirror reported the orchestrator's
  central hypothesis "fails" while its twin reported it "holds, amended," and both then required the
  identical structural change. A synthesizer handed that pair without guidance will manufacture a
  disagreement out of two agreeing analyses. State plainly in the synthesizer's brief which pairs are
  substantive divergences (settle them) and which are wording (merge them). Genuine *quantitative*
  divergence — the same figure differing by an order of magnitude — is the third case, and it is
  usually a measurement to schedule, not an argument to adjudicate.
- **Charter every mirror half to close with its own strongest counter-argument — blind self-attacks
  in a mirror pair land on each other, and that pair is usually the most valuable artifact the
  topology produces.** Measured 2026-09-01 (`sevenfold-pattern-primitives`): two blind halves each
  closed with "the strongest argument against my own conclusion," and because they had diverged on
  one design question, **each had written the other's best case without knowing the other existed.**
  One described its twin's design almost exactly and named its weakness; the other conceded its whole
  scaling result was available under the status quo for one added sentence. That is a free
  adversarial pass on both positions, authored by the party best placed to make it and with no
  incentive to strawman. Two riders: demand the counter be *stated in its best form, not a hedge*
  (a self-attack an agent can wave off is worthless), and prefer *"I would rather be refuted by this
  trial than win the argument here"* framings — a self-attack that names a cheap discriminating
  experiment converts an unresolvable design argument into a scheduled measurement.
- **Charter someone to refute the ORCHESTRATOR's own framing, and say so in the brief.** Your
  premises enter every brief you write and are the only claims in the pipeline nobody is assigned to
  check. Same pipeline, two orchestrator errors came back: a load-bearing argument the orchestrator
  had already given the operator **inverted** on contact with the primary source, and a factual
  premise about the substrate ("all six charters are purely receptive") was simply false about the
  document. Both were caught because the briefs said *test this rather than confirm it* and named the
  competing hypothesis as not-mine. Then **report the correction to the operator in the same breath
  as the finding** — an orchestrator error that gets quietly fixed in the synthesis is the one class
  of defect the operator has no other way to see.
- **A skeptic concern's verdicts are drill material, never the frame.** Relay its checkable claims
  (facts to verify) as freely as any other cross-route. Relay its strategic judgments only as
  objections the receiver must answer, never as design direction. The commission's thesis is the
  operator's, and a red-team chair cannot set it. Exhibited 2026-10-01 (`slopcannon-a16z-justine`):
  a blind, second-family "partner's chair" view argued for a smaller round, no manager and staged
  hiring. The orchestrator relayed those judgments to the hiring and deal concerns as ADDITIONs
  ("make the plan staged") and led its status report with them. The operator overruled: vision and
  virality are the value, and the centerpiece is a direct hiring and budget plan to build with 10x
  velocity. Both concerns needed a CORRECTION, and a new Layer 1 concern was added to carry his
  thesis. The skeptic's output stayed useful as the hard-question drill, which is where it belonged
  from the start.
- **Decorrelation guarantees that nobody owns the joins — budget a coherence pass, and do not assume
  the synthesizer is it.** Isolation is what makes a fan-out's findings independent, and it has an
  exact cost: every concern reasons about the seams it shares with siblings *without being able to see
  them*, so a system assembled from N isolated designs has N-choose-2 joins that no unit was chartered
  to own. A synthesizer does not close this by default — it reads for **convergence and tension between
  stated claims**, which is a different operation from hunting **what two designs each assumed the other
  handled**. That gap is invisible from inside either document and therefore invisible in both handles.
  On any pipeline wide enough that the concerns compose into one artifact, charter an explicit
  cross-cutting pass whose deliverable is an **unowned-joins list** — and give it counting-shaped lenses
  (how many instances/identities/logs/encodings does the assembled system have?), because unowned joins
  surface as duplicate registries and mismatched encodings far more often than as stated disagreements.
- **The finished deliverable gets its own cold read, blind to the research.** A claims-verification
  concern checks claims against their sources; nobody checks the page's own arithmetic. Exhibited
  2026-10-01 (`slopcannon-a16z-justine`): a pack that had passed claims verification, exact asserted
  scenario sums and a style gate still had four joins that did not close on the page (month-18
  revenue against payers times price, a margin target on a different basis from its baseline, a
  budget line that read as volume, a hiring trigger the baseline already met). A second-family
  reader given only the finished files (text, page images, workbook dumps; no research) found all
  four by quoting pairs of numbers against each other. One was the orchestrator's own edit: the
  agent share of revenue cut from the headline as an overclaim while the model's revenue still
  carried it. **Cutting a component from a headline is an edit to the arithmetic: take it out of
  the numbers or show it as a row.** Charter the reader with an inconsistency lens ("quote both").
- **The dual of unowned joins: DUPLICATED INVENTION. Charter the synthesizer to hunt one mechanism
  wearing several names.** Isolated concerns do not only leave gaps between them — they independently
  build *the same thing* in different vocabularies, and no unit can see the duplication from inside its
  own document any more than it can see a gap. Exhibited three times in a single synthesis layer
  (`amoreos-genesis`, 2026-08-26): one synthesizer found **the corpus stating one rule four times** —
  four separately-invented disciplines that were all *"nothing is admitted without an exhibited mode of
  its own failure"*; another found **two subsystems' central mechanisms were one mechanism**; a third
  found **two operations at different scales were the same operation**, which dissolved a blocking gap a
  fourth unit had reported as unfixable. Each merge deleted work rather than adding it, and one deleted a
  component the audit had named as the design's *most probable death*. So instruct synthesizers
  explicitly: *before integrating, list every rule, registry, log, taxonomy and protocol the inputs
  define, and ask which pairs are the same thing under different names.* Apply the shape-vs-interface
  test to each candidate merge — convergent shape with genuinely different interfaces should keep both
  (one such merge correctly kept two fields because *warrant* and *discriminating power* are not the
  same property).
- **Log every cross-route in the manifest execution log**, with which concern fed which. Otherwise the
  provenance of a finding is unrecoverable and the synthesizer cannot tell a measured claim from an
  inherited one.

Corollary for prompt design: tell Layer 0 agents that **sibling input may arrive mid-flight** and that
they should fold it in rather than treating their brief as frozen at dispatch.

## Dynamic recipe design — the anti-basin move

Design the topology from the problem, not from the recipe catalog. Name the distinct concerns (as nouns: "data availability," "prior art," "first-principles architecture"): each becomes a Layer 0 agent when its sources are disjoint, or an `assay`-style shared-source layer when they overlap (note the overlap in the manifest plan block). Pick the agent type per concern by its tool needs, and keep for yourself any concern that needs the conversation's context. Choose the synthesis node by its job: combine findings (synthesizer), reconcile divergent views (analyst with assay semantics), or produce the final artifact (distiller). Add a layer only where Layer 0 output needs a reasoning pass before synthesis; past three, route full outputs via the skip-layer escape hatch. Then check whether a recipe is close enough to adapt; otherwise use `recipe: custom` and describe the topology in the plan block.

The anti-pattern: reflexively reaching for `gather-synthesize` for every problem because it's the default. Sometimes the problem wants three analysts on one corpus (assay). Sometimes it wants multiple rewrites of one source (copia). Sometimes it wants a distiller with a single gather (distill). Sometimes it wants something nobody has named yet.

**A commission born from a fresh exhibit anchors the topology on the exhibit: charter an outward wave.** When the operator asks to turn something just built into a durable capability ("make this into a skill and toolkit"), every obvious concern is a view of the exhibit: its postmortem, an architecture from its code, references for its idiom. The pipeline then designs a better version of the one thing already made. Exhibited 2026-09-25 (`expressive-craft-toolkit`): a first wave built around one engraved music video was corrected by the operator, *"we need to not box ourselves into the shape of what has been just created, but rather we are looking out at all that maybe."* The fix was a second wave with one concern per outward domain, each told plainly that the exhibit is one instance among many, plus a critical review charged to detect anchoring. Test before dispatch: if every concern's sources include the exhibit, the topology is anchored. **The same anchoring enters through existing house tools written into briefs as borders.** In the same pipeline a brief said "remain inside /ludus's border". The operator's ruling was *"We don't need to fit to ludus either… We are reaching for the highest and the best here in all things."* For a design-from-the-top commission, name house instruments as evidence (what worked, what was measured), never as the shape to fit, unless the operator has stated the constraint. **It also enters through an incumbent the operator mentions.** Exhibited on a paging-design pipeline: told mid-dispatch that an old plant auto-dialer exists and should be left behind, the orchestrator folded it into every brief as the system to inventory, match and retire; the operator's correction was that the dialer is irrelevant and that "forcing it to one thing or another is the wrong shape". A system being replaced is the reason for the work, not its specification: charter parity, inventory or migration only when the operator asks for them. **An outward wave does not re-scope the anchored wave's outputs, and their numbers travel.** In the same pipeline, a wave-1 reference brief scoped to "engraving, etching and satirical print" was never re-scoped after the correction. Its bands became the print track's gates. Its headline figure, 1.19 bits for "the house idiom", was measured on a synthetic hatch patch, and it rode four synthesis layers into the verdicts and into two reports to the operator as a measurement of the film. Only the second-family critical review opened the object and re-ran the function on real frames (6.7 bits). So when a plan is amended: mark each earlier-wave output that will feed a gate as anchored-scope, and require every `[measured]` figure to carry **the object measured** (swatch, crop, frame, plate, and its size) as well as who measured it. A tier with no object is how a patch statistic becomes a verdict on the work ([[knowledge/design/measure-line-work-on-the-real-frame-not-a-swatch]]).

**The anti-anchoring charter anchors in its own way: "highest and best" is read as "largest", and a scope you widen by definition becomes a requirement.** Exhibited 2026-09-28 (`agent-native-mud`). The brief told every concern that the bar was "the highest and best version, do not price the operator's time" and that "agent-native" meant agents as NPCs, builders, directors *and* players. Four designers independently sized the world for 100 to 1,000 concurrent humans, with shards, inference schedulers, golden sets and a seven-rule fairness regime for agent players. The operator's sentence had named NPCs and conversations, not strangers or scale. The premise-refutation lens caught it: the MUD tradition's own highest lesson is smallness, and the agent-player role imported the most machinery for the least shown value. So when you widen a commission against anchoring, widen the *possibility space* and leave the *population, scale and threat model* for the operator to state. Say in the brief which of those is still open, and name "small" as a candidate reading of "highest". A role you list as within scope reads to a designer as a requirement to build for. **A security concern is the same trap with the threat model.** Exhibited 2026-10-09: the brief bounded scale but chartered an authority-and-security concern with no stated adversary, and three layers built custody machinery (a separate broker user, the key taken from the resident, passkey-signed approvals) against threats the operator never named. His ruling: *"Are you yourself really that untrustworthy? ... this isn't something accessed by the general public."* Before dispatching a security concern, write the threat model into its brief as the operator has stated it, or ask him; tell it to design for honest mistakes and collisions by default and to cost each guard against a named adversary as an option.

**Continue-or-stop fan-outs need a lens that prices the alternative.** When the pipeline's question is "should we keep going on X," every natural lens scores *X itself* — is the result real, was it measured fairly, is there a better framing, is the tooling the asset. Adding a critic feels like coverage but is not: the critic argues against X's *value*, which is a different question from *what the continue-branch costs*. When a reframing lens wins its argument, the decision still turns on a number nobody was assigned to produce, and the synthesizer invents it alone at the last moment — the most load-bearing, least-reviewed claim in the pipeline. **Reserve one Layer 0 slot chartered optimistically: *grant the best reframe, then cost the programme it implies, end to end, and state what the ceiling is worth if you reach it.*** Also apply the three-clause continuation-warrant filter to every lens: a reframe warrants continuing only if it (1) names a falsifiable measurement not yet taken, (2) prices it, and (3) **a positive outcome would change the decision for *this* project** — clause 3 is the one skeptics miss, and it catches reframes whose value routes to other projects. Full pattern + exhibit:.

**The pricing lens has a precondition: a stated constraint. Check it before chartering one.** The rule
above is written for continue-or-stop decisions *under scarcity* — a research programme competing for
finite time, a branch whose ceiling must be priced against its cost. **It is wrong, and actively harmful,
when the operator has stated no constraint and the bar is quality.** Exhibit
(`inherited-journals-foundation`, 2026-07-27): a personal, open-ended, decades-long private project was
given a `programme-cost` concern that priced it in operator-hours, produced "buys your time at $10–20/h,"
and asked the operator to put a **multiplier on the cost of reading his own grief.** His correction:
*"you are trying to optimize for something that doesn't matter here… we are not on a time crunch? I just
want it all to be as good as it can be."*

- **Before reserving a pricing slot, name whose constraint it serves.** A constraint inferred from the
  shape of the work is not a constraint the operator stated. Personal / love-of-the-thing projects
  routinely have no deadline and no budget.
- **What survives without a scarcity frame is ABANDONMENT RISK, and it is worth a slot on its own terms** —
  "will the bar still be meetable in year three," not "will the budget hold." Yale Boswell died at 72
  years because scope grew with the corpus; Malahide finished in six because it stayed sparse. Charter
  *that* question and the accounting drops out.
- **Salvage rather than discard when the frame is wrong**: most cost findings re-express as quality
  findings ("tokens are cheaper than your hours" → "more agent effort per note makes better notes"). If a
  finding does not survive that translation, it was never load-bearing.

**When conclusions rest on ABSENCE claims, charter an independent verification lens — it is not optional.** (Name it in that neutral register when you mint the concern — pitfall 9; the charged synonym is what mints charged artifact names downstream.)
A pipeline that compares system A against system B will generate claims of the form "B lacks X,"
and those claims are the most expensive kind to get wrong *and* the easiest to get wrong. Measured
on `prime-agent-port-scour` (2026-08-06): **three separate concerns independently reported "the
recipient lacks X" after grepping the recipient in the *donor's* vocabulary** — the recipient had
all three, one of them kernel-enforced and better. A grep with no hits looks identical whether the
concept is absent or merely differently named, and the agent that composed the query is the one
least able to notice. So reserve a slot chartered to **falsify**, not confirm, the load-bearing
absence claims — pointed at the target's own source, phrased by someone who did not write the
originals. On that pipeline the verifier refuted one baseline claim and narrowed three, each of
which had already propagated into sibling briefs. Full failure mode:
.

Corollary for prompt design: make every Layer 0 concern state absence as *"no hits for {terms}
across {paths}"* rather than "not present," so a later reader can spot the missed synonym.
Name `archive/` in the brief's search paths for any absence claim about history: on a plant-history pipeline (2026-10-16) a concern reported "no long inter-facility outage recorded"
after searching inbox, tasks and knowledge, and the verifier found the outage write-up in
archive/research/ (originating house).

**Charter the verifier against the ORCHESTRATOR's own verified claims too — they are the only
claims nobody else checks.** The orchestrator verifies things mid-pipeline (that is the discipline
elsewhere in this skill), routes them to siblings as fact, and stamps them "verified" in the
manifest. Nothing in the normal flow ever re-tests them, and their apparent provenance —
*I read it myself* — makes them the least likely to be questioned and the most widely propagated.
Exhibit (`amore-auto-update-design`, 2026-08-08): the orchestrator checked whether a remote party
could drive a `process::exit(1)` config knob, found the knob resolves through **on-disk** layers,
and recorded "not established." The verifier traced one step further — the on-disk file is
**written from the network** by a server sync, at the *highest* precedence layer. The conclusion had
already been routed to two siblings and written into a durable investigation. So list the
orchestrator's own settled claims explicitly in the verifier's brief, under a heading that says
*check my work too, and say plainly if I am wrong.*

The general mechanism worth naming in the brief: **a check that stops one step short of the
property looks identical, from the inside, to one that reached it.** Ask the verifier to identify,
for each claim, what was actually measured versus what is being concluded —
[[knowledge/epistemics/a-green-gate-proves-what-it-measures-not-what-it-claims]].

**When two concerns contradict each other, the ORCHESTRATOR settles it by direct read — never the
synthesizer, and never by averaging.** A contradiction between two Layer 0 concerns is not noise to
be reconciled downstream; it is the pipeline's most valuable output, because it marks the one place
where two independent readings of the same substrate diverged, and it is cheap to settle exactly
because both sides have already done the work of locating the question. On the same pipeline, two
concerns disagreed on whether a bug was reachable; one had traced a gating condition the other
assumed away, and a five-minute read settled it definitively — *against* the more confident
concern, and against what the orchestrator had already recorded. Left to the synthesizer it would
have become a hedge ("reportedly reachable"), which is the one outcome that serves nobody. Log the
contradiction and its resolution in the manifest; a pipeline where every concern agrees has not
been tested.

**But settle it only once every chartered angle has returned.** The rule above says *who* settles a
contradiction and says nothing about *when*, and the gap is expensive: when two of three angles
agree, the fan-out has so far produced only the answer a single read would have given, and the
outstanding angle is the entire remaining value. Settling then feels decisive and converts the
pipeline into a slower single read. Exhibited 2026-09-04 (`agora-codex-session-id`): two angles
agreed, the orchestrator posted a settlement into a live room where a fix wave was coding, and the
third angle returned ninety seconds later refuting a load-bearing claim in it — a fact neither
agreeing angle could see, because both read *this machine* and the refutation was upstream. Their
agreement measured the shared substrate, not the world. If the wave genuinely cannot wait, publish
the **operational recommendation** and mark the **causal claim** outstanding; those separate
cleanly, and a recommendation grounded in a measurement (state found on disk) survives its own
supporting attribution being refuted, which is designable rather than lucky. Full pattern:
.

**Decorrelating a fan-out over one substrate — draw distinct lenses.** When several agents review/analyze *the same* corpus (the assay shape, a multi-reviewer verification pass), identical prompts collapse onto the same findings — measured mean pairwise Jaccard 0.559 across five identical reviewers (sortes-smoke-test A/B over a small web app, 2026-07-08; re-run the A/B before re-citing these figures). Give each agent a distinct [[skill://sortes]] draw instead of the shared prompt: on that A/B the distinct draws cut overlap to 0.396 *and* raised total confirmed findings, and each agent's mandatory `not surfaced:` line seeds the next concern. This is the anti-basin move applied *within* a layer, not just across recipes — reach for it whenever a concern is "N agents over one substrate" rather than "N agents over disjoint sources."

## Handle compression discipline

Handles are compressed summaries; full outputs are unlimited. This is a compression contract — the handle survives when the output is too much to re-read at the next layer.

When you compress source material into a handle, you are performing one or more of the four classical operations (Quadripartita Ratio):

| Operation | Latin | What you do |
|---|---|---|
| Addition | *adiectio* | Adding context, cross-references, implications not in source |
| Omission | *detractio* | Stripping detail to essential findings |
| Transposition | *transmutatio* | Reordering for priority or clarity vs source order |
| Substitution | *immutatio* | Replacing clusters of evidence with category names |

Name which ones you apply in the handle frontmatter or a `**Compression ops:**` line. This is not ceremonial — it tells the synthesizer what the handle does and doesn't preserve, so they know when to reach for the full output.

**Compression floor**: some content has irreducible texture where meaning IS the form — theological language, voice documents, writing style, poetic register. Don't compress it; flag with `**Irreducible:** <note>` and let the full output hold the texture. For contemplative material, use the meditation handle variant:

```
## Observation
{what was encountered, without rushing to conclusions}

## Dwelling
{the texture that resists compression — quoted or paraphrased at length}

## What Emerges
{insight that only appears through sustained attention, not extraction}
```

## Pipeline constraints — three independent axes

**Topology, concurrency, and synthesizer fan-in are three different axes. Conflating them produces topology caps justified by unrelated concerns, which sacrifices design optimality.** See for the full pattern.

### Axis 1: Topology — for the domain

**No inherent cap on depth or width.** Design what the problem wants. If 20 distinct concerns deserve 20 gatherers, do 20. If three layers of synthesis genuinely compose better than two, do three. The pipeline DAG is shaped by the work, not by the substrate.

There is one design heuristic at this layer: **a single synthesizer's fan-in is bounded** (Axis 3 below). When your topology gives one synthesis pass more inputs than it can integrate well, you don't cap the topology — you introduce an intermediate synthesis layer. That keeps the design optimal while honoring the synthesis-quality constraint locally.

### Axis 2: Concurrency — for backpressure

**Cap dispatch batches at ~5-7 agents per parallel `Agent` tool call block.** Dual rationale:

- **Technical**: API throttling avoidance. Even when the harness's `task.maxConcurrency` semaphore queues serialized dispatch internally, hitting the API with very wide bursts can trigger 429s or degrade response times for the whole batch.
- **Cognitive — the adaptive-prompting window**: when a wave is 5-7 agents, you can read early returns, notice a prompt that's misfiring (an instruction that didn't land, a forge convention an agent ignored, a load-bearing source they didn't read), and tune the next wave's instructions *before* it fires. Lost when you dispatch a mega-batch — you commit to whatever flaw is in your prompt design.

When topology > concurrency, **dispatch in waves**. A Layer 0 with 20 gatherers becomes three waves of 7-7-6 dispatched sequentially, with the orchestrator reading the first wave's handles/outputs before launching the second.

### Axis 3: Synthesizer fan-in — for synthesis quality

**Cap each individual synthesis pass at ~5-8 distinct sources.** This is a property of one node (the synthesizer), not of the pipeline. Past ~8 distinct inputs at full attention, synthesis flattens — individual-source character dissolves into a homogenized average.

The right response when topology gives you more sources than fit one synthesis: **multi-pass synthesis with intermediate synthesizers**.

```
Gatherers A-G (7) ─── Intermediate Synth 1 ─┐
                                             │
Gatherers H-N (7) ─── Intermediate Synth 2 ─┼──── Final Synthesis
                                             │
Gatherers O-T (6) ─── Intermediate Synth 3 ─┘
```

20 gatherers, 3 intermediate synthesizers (each fan-in = 6-7), one final synthesis (fan-in = 3). Topology = 24 agents total, no truncation. Concurrency = ≤7 per batch. Each synthesis pass stays within its fidelity envelope.

### Other axes

| Axis | Guidance |
|---|---|
| Handle chain depth | A handle that summarizes a handle that summarizes a handle loses too much. Keep handle chains at depth ≤ 2; for deeper composition, intermediate synthesizers read full outputs from the layer below, not handles. (Skip-layer escape hatch.) |
| Skip-layer escape hatch | Layer N+2 synthesizers may read Layer N **full outputs** directly when Layer N+1 was an intermediate fan-in step and the final synthesizer needs the original evidence. |
| Fan-in ratio per synthesis pass | 3-7:1 is the sweet spot for cross-source triangulation. Below 3, the synthesis adds little over reading the sources directly. Above ~7, see Axis 3. |

## Common pitfalls

1. **Skipping the manifest.** Without `forge/sessions/{pipeline-name}.manifest.md`, Vitrum's ForgeView can't group your artifacts. They exist on disk but are invisible in the UI. **Author the manifest BEFORE launching agents**, not after.

2. **Writing artifacts as orphan flat files in `forge/handles/`.** Use the per-pipeline subdirectory convention. `forge/handles/{pipeline-name}/layerN-{concern}.md`.

3. **Treating "handles" as "outputs."** Handles are compressed summaries. If your artifact is multi-thousand words, it's an output — write it to `forge/output/{pipeline-name}/layerN-{concern}.md` and write a separate compressed handle.

4a. **The harness can refuse a subagent's Write of a report-shaped file.** Exhibited 2026-09-29 (agent-native-mud S0/E0a): a general-purpose agent's Write of `REPORT.md` was refused with "Subagents should return findings as text, not write report files", while its code, transcripts and the forge handles/outputs of the same session wrote normally. Tell every dispatched agent: if a Write is refused, do not route around it with Bash; put the complete artifact in the final message, and the orchestrator saves it at the named path. Then save it and check the path exists before counting the concern as landed (checklist step 12).
4b. **WebSearch is one budget per session, and dispatched agents draw on it.** Exhibited 2026-09-29 (`mud-builds-and-combat`): after two research campaigns in one session, a scholar dispatched to fill a research gap found the cap spent ("200 of 200") before its first query, and so did the orchestrator. The scholar recovered through about 45 direct WebFetches of known help-file and wiki URLs, but lost the sites it could not guess. Before dispatching a web-heavy concern late in a long session, spend one search to check the budget. If it is spent, say so in the brief, name the known URLs to fetch, and mark the gap in the manifest.
4c. **A long job a dispatched agent starts can outlive the agent's watch.** An agent that launches a long run under `nohup` (or any detached process) and then stops "waiting" is woken only if its own background shell is still alive. When that shell exits, the run keeps computing with no one to read it. Exhibited 2026-09-30 (`psephos-stage0`, S0.5): the driver's parent shell was gone, the agent showed idle, and the operator saw no task at all. When an agent's report says a run is still going, find the run's process IDs, walk the parent chain, and if the launching shell is gone, arm your own watch on the driver PID (test the check on a dead PID first). Report a run's status with its PIDs and the log's last line, never from memory.
4c. **A dispatched agent that runs processes does not inherit the house kill discipline: put it in the brief.** Exhibited 2026-09-29 (`slopcannon-show-and-value-adds`): a render agent stopped its own superseded batch by killing every `python.exe` by name, ending two processes on a seat shared by nine sessions, and could not verify that none were a peer's. Any brief whose agent launches background renders, servers or batches says: stop your own processes by the PID you started, never by image name or command-line substring.

4d. **A path you cite to a running agent is kept until the wave closes.** Exhibited 2026-10-01 (`officina-pencil-medium`): the orchestrator routed a scratch drawing to the metrics concern as a test case, then cleaned the scratch session up minutes later; the agent found nothing at the path and had to emulate the case. Clean up scratch after the agents that were told about it have finished.

4e. **A `scholar` reads PDFs through a summarising proxy, and the proxy can invent numbers.** The scholar type has no shell, so a PDF reaches it as text through a fetch that summarises. Exhibited 2026-10-07 (`gouache-brush`): a brush-mechanics concern built its whole recommended model on Karimov 2024's "width and lag polynomials"; a verifier with pdftotext and PyMuPDF found neither in the paper (the real lag rises 3 to 13 mm where the proxy's peaked at 4.1) and read the true curves from the paper's vector figure. When numbers from papers will become constants, give that concern a `general-purpose` agent (Bash, pdftotext, PyMuPDF), or charter a verifier with those tools to read the primary PDF; a number read only through a proxy is tiered unverified however exact it looks.

4. **Failing to instruct agents to dual-write.** Without the forge preamble in the prompt, agents return text inline and you end up backfilling. Always include the preamble with explicit paths.

5. **Using `recipe: forge-lite` as a frontmatter value.** `forge-lite` is a pattern name for single-agent below-threshold work, not a recipe field value. Use `gather-synthesize`, `assay`, `distill`, or `custom` in the frontmatter. Manifest required if you use any of these; omit if you're truly doing forge-lite.

6. **Unquoted colons in frontmatter values.** `goal: Research pattern: cross-domain` silently breaks frontmatter parsing. Always quote: `goal: "Research pattern: cross-domain"`.

7. **Frontmatter `status` drift.** The execution log is the source of truth during execution. Only update frontmatter `status` at completion. Otherwise you'll read-modify-write the file on every layer boundary and risk losing events.

8. **Getting trapped in the "use available recipes" basin.** If you find yourself trying to force-fit a problem into `gather-synthesize` when it wants three analysts on one corpus, stop. Use `recipe: custom` and design the topology the problem actually wants.

9. **Naming a concern or subagent imprecisely.** Concern names are minted at topology-design time and ride into the orchestrator's context on every start, report and completion, so an inaccurate name costs repeatedly. Name each concern for what it does, in the precise editorial or engineering register ("reception-analysis", "reader-objections", "critical-review"). Accuracy is the only reason: a word is never chosen, or withheld, to get past a check (operator ruling 2026-09-28, Lex domus item 9; /oeconomia's no-evasion rule).

10. **Directory-granular `git add` in a shared tree.** `git add <dir>/` and `git add -A <dir>` sweep any *other* session's untracked or modified files under that path into your commit, under your message. The house rule is **file-granular pathspecs, always** — `git add a/b.md c/d.md`, then `git diff --cached --name-only` and *read it* before committing. This is recorded in /auriga §7.5, which is exactly why it belongs here too: a forge-master session commits constantly and typically does **not** have auriga loaded, so the rule never reaches the session that needs it. (Bit twice in one session, 2026-08-26 — the second time *after* the orchestrator had already caught and narrated the first. A rule filed only in the sibling skill is a rule that does not fire.)
11. **Committing forge outputs mid-wave.** `forge/output/**/*.md` is tracked (the ignore rule is `forge/output/**` with `!forge/output/**/*.md`; anything else under it, JSON fixtures included, is IGNORED and must be `git add -f`'d when a pipeline's consumers cite it by commit: measured 2026-09-05 when a peer's `git ls-tree` found none of a design's fifteen fixtures), and commit-as-the-fact-lands is the house rule — but a wave's agents write concurrently into the same directory, so a `git add` fired while siblings are still writing commits *partial files*. Harmless (a later commit records the final bytes) yet it pollutes history and can mislead a reader who pulls in between. **Commit forge outputs at wave close.** Exhibited 2026-08-26: an agent explicitly declined to commit its own artifacts — *"concurrent sibling units are writing to the same forge directories right now, so I left the commit to you at wave close rather than racing the index"* — while the orchestrator had already committed a half-written copy of that same file. The agent's judgment was better; when a unit hands you a reason like that, it is usually reporting something it can see and you cannot.
11. **Ratifying synthesis output instead of evaluating it.** Confident-sounding internal coherence is not evidence. When an agent's claim is load-bearing for an action you're about to take and is falsifiable by a cheap tool call (`ls`, `grep`, `git log`, code read), run the check. The forge agent's epistemic surface is narrower than the orchestrator's — see "On treating synthesis output" below.
12. **Killing a running synthesizer to service a sibling question, then stubbing its dual-write.** The operator asked for the synthesizer; a new question does not retire it. Let it finish, or resume/relaunch the same charter. Never overwrite its output path with an orchestrator close — the handle is the checkpoint, the output is the substance. Exhibited 2026-08-29 (`do-not-redeem-song`): table-read `01a04b67` cancelled mid-write for a Kie/Suno side question; a stub replaced `layer1-table-read.md`; the operator's next line was relaunch.

## When to fall back to Athanor (`regula athanor run`)

- Pipelines where individual agents need to spawn further subagents (nested recursion).
- Long-running unattended pipelines where state-machine recovery matters.
- Problems where an existing recipe's shape matches what the problem needs; custom topology would add no fidelity.

Autonomous daemon work is neither (the source house's Mercury dream cycles ran on their own engine, never Athanor; this house has no such daemon): Athanor is the operator-pipeline engine only.

For everything else — especially research, architecture, design, and analysis work where you want creative control over prompt shape and agent selection — dynamic forge-master mode wins on speed, prompt flexibility, and artifact quality.

## On treating synthesis output: input, not verdict

A forge synthesis is **one structured perspective** — not a conclusion to copy-paste into action. Forge agents have **narrower epistemic surface than the orchestrator** does: they read what they are told to read, with no operator-loop, no hooks, no MCP context, no conversation history to triangulate against. Their confidence is a function of internal coherence, not external verification. Confident-sounding synthesis is not evidence; it is one input among many.

The orchestrator carries what agents do not: full conversation context including operator directives and corrections, the running state of the system through hooks and MCP, the ability to verify any agent claim before acting on it, and a wider view of the substrate than any single agent's read window.

**The job is integration, not execution.** Synthesis output is weighed alongside hooks, MCP, conversation, and direct file access — not above them.

### Three evidence tiers in agent output

When you read a handle or synthesis, classify each load-bearing claim:

1. **Direct file-reads / direct tool calls** — agent quoted the source or ran the check. Trust by default; verify only if the conclusion contradicts other evidence.
2. **Documentation reads / inference from prose** — agent read what someone *said*, not what *is*. **Verify cheaply if load-bearing.** This is where the highest-risk claims hide because the prose can sound authoritative (commit messages, status docs, README claims) while the underlying state has moved.
3. **Judgment / reasoning** — agent argued a position. Evaluate the argument; do not treat as fact-claim. These are not right-or-wrong; they are arguments to integrate with your own.

### The discipline

**If an agent's claim is falsifiable by a cheap tool call (filesystem check, grep, git log, code read), and that claim is load-bearing for an action you're about to take, run the check before acting.** Not to re-do the agent's work — to convert a documentation-read or reasoning-claim into a verified fact at the moment it matters.

Middle path: **verify what bears weight, trust what doesn't.** Re-doing every analysis defeats delegation; ratifying every claim defeats orchestration. Skepticism without ceiling becomes ceremony.

### Symptom checklist (catch this before it bites)

- About to copy-paste a deliverable verbatim → pause, classify the load-bearing claims by evidence tier
- "Synthesis recommends X" → that is not yet "I've verified X is the right move"
- An agent's claim is the source of an action → check what tier of evidence it rests on
- Synthesis sounds confident → that is not evidence; check the actual evidence
- A claim came from reading documentation, status docs, commit messages, or any prose-about-state → if load-bearing, run the check that goes to the state itself

### One worked example

`amore-0004-deep-analysis` (2026-05-07): the federation-infra agent reported *"vitrum awaiting next pnpm tauri build"* — a commit-message-read masquerading as filesystem-fact. The synthesis lifted this to "load-bearing precondition" and the operator action queue. The orchestrator propagated it without running `ls target/release/`. A 3-second check would have caught it: the build had happened; the endpoint was compiled in. The principle: confident internal coherence in the synthesis substituted for evidence at the orchestrator level.

## Post-pipeline: distillation

Forge artifacts are **transient by default**. Only the manifest is durable (exempt from `.gitignore`). Everything else in `forge/handles/` and `forge/output/` is scratch space. The real work is distilling findings to durable locations:

- **Reusable patterns** → `knowledge/{subfolder}/{topic}.md`
- **Concrete work** → `tasks/{name}.md`
- **Pending operator decisions** → `inbox/decisions/{name}.md`
- **Pending architecture/design decisions deferred for later** → `inbox/ideas/{name}.md` with status note
- **Research findings worth preserving** → `archive/research/{name}.md`

Write the distillation as part of the pipeline completion, not as a separate pass. The manifest's Outcome section should list every durable artifact the pipeline produced.

When a pipeline is fully distilled, move its manifest from `forge/sessions/` to archive/provenance/ (originating house). This keeps `forge/sessions/` as an active queue of in-progress or recently-completed work.

## One-line summary

**You are the forge master. Design the topology the problem wants. Prompt agents with the forge preamble so they dual-write their own handles and outputs — handles are the checkpoint, outputs are the substance. Author the manifest before launching. Read the **outputs** by default (handles only under named scarcity, see `## Reading completed agent artifacts`). Finalize the manifest. Distill the product. Recipes are patterns to draw from, not a menu to order from.**

Companions: [[skill://auriga]] (the budget-driven campaign sibling; same forge contracts, `recipe: auriga`) · [[skill://oeconomia]] (the single-dispatch delegation economy; make every `model:` explicit) ·.
