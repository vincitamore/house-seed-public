---
type: knowledge
created: '2026-05-14'
updated: '2026-05-14'
tags:
  - architecture
  - sovereignty
  - cross-agent
  - hooks
  - governance
  - inscription
  - grok-build
  - agent-cli
title: Hook blocking power depends on runtime ownership of the signal layer
---

# Hook blocking power is not portable across runtimes

> Even when two agent CLIs expose hooks with the same event names, the *blocking capability* of those events depends on whether the runtime owns the signal each event derives from. The Anthropic-style tool-use protocol emits the agent's stop decision as a message-level metadata field (stop_reason), not a tool call. A hook subscribed to "Stop" can therefore only block when the runtime owns that metadata-emission step at the same layer as hook dispatch — which Claude Code does (it IS the runtime) and Grok Build does not (by documented design). This is a fourth class of inscription seam beyond the format / behavior / governance-grammar layers the parent article enumerates.

## The concrete finding that prompted this

Grok Build (xAI's agent CLI, May 2026) implements project-scoped hooks at `.grok/hooks/*.json` with the same event vocabulary as Claude Code: `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `Stop`, `Notification`, `SessionEnd`, `PreCompact`. The hooks doc table is explicit about which can block:

| Event | Blocking? |
|---|---|
| `PreToolUse` | **Yes — can deny** |
| All others (including `Stop`) | No |

The decision schema (`{"decision":"deny","reason":"..."}` on stdout) is documented only for "blocking hooks" and "blocks a tool call" — not a turn-end. Stop is grouped with passive events where "stdout is ignored." No exit code, no JSON value, no config flag, no env var promotes Stop to blocking. Binary strings search confirms — there is no hidden stop-decision symbol table.

## Why this is structural

The Anthropic API and equivalent tool-use protocols emit `stop_reason` as metadata on the final assistant message. The model decides to stop emitting tokens; nothing is "called" to indicate stop. PreToolUse hooks fire on tool dispatch — there's no tool dispatch at end-of-turn for them to intercept. So a Stop hook is by necessity *post-facto notification*, not a guard.

To make Stop blocking requires owning the signal at the same layer as hook dispatch. Two architectures qualify:

1. **Runtime ownership (in-process)**. The agent CLI IS the runtime. It sees `stop_reason` on the assistant message, runs the Stop hook before returning control to the operator, and can refuse to return — synthetically forwarding the conversation as if the operator hadn't been handed back. Claude Code does this. The hook can output an exit-2 / decision-deny and the runtime honors it.

2. **External wrapper (out-of-process)**. A separate process wraps the agent CLI at the protocol layer (Agent Client Protocol / MCP / raw API). It subscribes to the message stream, sees `stop_reason` events, runs equivalent hook logic, and can synthetically inject a continuation message before returning to the operator. This is what `grok agent stdio` (ACP) makes possible — but it requires substantial additional engineering. The maintenance-enforcer becomes an instrument in its own right.

Grok Build chose neither for Stop. The documented design treats Stop as passive — a *notification* about agent state, not a *guard* on agent termination. This is a deliberate architectural decision, not an oversight.

## What this refines in the inscription article

The parent article [[authored-substrate-inscribes-the-authoring-agent-profile]] enumerates several inscription seams: subprocess prompts, hook ritual contracts (regex extraction failure), context-load economics, autonomy defaults, rhetorical register. The companion piece [[format-portable-vs-behavior-portable-substrate-surfaces]] adds: *configuration field-name shapes*. This finding adds a fourth class:

**Lifecycle-event semantic depth.** Two runtimes can publish identical event vocabularies (same names, same matchers, same JSON envelopes) while diverging on which events are *guards* vs *notifications*. The blocking power of each event is a function of the runtime's relationship to the underlying signal layer, not of the hook system's surface design. Documented event names don't guarantee documented blocking power.

This generalizes: any maintenance, governance, or safety policy implemented as a hook on a specific lifecycle event must check whether the inheriting runtime treats that event as a guard. If it's a notification, the policy degrades from "hard enforcement" to "post-facto signal" without warning, and the failure mode is silent — the hook fires, the hook decides to gate, and the gate's deny goes to /dev/null.

## Diagnostic signature

A maintenance gate (or equivalent governance check) that "feels like it's working but sneaks past" in a freshly-forked or cross-runtime context — investigate first whether the lifecycle event the gate hooks into is actually blocking in the new runtime. Symptoms:

- The hook script runs (visible in logs / hook-list)
- The hook script makes the right decision (visible in its own output / state files)
- The agent ends the turn anyway
- The next turn proceeds without operator-noticed friction

This pattern is the canonical falsification of an unstated assumption: "this hook can block, like the previous one did." When the assumption was reasonable (event name matched, hook discovery matched, decision-JSON shape looked the same), the seam is hard to spot until you read the runtime's blocking table specifically.

## Mitigation patterns when hard-blocking is unavailable

Three reachable improvements get to ~70-80% of hard-block practical value without requiring an external wrapper. Order of implementation difficulty:

### 1. Sticky gate that resists auto-clear

Default: any recent write to capture-watched paths satisfies the gate. Sticky: once the gate is set, *only* an explicit operator release phrase OR a write to a path *created after the gate was set* clears it. An incidental edit to an unrelated capture file no longer counts. This prevents the "lucky sneak-past" failure mode.

### 2. Proactive PreToolUse triggers

Use the one blocking event you do have. PreToolUse fires on every tool call, including the heavy ones that signal "substantial work just happened" (subagent spawn, MCP writes, batched edits). Have PreToolUse *create* the gate file forward-looking when those tools fire. The gate then fires at the right moment (just after heavy work) rather than only after-the-fact at Stop. The agent feels pressure in the same turn the work happened.

### 3. Amplified UserPromptSubmit injection

UserPromptSubmit fires on every operator turn and can read the gate state. Have the injected reminder *ratchet* over consecutive turns the gate stays open: turn 1 is a polite reminder, turn 2 is bold and explicit, turn 3 is interpreted as the operator implicitly asking the agent to capture *immediately* before answering the prompt. The agent's compliance with the injection becomes the soft-blocking surrogate. (Caveat: this depends on the agent honoring the injection. A misaligned agent could ignore it. Hard-block has no such failure mode.)

### 4. External ACP wrapper (the real fix — with one important precondition)

If the project budgets justify it, wrap the agent CLI in a process that owns the protocol stream. Subscribes to `stop_reason` events. Runs your Stop hook. On deny, synthesizes a continuation message rather than returning control. This is architecturally equivalent to Claude Code's internal mechanism, moved out-of-process. The wrapper becomes a long-lived instrument — opus's Mercury equivalent, but for Grok. Substantial engineering, but it's the only path to true behavioral parity.

**Precondition: the wrapper option is only feasible without rebuilding the UI surface if the agent CLI is built split-process** (pager front-end communicating with agent backend via stdio JSON-RPC or similar IPC). In that case, the wrapper can sit between them as a transparent MITM proxy — the operator continues using the native TUI; the wrapper invisibly enforces hard-block by withholding `stop_reason` signals from the front-end and synthesizing continuations into the backend.

**When the agent CLI is monolithic** (pager and agent runtime in one process, communicating via in-memory channels), there is no external IPC boundary to MITM. The wrapper must BE the ACP client, which means BUILDING a replacement UI surface. The choice becomes: rebuild the front-end (substantial), accept the soft-gate (limited), or drop the inheriting runtime (clean exit).

Verified instances:
- **Grok Build is monolithic** (verified 2026-05-14 via process-tree inspection during active prompt processing — single PID hosts pager, agent runtime, and subagent execution; only external child is the MCP server because MCPs are stdio JSON-RPC by protocol design). The MITM proxy escape hatch is closed; the wrapper option requires UI rebuild. Captured at `inbox/investigations/grok-tui-spawns-separate-agent-process-mitm-proxy-feasibility.md`.
- **Claude Code is monolithic-but-internally-aware** — it owns its own stop signal at the same layer as hook dispatch (runtime ownership pattern from option 1 above), which is why option 4 is unnecessary there.

The split-process pattern is structurally rare for self-contained CLI agents. Most are built for either embedding (IDE plugins, where the agent IS a subprocess of the editor) or for stand-alone interactive use (monolithic TUI). The split-process-AND-stand-alone-TUI shape would be a deliberate engineering choice for extensibility, and Grok did not make it.

The practical implication: when evaluating a new agent CLI for cross-runtime governance discipline, check the process architecture early. If monolithic, the wrapper investment is one or two orders of magnitude larger (build a UI vs. proxy an IPC stream) and the practical question collapses to "is this runtime worth that much effort, or is the originating runtime good enough?"

## Why this matters beyond Grok

This same diagnosis applies whenever an organizational discipline depends on a specific lifecycle event being able to halt or redirect agent behavior. As the agent-CLI ecosystem multiplies (Claude Code, Grok Build, OpenCode, Aider, Cursor's agent mode, etc.), the surface vocabulary will converge — everyone publishes the same event names because Claude Code set the template. The *semantics* will diverge, often silently. A maintenance system built on hard-blocking Stop in Claude Code is not portable to a Grok-based fork even when the hook *file* ports byte-identically.

The architectural inverse is worth stating: if you are designing a governance system you want portable across runtimes, do not depend on hard-blocking Stop. Build the discipline out of the surfaces that ARE portable — PreToolUse denies, state files, UserPromptSubmit injections, external wrappers. The brittleness of "everyone has Stop" is a category error.

## Postscript 2026-05-19 — omp is the third instance, and it's the affirmative one

The original article enumerated two architectures that can hard-block on stop: (1) runtime ownership in-process (Claude Code), and (2) external ACP wrapper out-of-process. A third class exists and was missed: **runtime ownership PLUS extension API that exposes the continuation primitive**. Oh My Pi (omp, 2026-05-14+) implements this.

omp gives extensions two independent mechanisms, both with the runtime owning the signal layer:

- **TTSR (Time-Traveling Stream Rules)**. A `Rule` with `condition: [regex...]` and `interruptMode: prose-only|always` triggers mid-stream: `agent.abort()` fires immediately when the assistant's text stream matches, a hidden `<system-interrupt>` custom_message is appended carrying the rule body, and `agent.continue()` regenerates with the interrupt now in context. Functionally equivalent to Claude Code's `{decision: "block", reason}` synthesis, but strictly better — fires *before* the model commits to a stop_reason rather than after.
- **`pi.sendUserMessage` / `pi.sendMessage` with `deliverAs: "followUp" | "nextTurn"` and `triggerTurn: true`**. From a `turn_end` handler, the extension calls `sendUserMessage(reminder)` and the runtime queues a synthetic user message before returning control. The operator cannot get the prompt back until the synthesized turn completes. This is the in-process equivalent of the "external ACP wrapper" pattern from option 2 above — except no wrapper, no UI rebuild, no IPC proxying.

The maintenance gate at `~/.omp/agent/extensions/maintenance-gate/` (2026-05-19) ships both layers as belt-and-suspenders: TTSR rule catches end-of-task phrasing mid-stream; extension `turn_end` handler synthesizes a continuation if the rule was missed. 9/9 behavioral scenarios verified against a mocked `ExtensionAPI`.

### What this refines

The article's structural claim — *blocking power depends on runtime ownership of the signal layer* — still holds and is now better supported. What changes is the enumeration of architectures that satisfy the claim:

1. Runtime ownership, no extension primitive (Claude Code) — works because the runtime *is* the hook dispatcher
2. External wrapper (theoretical, never implemented for Grok due to monolithic UI)
3. **Runtime ownership + extension continuation primitive (omp)** — works because the runtime owns the stop signal AND exposes the continuation injector to extensions

The taxonomy class (3) is the cleanest of the three: the discipline lives in user-level files (`~/.omp/agent/extensions/<name>/`) without modifying the runtime or building a wrapper UI, while still getting hard-block semantics at the structurally-correct layer.

### Diagnostic flip

The diagnostic signature from §"Diagnostic signature" above still applies — but inverted as evaluation criteria for new runtimes:

- Does the runtime own the stop signal at the same layer as event dispatch? (necessary)
- Does it expose a synthetic-continuation primitive to extensions? (sufficient — class 3)
- If only the first: can the operator stomach the external-wrapper investment? (class 2 — usually no, monolithic UI rebuilds are prohibitive)
- If neither: accept soft-gate or drop the runtime (class 2 unreachable)

omp passes both checks. Claude Code passes the first (and doesn't need the second because it IS the runtime). Grok Build fails both. The category "everyone has Stop, so everyone can hard-block" remains a category error; the corrected reading is "everyone can hard-block who owns the signal layer at the dispatch layer, by whatever exposed primitive — and that's a smaller set than the surface vocabulary suggests."

### Provenance for this postscript

Captured 2026-05-19 during the first opus omp session, after building the maintenance-gate extension. The earlier turn in that conversation gave the wrong generalization of the original article — claimed hard-block-on-stop was "structurally unreachable" in omp without an external wrapper. Operator pushed back ("Is there really no way to make a hard block stop hook here?"); investigation of `omp://ttsr-injection-lifecycle.md` and `omp://extensions.md` surfaced the TTSR and `sendUserMessage`+`triggerTurn` primitives. The retraction is recorded inline in the working session transcript; this postscript is the load-bearing form.

## Provenance

Captured 2026-05-14 during the cross-tree review of `aether/` (the Grok-Build-calibrated fork of opus). Operator asked, "Is there really no way to make Grok's Stop hook blocking?" after observing that aether's port of the maintenance gate had soft-failed in a long verification session — the gate didn't fire because an incidental write to a capture file counted as satisfaction. Investigation followed three avenues: (a) full docs schema across all hook events in `~/.grok/docs/user-guide/10-hooks.md`, (b) binary strings search for stop-decision semantics, (c) creative use of PreToolUse as a stop-time gate. All three confirmed the structural conclusion. This article is the architectural justification both for accepting the soft-gate limitation in aether's near-term and for treating a Grok-wrapping ACP daemon as a credible long-term instrument.

Related:
- [[authored-substrate-inscribes-the-authoring-agent-profile]] — parent pattern
- [[format-portable-vs-behavior-portable-substrate-surfaces]] — same diagnosis at the configuration-field-name layer; this article applies it at the lifecycle-event-semantics layer
- — same "runtime ownership of the signal layer at session_start" architecture, applied to detecting reverted source patches rather than synthesizing a stop-hook continuation
- `aether/tasks/aether-porting-roadmap-and-initial-calibration.md` — the porting roadmap where the maintenance gate weakness is now a known item
- `aether/inbox/captures/cross-tree-review-from-opus-2026-05-14.md` — the cross-tree review session where this surfaced
