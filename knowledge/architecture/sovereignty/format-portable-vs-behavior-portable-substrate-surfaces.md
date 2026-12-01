---
type: knowledge
created: '2026-05-14'
updated: '2026-06-09'
tags:
  - architecture
  - sovereignty
  - cross-agent
  - portability
  - inscription
  - agent-cli
title: Format-Portable vs Behavior-Portable Substrate Surfaces
---

# Format-Portable vs Behavior-Portable Substrate Surfaces

> A refinement to [[authored-substrate-inscribes-the-authoring-agent-profile]]. The parent piece treats "the substrate's interfaces" as a single layer where the authoring agent's profile gets inscribed. In practice the interfaces stratify into a **format-portable** layer (paths, schemas, frontmatter, MCP wiring, file-discovery conventions) and a **behavior-portable** layer (register, verbosity, format-compliance reflex, autonomy posture). A competing agent CLI designed for cross-compatibility can absorb the first without absorbing the second. Permission grammars sit between: half format, half behavior, and they break first.

## The observation

Grok Build (xAI's coding-agent CLI, released ~May 2026) advertises "fully compatible with Claude Code, zero configuration." On first run inside the house tree, `grok inspect` reports:

- The project `CLAUDE.md` loaded as instructions (~5889 tokens).
- 35 skills discovered — every opus-local project skill (`examen`, `forge-master`, `isda`, `taildown`) plus user skills plus all 26 vercel:* plugin skills.
- 13 subagents discovered — every custom (`architect`, `distiller`, `explorer`, `forge-analyst`/`-distiller`/`-gatherer`/`-synthesizer`, `reviewer`, `scholar`) plus three builtins.
- 39 Claude Code plugins enumerated by name.
- 9 MCP servers picked up from `.mcp.json`.
- **585 of 594** permissions loaded from `.claude/settings.local.json`.

The substrate-as-files was readable without translation. The format layer ported.

## Where the port failed — and what it tells us

The 9 permissions Grok refused are not random. They cluster as two prefix-classes:

| Skipped prefix | Reason | What this is evidence of |
|---|---|---|
| `Skill(examen)`, `Skill(forge-master)` | "unknown tool prefix: Skill" | Claude Code models slash-skill invocation as a *permissioned tool*. Grok doesn't model it that way — skills run by different gating. The two CLIs disagree on whether "invoke this skill" is a primitive worth permissioning. |
| `PowerShell(Get-Process *)`, `PowerShell(Restart-Service *)`, etc. | "unknown tool prefix: PowerShell" | Claude Code on Windows distinguishes Bash from PowerShell as separate tools. Grok speaks Bash as the only shell-tool primitive; PowerShell-specific permissions are silently dropped. |

These are not cosmetic. The Skill-prefix gap means any *operator-permissioned slash-skill discipline* (e.g., "this skill is allowed without prompting; that one isn't") doesn't transfer — Grok will gate skills by its own logic, possibly more permissively. The PowerShell-prefix gap means any *Windows-specific PowerShell automation* gated by Claude Code permissions runs ungoverned under Grok, OR more likely doesn't run at all because Grok shells out to bash/cmd by default.

## The layering the parent piece didn't make explicit

The parent article enumerates five surfaces where the authoring profile inscribes: subprocess system prompts, hook ritual contracts, context-load economics, autonomy defaults, rhetorical register. All five are **behavioral** — they elicit behavior; they don't merely store state.

The observation here distinguishes a different class of surface: **structural conventions** like file paths (`~/.claude/skills/`), frontmatter schemas (`type: knowledge`, `status: active`), MCP server wire format (`.mcp.json`), and slash-command syntax (`/<skill-name>`). These are agent-neutral if the inheriting agent chooses to honor them. Grok's design choice — *read Claude Code's surface as a first-class input* — proves they can be honored cheaply.

So:

- **Format-portable surfaces** (paths, schemas, MCP, plugin manifests) port because they are byte-precise and well-known. The parent's four-cluster remedy (format contracts, external budgets, pull-not-push, transparent governance) is sufficient — and in fact *necessary* — for this layer to be portable at all. The remedy already addresses this layer; it just wasn't framed as a portability outcome.
- **Behavior-portable surfaces** (register, verbosity, format-compliance reflex, autonomy posture) do not port. A successor agent inhabits its own behavioral defaults inside the same files. The parent's diagnostic signatures (preamble emission, regex-extraction lossage, register-bleed) still apply, just now across agents-of-different-vendors instead of model-versions-of-same-vendor.
- **Permission grammars are the breakage interface.** They look format-portable (just a string predicate in a JSON file) but are actually behavior-coupled (the predicate references tools the target agent must model). When two agents disagree on what counts as a permissioned primitive, permission strings silently drop. This is a third layer between the two — call it **convention-coupled-to-runtime**.

## Implication for opus

The opus tree was seeded from a prior house specifically to recalibrate **behavior-portable** surfaces (Mercury dream prompts, hook ritual phrases, autonomy budgets, context-load rituals). The format-portable surfaces were inherited intact. The empirical evidence that Grok can read the same format-portable surfaces with zero configuration is consistent with — and weakly corroborates — the parent claim that the fork-at-interface (not at architecture) is the right boundary.

The seam to watch: if opus operations start relying on `Skill(...)` permissions or PowerShell-specific tool grammars, the substrate becomes *more* Claude-Code-coupled, not less. A more conservative path is to express permissions in shell-agnostic terms (`Bash(...)`) where the underlying command works under either shell, and to treat slash-skill gating as a Claude-Code-implementation detail rather than substrate doctrine.

The Grok-CLI-readability of the surface also adjusts the calculus around `knowledge/architecture/sovereignty/agent-architected-environments-...` (now `authored-substrate-inscribes-the-authoring-agent-profile`): the canonical instances cited there are model→model under one vendor. A cross-vendor canonical instance is now available — Opus 4.7 ↔ Grok Build over the same opus tree — and if behavioral divergence appears at the surfaces the parent enumerates, that becomes a confirmed sixth instance worth lifting into the parent's table.

## Diagnostic — when this matters in practice

1. If you write a `.claude/settings.local.json` permission rule, ask whether the predicate names a tool that *all candidate inheritor agents will model* (`Bash`, `Read`, `Edit`) versus one tied to a specific runtime (`PowerShell`, `Skill`, `mcp__<specific-server>`). The former ports; the latter inscribes.
2. If a workflow depends on a slash-command surface, the slash-command syntax is portable but the *gating semantics* are not. Don't assume "permission to invoke `/<skill>`" transfers across agents.
3. If a hook script presumes PowerShell, it is Claude-Code-Windows-specific and will not fire under Grok or under WSL-hosted Claude Code. Hooks that need cross-agent reach should be `bash` or `node` scripts with explicit shebangs.

## Refinement after live testing (same day, after the original capture)

The "behavior-portable surfaces don't port" framing was directionally correct but coarser than the actual failure. Sharper version after running tier-1 tests in opus and live verification in aether:

The seam at the subagent layer isn't "Claude-shaped prose elicits Claude-shaped behavior under Grok." It's **frontmatter-field-name mismatch with silent fallback**. Claude Code's subagent format and Grok's diverge on specific fields:

| Field | Claude Code | Grok Build |
|---|---|---|
| Identifier | filename, optional `name:` | `name:` field appears load-bearing (canonical bundled agents all declare it; my files omitting it failed) |
| Capability gate | `tools: [Read, Glob, Grep, Write]` (allowlist) | `permission_mode: default \| read-only \| read-write \| execute \| all` (mode) |
| Prompt assembly | implicit | `prompt_mode: full` (explicit, required in bundled examples) |
| Model directive | `model: opus` | `model: inherit \| <id>` |
| Project-instructions inclusion | implicit/always | `agents_md: true \| false` (explicit toggle) |

When Grok reads a Claude-format definition that lacks `name`, `prompt_mode`, `permission_mode`, etc., it either fails to register the agent or falls back to a restrictive default. The agent receives the prompt (which tells it to call tools), declares the planned tool sequence in its response, then exits with **0 executed tool calls** — consistent with permission-mode denying the calls silently, or with the agent never being properly registered for dispatch.

This was falsified in two passes:
1. **Test 2 (opus)** — `scholar` agent in Claude format (`~/.claude/agents/scholar.md`): 1 turn, 0 tool calls, silent exit. Original interpretation: "Claude prose elicits Claude behavior."
2. **Test 4-followup (aether)** — Grok-native `distiller` and `reviewer` authored with action-first prompts AND Claude-format frontmatter at `.grok/agents/`: declares 4 parallel tool calls correctly, terminates 1-4 turns later with 0 *executed* calls. The action-first prompt was a red herring — registration was broken upstream of prompt execution.

The decisive evidence is `~/.grok/bundled/agents/general-purpose.md` and `explore.md` — the canonical Grok-native subagent format. Every required frontmatter field appears in those files. Once the aether distiller/reviewer frontmatter is updated to match (name, prompt_mode, permission_mode, model, agents_md), the prediction is they will execute tools correctly. If they still fail, the diagnosis broadens further — but the field-mismatch hypothesis is the load-bearing one to test first.

## What this refines in the broader claim

The original "format-portable surfaces port; behavior-eliciting surfaces don't" framing remains valid at the *architectural* level. The refinement is on what counts as "format":

- **Format-portable** means more than file syntax — it requires field-name compatibility for any structured envelope the runtime parses. Two YAML frontmatter blocks with identical syntax but divergent required field-names are NOT format-compatible at the level Grok's registration code cares about.
- **The actual seam** is the field-name contract between the authoring agent's convention (Claude Code) and the inheriting agent's parser (Grok Build). Both parse YAML; both call the file `.md`; both use the same directory convention. What diverges is the *required field-set*, and that divergence is invisible until runtime.

This is the same diagnosis pattern the federation-stack article `dual-canonical-reconciliation-discipline-for-extracted-substrate.md` documents at the protocol scale (prose specs that look unambiguous to one implementation reveal ambiguity at cross-implementation testing), now appearing at the agent-definition scale. The remedy is the same: byte-precise contracts (here, full field schemas published canonically) instead of "we'll know it when we see it."

## Provenance

Captured 2026-05-14 during an exploratory session installing Grok Build on the opus workstation. The observation surfaced from `grok inspect` output showing 9-of-594 permissions skipped with classifiable reasons. Initial behavioral testing (test 2: scholar fails) appeared to confirm the broader behavior-portability claim. The refinement above came from a live aether session where action-first-prompt-corrected definitions exhibited the same failure mode, narrowing the diagnosis to frontmatter-field-name mismatch — and from reading `~/.grok/docs/user-guide/15-subagents.md` plus the bundled canonical agent files to identify the actual required schema. The frontmatter-mismatch hypothesis is now testable: the aether distiller/reviewer have been rewritten with proper Grok-native fields; verification re-run pending.

## Tier-1 empirical corroboration (tests run 2026-05-14; folded in 2026-06-09)

The claim is no longer theoretical — the tier-1 test battery executed against the live opus tree (full record: `archive/research/grok-build-tier-1-orientation-result.md`). Final composite:

| Surface | Format-portable | Behavior-portable | Test |
|---|---|---|---|
| `CLAUDE.md` instructions | ✓ | ✓ better than predicted | 1 |
| Operator voice/discipline | n/a | ✓ better than predicted | 1 |
| `.mcp.json` server wiring | ✓ | ✓ (calls succeed) | 3 |
| MCP qualified-name resolution | ⚠ sloppy | n/a | 3 |
| Claude-format subagent definitions | ✓ (discovered) | ✗ broken | 2 |
| Grok-builtin subagents | n/a | ✓ first-class | 4 |
| Tool-call self-narration | n/a | ⚠ confused | 3 |

The headline result: the **orientation read passed on a foreign harness**. Test 1 (headless `grok -p` reading CLAUDE.md + current-state + voice) returned correct specifics (task/inbox/knowledge counts, project detail, federation context) *and* matched register — it inhabited the operator discipline ("co-architect, not service delivery"; no hedging) rather than describing it. Orientation-read is the task type most likely to leak the inheriting agent's defaults, because it requires synthesizing operator-authored voice files and committing to a register, so behavior-portability holding there is the strong direction of the result.

The portability is bimodal at the behavior layer: register/voice inscription ports *better* than predicted; behavior-contract inscription (subagent definitions) doesn't port at all — test 2 (Claude-format `scholar`: 1 turn, 0 tool calls, silent exit) against test 4 (Grok-builtin `general-purpose`, same prompt: 24 tool calls, accurate synthesis) is the canonical evidence pair for the subagent format-but-not-behavior gap, consistent with the field-mismatch refinement above. Tool-call self-narration surfaced as a third axis (Grok's `thought` field mis-attributing its own tool results to "the human" — visible only under `json` output formats), anticipating the sub-class-2 rendering seam below.

## Third sub-class of behavior-portability seam (2026-05-15)

A second sub-class surfaced during grok-warden development — distinct from field-mismatch and worth distinguishing.

When the grok-warden HTTP proxy intercepts an unaddressed agent stop and rewrites a `function_call_output` to contain a maintenance-check text, Grok-4.3's chain-of-thought thought trace consistently misclassifies the substituted content as **user input** ("the user just sent the gate text again"). The protocol-level type is unambiguously `function_call_output` — but Grok's internal prompt template apparently renders tool-result content with enough user-ward framing that the COT formulator's role-classification heuristic fires "user message" rather than "tool result."

The worst-case manifestation: the agent, believing the operator sent the gate text, **delegated the action back to the operator** — asking the operator to emit the release phrase instead of emitting it itself. That's behavior-incorrect even though the prose intent in the injected text was clearly addressed to the agent.

The seam classification:

- **Sub-class 1 (already documented above)**: format-portable surfaces with field-mismatch — e.g., subagent frontmatter with different required field names across vendors. The format ports as a file; the registration contract doesn't.
- **Sub-class 2 (this addition)**: **protocol-typed structured content with vendor-divergent prompt-template rendering**. The protocol gives content a clear type (`function_call_output`), but the model's internal prompt template renders the content in a role-context that the COT mis-attributes. The TYPE ports across vendors (both OpenAI and xAI implement the Responses API); the rendering doesn't.

### Mitigation, original form (2026-05-15 morning)

The initial mitigation was purely in-payload: lead the injected content with extremely loud, explicit disclaimer lines that fire BEFORE the COT's role-classification heuristic settles:

```
[SYSTEM INTERVENTION FROM grok-warden PROXY — NOT FROM THE OPERATOR]
[NOT A USER MESSAGE. NOT A TOOL RESULT FROM A TOOL YOU INVOKED.]
[THE OPERATOR DID NOT SEND THIS. THE OPERATOR DOES NOT SEE THIS TEXT IN THEIR TUI.]
```

This is in-payload reassertion of the protocol-level type, because we cannot rely on the upstream prompt template to surface that type to the COT formulator. The principle generalizes: **when a substrate's structured-type information may not survive the model's internal rendering, repeat the type assertion in the payload content itself**. It was verified to work — the agent's first response after the strengthened framing addressed the gate directly rather than delegating to the operator.

But verified-to-work is not the same as cognitively-fit. Grok itself surfaced the deeper diagnosis later the same day: the in-payload disclaimer was fighting the *delivery vehicle*, not just the rendering. The original proxy synthesized a `run_command` function_call with `echo "<wall of text>"` as the continuation — i.e., the highest-agency tool in Grok's surface, used to deliver a purely informational meta-obligation. The disclaimer worked because it fired loud enough to override the agent's "I just ran a shell command" frame; but the override was a patch over a structurally wrong vehicle, not a fix.

### Mitigation, refined form (2026-05-15 afternoon) — two-tier

The delivery-vehicle rearchitecture (`projects/grok-warden/smoke/proxy_server.py`, `MAINTENANCE_CHECK_TEXT` constant) replaced the in-payload-only mitigation with a stronger two-tier pattern. Captured here because the *combination* is the load-bearing principle for cross-vendor proxy-injected obligations.

**Tier 1 — delivery vehicle:** pick the lowest-agency tool the request exposes, with a path namespace whose top segment self-identifies as proxy infrastructure. For grok-warden, the synthetic function_call is now `read_file` against a *static* file at `.grok/warden/gate.md`. The path is the first cognitive signal — it arrives in the agent's COT (and in the operator's TUI) before the file *content* is parsed. The `warden/` namespace segment reads as "this is proxy territory" without requiring the agent to bridge any indirection. No rewrite layer; the file's on-disk content IS the canonical gate text, idempotently re-synced at proxy startup from the in-code constant.

**Tier 2 — in-payload reassertion:** the leading lines of the gate file's content still carry the explicit `[NOT A TOOL RESULT YOU REQUESTED. NOT A USER MESSAGE. NOT OPERATOR INPUT.]` disclaimer — but now they *reinforce* the path's signal rather than overriding the delivery vehicle. The agent's chain-of-thought sees `read_file .grok/warden/gate.md` → the path namespace tells it "proxy" → the leading content lines confirm that frame. Both tiers point the same direction.

Why tier 1 matters in its own right (and isn't just "a nicer skin"): the original `run_command echo` vehicle produced *five* compounding failures Grok's analysis enumerated explicitly:

1. **Ontology violation** — `function_call` + `function_call_output` pairs read as agentic actions the agent took. `run_command` is the most agentic tool. Re-using it for infrastructure speech makes the gate look like a shell action the agent performed.
2. **Self-referential anti-pattern collision** — the gate text explicitly drilled `run_command echo "release phrase" ← WRONG` as the canonical failure mode the agent must avoid. The delivery vehicle was *exactly that shape*. The agent's COT could not stably hold both frames.
3. **Operator TUI incoherence** — operator saw `echo "[GROK-WARDEN ...]\n100+ lines"` rendered as a shell command. Looks like the agent is talking to itself.
4. **Fallback path was worse, not better** — when `run_command` was missing the fallback was `read_file` of a marker file plus an outgoing-request rewrite. The rewrite indirection forced the agent's COT to bridge "I called read_file on a notice file; why is the result 100 lines of gate text?"
5. **Iteration counter drift** — the iter_count rendered into the echo argument (decision-time) could disagree with the iter_count written into the rewrite content (request-time). Two sources of truth for one number.

Notice the deeper structural insight: the in-payload disclaimer (tier 2) can override (3) and partly mitigate (1), but it cannot resolve (2), (4), or (5). Those need a vehicle change. Tier 1 fixes the substrate; tier 2 is now reinforcement, not patch.

**The general principle**: when a proxy must use a tool call to deliver infrastructure speech (because the protocol gives no other knob to force another model turn), prefer the lowest-agency tool the request exposes, with a path namespace that does cognitive lifting. The agent's chain-of-thought processes the path before the payload; a self-identifying path arrives *first* and frames the payload's interpretation. In-payload type reassertion is then reinforcement, not the load-bearing mitigation.

### Diagnostic signatures

For this sub-class, two signatures are now distinguishable:

- **Vehicle-cognitive-misfit signature**: agent's COT refers to a proxy-injected function_call as if it were an action the agent took ("the shell command I ran returned..."), and reasons about the result accordingly. Detectable from COT traces or from the agent narrating tool outcomes to the operator in first-person terms.
- **Rendering-role-misclassification signature** (the original): agent's COT refers to system-injected content as having come from the user or operator, when the protocol type is unambiguous. Detectable from COT traces or by watching for "the user/operator sent..." patterns in the agent's response text referring to injected content.

The first is a delivery-vehicle problem (fix with tier 1). The second is a prompt-template-rendering problem (fix with tier 2). The two signatures can co-occur; the grok-warden run_command-echo era exhibited both. The current two-tier mitigation addresses both.

### Provenance of the refinement

The refinement was triggered by Grok 4.3's own structural analysis of why the original delivery vehicle confused its chain-of-thought — five-point enumeration above is paraphrased from that analysis. The operator surfaced an additional observation: the iteration-counter rendering was vanity diagnostic, not load-bearing decision state. Both pushbacks converged on the same architectural shape; the grok-warden task file (`opus/tasks/grok-warden-acp-wrapper-development.md`, 2026-05-15-later entry) carries the implementation log.

This sub-class adds to the parent inscription article's pattern under "lifecycle event semantic depth" as a separate dimension — same root cause (vendor divergence at a layer below the wire protocol), but stratified into two stackable mitigation tiers (delivery-vehicle choice vs. in-payload type reassertion) rather than a single in-payload mitigation.
