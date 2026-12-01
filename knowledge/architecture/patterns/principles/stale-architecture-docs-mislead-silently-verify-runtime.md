---
type: knowledge
created: 2026-04-27
updated: 2026-04-27
tags: [documentation-drift, agent-collaboration, onboarding, verification, runtime-vs-doc]
---

# Stale architecture docs mislead silently — verify runtime before trusting them

## Pattern

Design documents that describe an *earlier* implementation become confident liars when the codebase migrates underneath. They read as authoritative because they were authoritative when written. Any agent (or human) onboarding via those docs builds a coherent plan on stale ground and fails silently — the failure isn't "the doc was missing," it's "the doc was wrong without saying so."

For agents specifically, this failure compounds: the agent reads the doc, summarizes for itself, plans, executes — and never independently checks whether the runtime matches the doc. By the time something breaks, the agent has built a tower of edits in the wrong place.

## How it bit (Vitrum, 2026-04-27)

Vitrum's `ARCHITECTURE.md` described a "Bun + Hono backend" in `packages/server/` with a `"externalBin"` Tauri config. That was the *original* design. The codebase later migrated to an in-process Rust Axum server in `src-tauri/src/server/`, but the doc was never updated and `packages/server/` was left dormant on disk.

When asked to ground the redesign in actual code, an Explore agent read ARCHITECTURE.md plus the Hono source and reported the Hono server as the active implementation. Coherent, faithful summary of what the doc said. The bun-server source compiled fine via `bun build`, the client side talked to `/api/files`, everything *seemed* to work. Three rounds of edits to `packages/server/` shipped — and changed nothing in the running EXE because the Tauri binary started a Rust server it didn't know existed.

A 30-second `grep "start_server" src-tauri/src/main.rs` would have surfaced the truth on the first turn.

## Heuristics

1. **For runtime-affecting changes, verify the runtime, not the docs.** Docs describe intent; the running binary describes reality. If your edit is supposed to change observable behavior, trace the actual entry point — `main.rs`, `index.ts`, `Dockerfile CMD`, `tauri.conf.json` — and confirm your edit is on the path it executes.

2. **Multi-implementation repos are red flags.** If both `packages/server/` (Bun/TS) AND `src-tauri/src/server/` (Rust) exist, one of them is probably dead weight. Don't assume the one named in the doc is the live one. Confirm via the entry point.

3. **Look for `externalBin`, `sidecar`, `cmd`, `CMD`, `entrypoint` in build/run config.** These declare what actually runs. If they don't reference the source you're editing, you're editing dead code.

4. **Re-test after server-side edits with the *same* binary the operator runs.** If the operator launches `vitrum.exe`, your test path must be `vitrum.exe`. A `cargo check` or a `bun build` succeeding doesn't prove your code path is reachable from the deployed binary — it just proves your edit compiles.

5. **When you discover a stale doc, patch it immediately with a warning.** The doc is the system's memory; if you fix the runtime mismatch in code without flagging the doc, the next agent walks into the same trap. A warning at the top of the doc — "this section is outdated, see X for current architecture" — is cheap and prevents recurrence.

## Symptoms that should trigger verification

- Edits compile cleanly but don't change observable behavior
- The running app shows different shapes/fields than your latest server response would
- A test in the dev server (`pnpm dev:server`) succeeds but the same test against the bundled binary fails
- The codebase has two implementations of the same thing in different folders
- Documentation cites a version number, dependency, or framework that doesn't appear in `package.json` / `Cargo.toml`

Any of these is sufficient grounds to drop the current edit thread and verify the runtime before continuing.

## Cost calculus

The cost of one extra `grep`/`Read` to verify the runtime entry point: ~30 seconds.

The cost of writing a Phase-1, Phase-2, and Phase-2-bugfix worth of code into the wrong server: hours of agent time, two operator-test rounds, three Tauri release builds (each ~3 minutes), and an erosion of trust ("the AI built me something that didn't work three times in a row"). The asymmetry is enormous.

**Verify first. Always cheaper than recovery.**

## Field-tested

Vitrum KB tab Phase 1 → Phase 2 → cross-system fix (2026-04-27). Operator caught it on the third deploy when wikilinks resolved nowhere. Trail of breadcrumbs: stale ARCHITECTURE.md → Explore agent's faithful summary → my failure to verify → three rounds of edits to the wrong server → operator pointing out the obvious. Doc patched with a warning at the top + an "ACTIVE SERVER" callout in the project-tree section. The same warning structure should be applied to any doc describing a runtime that has been replaced underneath.

## Related

- [[knowledge/architecture/patterns/principles/reflexive-pattern-application-kb-exhibits-its-own-diagnosed-failures]] — same family: the system's own architecture docs failed in exactly the way the KB warns about
- — verification discipline; this pattern is the same idea applied to documentation truth
- — the entry-point file is a primitive (load-bearing reality); design docs are opinions about it
- [[orientation-over-multiplication-agent-depth-without-ennui]] — orienting against the runtime saves multiplied effort downstream
