---
type: knowledge
created: 2026-07-08
updated: 2026-07-08
tags: [claude-code, omp, subagents, claude-md, principle-lattice, harness-mechanics, verified]
---

# Subagents inherit CLAUDE.md + the full lattice — under BOTH harnesses

A spawned subagent receives the project's CLAUDE.md **and** the full principle-lattice import as normative substrate, in **both** the OMP and the Claude Code harnesses. It reaches them by different mechanisms; the result is the same.

- **OMP**: the `session-orient` extension fires on the subagent's `session_start` and inlines CLAUDE.md + the `## How to Collaborate` voice + the full lattice (all glyphs, vice modes, curation discipline) into a `<session-context>` block before the assignment. ~60KB. Verified empirically 2026-05-22 (documented in the forge-master skill, "What subagents inherit automatically").
- **Claude Code**: Task-tool AND Workflow subagents inherit the project CLAUDE.md and its `@context/principle-lattice.md` import natively. Verified 2026-07-08 by introspection probes on **both** subagent classes (each instructed to report only what was already in its context, no tool use). Both returned the first glyph verbatim (`∞→0 : Inversion`), the CLAUDE.md heading (`# Opus`), and the `## Working relationship` voice section. The Workflow-agent probe's own system-prompt opening self-identified as "a subagent spawned by a workflow orchestration script" and still carried the full baseline — so the inheritance holds across both the Task-tool and Workflow `agent()` paths, not just one.

**What subagents do NOT inherit** (Claude Code and OMP alike): the orchestrator's conversation transcript, its currently-loaded skills (only the CLAUDE.md/lattice/voice baseline), and its tool-call/todo/file-read state.

## Why this matters — two corrected design reflexes

1. **Do not justify anything by "subagents are lattice-less."** They are not. A design argument of the form "this lens/prompt injects normativity the subagent otherwise lacks" is false under both harnesses (caught 2026-07-08: the sortes skill briefly carried exactly this false justification for lattice-derived lenses; the lenses survive on ordinary grounds — a *loaded* principle is background normativity, not a *foregrounded* directed search move, so a lens that foregrounds ≡/∮ still earns its place, but the "otherwise absent" framing was wrong).
2. **Do not re-paste CLAUDE.md / lattice / voice into a subagent's prompt `context`.** It is already there as substrate; re-pasting wastes the window and duplicates. The prompt `context` is for task-specific background the orient baseline does not carry.

## The ⊢ lesson

This was asserted as fact and built upon before it was checked; the operator held the (correct) opposite and flagged it. A one-subagent introspection probe settled it in ~17s. Harness-mechanics claims are cheap to verify empirically and expensive to carry wrong — probe, don't assume. The same discipline, at the model-behavior layer, produced (a harness fact pinned by controlled test, not doc-read).
