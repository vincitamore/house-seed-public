---
type: knowledge
created: '2026-02-09'
updated: '2026-02-09'
tags:
  - claude-code
  - subagents
  - background-tasks
  - operational-pattern
title: Background Agents Die on Session Idle or Context Compaction
---
# Background Agents Die on Session Idle or Context Compaction

## Problem

Background agents launched via `Task` tool with `run_in_background: true` are killed when:

1. **Session goes idle** — if no user messages keep the session active, there appears to be a timeout mechanism that terminates background processes
2. **Context compaction** — when the conversation rolls over (summary generated), task IDs from the prior context become unresolvable and agents stop executing
3. **Session continuation** — agents from a prior session's context summary cannot be recovered; their task IDs are orphaned

## Evidence

- Launched 25 parallel Opus scholar agents for El Criticón translation
- No user interaction for several minutes
- Session compacted (continuation summary generated)
- Zero files written to disk despite all agents reporting "launched successfully"
- Task IDs from summary were unresolvable in new session context
- Re-launched 6 agents in new session with active user interaction — all progressed normally (50-60K tokens each)

## Operational Rules

1. **Keep sessions warm** — periodic user check-ins prevent idle timeout
2. **Batch conservatively** — 6 parallel agents is proven safe; 25 may overwhelm
3. **Monitor by file output, not task ID** — `Glob` for expected output files is the reliable completion check
4. **Don't trust task IDs across session boundaries** — they die with the session context
5. **Launch next batch only after current batch lands** — prevents cascading loss if session compacts

## Reliable Pattern

```
Launch batch (6 agents) → Keep session active → Glob for files → 
Verify all landed → Launch next batch → Repeat
```

## Related

- `el-criticon-scholar-prompt-template` — the translation prompt pattern
- [[subagent-orchestration-patterns]] — general subagent patterns
- — same shape at the harness-extension layer: don't trust in-memory/session-scoped state to survive an event or session boundary; durable state (files, not task IDs or closures) is the only reliable cross-boundary signal
