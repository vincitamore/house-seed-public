---
type: knowledge
created: 2026-01-26
updated: '2026-06-09'
tags:
  - claude-code
  - tooling
  - agents
  - pattern
  - trust
  - cost-optimization
title: Subagent Orchestration Patterns
date created: 'Monday, January 26th 2026, 9:20:07 am'
date modified: 'Tuesday, January 27th 2026, 1:49:44 pm'
---

# Subagent Orchestration Patterns

Patterns for effective multi-agent workflows in Claude Code.

## Core Principle

Subagents spawn fresh - they have no access to previous agents' outputs or conversation context. **File-based handoffs are mandatory** for dependent workflows.

## Anti-Pattern: Context Assumption

```
# WRONG - architect can't see scholar output
Task(scholar, "Research X")  → returns tool output
Task(architect, "Synthesize the research above")  → fails, sees nothing
```

## Council Grounding Requirement

When spawning council/deliberation agents to analyze a **derivative work** (template, fork, adaptation), the agents must be explicitly grounded in the **source system** they're deriving from.

**Failure mode**: Council analyzes template in isolation → recommendations optimize for abstract principles → implementation diverges from battle-tested patterns in the source.

**Example failure**: Council recommends "increase density in first 50 lines" → implementer interprets as "gut the document" → removes all operational instructions that the source system relies on.

**The fix**: Prompt council agents to read the working source system first, then evaluate the derivative:
- "Read the source CLAUDE.md. How does it handle X?"
- "Does the template preserve this? Should it?"
- "What in the source is load-bearing that the template must keep?"

Without grounding, agents lack context for distinguishing operational content (load-bearing) from explanatory padding (removable).

## Correct Pattern: File Handoff

```
# RIGHT - explicit file bridge
Task(scholar, "Research X, write findings to knowledge/x-research.md")
Task(architect, "Read knowledge/x-research.md and synthesize")
```

## Dependency Structures

### When to use parallel (independent)

- Truly orthogonal tasks with no shared output
- Example: `run tests` + `check formatting` + `lint code`

### When to use sequential (dependent) - DEFAULT FOR RESEARCH

- Research → synthesis workflows
- Analysis → recommendation workflows
- Any multi-step intellectual work

Sequential with file bridges should be the **default mode** for most substantive work. Experience shows dependent structures improve output fidelity substantially.

## Task Setup Pattern

**CRITICAL**: TaskCreate tracks visibility/progress but doesn't prevent parallel execution. You must **manually sequence** dependent Task tool calls.

```
# 1. Create tasks with dependencies
TaskCreate("Research area A")  → task 1
TaskCreate("Research area B")  → task 2
TaskCreate("Synthesize findings")  → task 3
TaskUpdate(task3, addBlockedBy=[task1, task2])

# 2. Mark in_progress, spawn research agents (can be parallel if independent)
TaskUpdate(task1, status="in_progress")
TaskUpdate(task2, status="in_progress")
Task(scholar, "Research A. Write to knowledge/a-research.md")  # parallel OK
Task(scholar, "Research B. Write to knowledge/b-research.md")  # parallel OK

# 3. WAIT for results, then mark complete
TaskUpdate(task1, status="completed")
TaskUpdate(task2, status="completed")

# 4. NOW launch dependent task (reads files from steps above)
TaskUpdate(task3, status="in_progress")
Task(architect, "Read knowledge/a-research.md and knowledge/b-research.md.
               Synthesize into knowledge/synthesis.md")
TaskUpdate(task3, status="completed")
```

**Anti-pattern**: Launching research + synthesis agents in parallel. The synthesis agent spawns fresh and cannot see research results until they're written to files.

## Verification Ordering: Verify AFTER the Spawn, Never in the Same Block

A verification step *depends on* the agent it verifies — treat it like any other dependent call and put it in a **later turn**, after the spawn returns.

```
# WRONG - verification runs concurrently with the agent, before it has written anything
Task(gatherer, "Write forge/handles/x.md and forge/output/x.md")
Bash("test -f forge/handles/x.md && test -f forge/output/x.md")  # same block → false negative

# RIGHT - spawn first, verify in the next turn
Task(gatherer, "Write forge/handles/x.md and forge/output/x.md")
# ... wait for the Task result ...
Bash("test -f forge/handles/x.md && test -f forge/output/x.md")
```

**Failure mode**: the same-block verification returns `No such file or directory` for files the agent writes correctly seconds later. The "failure" is an ordering artifact, not a real one — but reported as if real, it mis-credits a transient signal as a substantive outcome (observed in a forge gatherer pipeline, 2026-05-28: both output files flagged missing, both confirmed present with correct frontmatter moments later).

**The rule**: independent calls may share one parallel block; verification of a subagent's side effects is a dependent value and never qualifies. Check falsifiable state at the point where it can actually be true.

## Prompt Construction for Handoffs

Research agent prompts must include:
- Clear scope of research
- **Explicit output file path**
- Format requirements for the output

Synthesis agent prompts must include:
- **Explicit input file paths to read**
- What to do with the research
- Output location

## File Locations for Research Handoffs

| Type | Location |
|------|----------|
| Agent full output | `forge/output/<topic>.md` |
| Agent summary handle | `forge/handles/<topic>.md` (<500 words) |
| Session state snapshots | `forge/sessions/<session-context>.md` |
| Permanent knowledge | `knowledge/<topic>.md` (distilled from forge) |

**Convention**: Every subagent writes BOTH `forge/output/<topic>.md` (full) and `forge/handles/<topic>.md` (summary). Orchestrators read handles for synthesis, dip into full output on demand. See `forge/README.md` for the handle format spec.

## Agent Profile Changes Require Restart

**Key finding:** Changes to agent profiles in `~/.claude/agents/*.md` require a **Claude Code restart** to take effect.

**Symptoms if not restarted:**
- Agent profile shows `tools: Read, Glob, Grep, Bash, Write`
- But agent reports only having `Read, Glob, Grep, Bash`
- Agent uses Bash workaround instead of native Write tool

**Solution:** After editing agent profiles, restart Claude Code (`/exit` then relaunch).

**Verified working (post-restart):**
- All custom agents (architect, scholar, reviewer, explorer, distiller) now have Write access
- Subagents can write files directly without orchestrator intervention
- File-based handoffs work as designed

## Principle Alignment

This pattern instantiates **≡ Structural Correctness** - the structure of the workflow (file bridges, explicit dependencies) ensures correct information flow rather than hoping for it.

---
*Distilled from orchestration failures during Obsidian research, 2026-01-26*
*Council grounding pattern added after template over-correction, 2026-01-27*




## Model Selection: Trust Over Savings

**All subagents should use Opus.** Do not downgrade to Haiku for "simple" tasks.

Hard-won lesson: Haiku output has caused disastrous detours in practice. The theoretical cost savings (1/10th per call) evaporate when human attention is spent verifying, correcting, and recovering from unreliable output. The real cost of a bad subagent result is the human's trust and the rework time.

Cost optimization comes from **scope reduction, not model reduction**:
- `max_turns: 5` for gatherers (bounded cost, full quality — 3 is too tight for 10+ files)
- Minimal prompts via file handles (50 words not 3000)
- Background agents for pre-reading (async, non-blocking)

See for the full scoped delegation pattern.

## Related



