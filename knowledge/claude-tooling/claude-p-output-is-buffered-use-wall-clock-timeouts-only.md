---
type: knowledge
created: 2026-07-02
updated: 2026-07-02
tags: [claude-cli, headless, timeouts, daemon, mercury, gotcha]
---

# `claude -p` output is buffered — use wall-clock timeouts only

Headless `claude -p` with `--output-format text` or `json` writes **nothing to stdout until the entire reply is finished** — no streaming, no incremental chunks, even when the call uses tools in between. Two consequences for any harness that spawns it:

## 1. An idle-on-output timer is a disguised total-runtime cap

A watchdog that kills the child after N seconds "without output" never receives a mid-call reset, so it fires at N seconds of *total* runtime — killing healthy calls that think longer, while reporting them as hung. Exhibit: Mercury's dream planner carried a 90s idle timer and died on 3 of 4 cycles 2026-07-01→02 (`Claude idle timeout (no output for 90s)`), silently degrading each cycle to a fallback plan. The pattern had been copy-propagated across three call sites before the first one was diagnosed.

**Correct shape**: a single wall-clock ceiling sized to the call class (planner/interpreter 5 min, tool-using queries 10 min, commit narration 4 min), `child.kill()` + reject on expiry. A genuinely hung process still dies; a slow-thinking one finishes. If you need earlier hang detection, `--output-format stream-json` emits incremental events an idle timer can legitimately watch — but then the parser must handle the event stream, not a single JSON document.

Applied at: `instruments/mercury/src/dreams.ts` (planner), `interpreter.ts`, `command-executor.ts`, `auto-commit.ts` (`callClaudeJson`), and the original exhibit `dream-eval/run-substrate-health-eval.ts` ("NO idle-on-output timeout: both engines run BUFFERED").

## 2. The `--output-format json` envelope

The stdout document is an envelope, not the reply text. Live-verified fields (2026-07-02): `result` (the reply string), `is_error`, `modelUsage` (keyed by resolved model id — useful to verify a pinned model actually served the call), `duration_ms`, `duration_api_ms`, `num_turns`, `permission_denials`. Parse the envelope, take `.result`, and only then apply any reply-level parsing (fence stripping etc.).

## Companion rules for daemon-spawned `claude -p`

- **Pipe large user content via stdin** (`claude … -p` with no prompt arg reads stdin); argv caps at ~32KB on Windows. System prompts of a few KB are fine as `--system-prompt` argv.
- **Always pass a pinned `--model` id** — an unset model inherits the operator's interactive CLI default and silently spends that quota ( documents the sibling spawn gotcha from the same hardening pass).
- **Strip `CLAUDECODE` and `ANTHROPIC_API_KEY`** from the child env (nested-session check; subscription billing) — `cleanEnvForClaude()` in Mercury, equivalents elsewhere.

## Related

- Genesis exhibits: · (the narration engine built on these rules)
- — the sibling idle-timeout failure mode: a missing `bypassPermissions` flag hangs on an interactive prompt that never arrives, same misleading symptom, different cause
