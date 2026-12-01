---
type: knowledge
created: '2026-02-12'
updated: '2026-02-12'
tags:
  - vitrum
  - mercury
  - architecture
  - instruments
  - decoupling
title: Instrument Observation via File-Based API Endpoints
---
# Instrument Observation via File-Based API Endpoints

When one instrument needs to observe another's state, prefer reading the target's files directly from the shared org root rather than HTTP/IPC between processes.

## Pattern

Vitrum (viewer) needs to display Mercury's (daemon) state. Instead of Mercury exposing an HTTP API that Vitrum calls, Vitrum's Axum server reads Mercury's state files directly from disk:

- `instruments/mercury/mercury.state.json` — parsed via serde_json
- `instruments/mercury/mercury.log` — line-split, pipe-delimited parsing
- `instruments/mercury/conversation.log` — JSONL parsing

## Why This Works

1. **No coupling** — Vitrum doesn't depend on Mercury running. Shows whatever files exist, or "not available."
2. **No new dependencies** — serde_json already in deps; log parsing is string splitting.
3. **File watcher for free** — Vitrum's existing file watcher triggers WebSocket reload events when Mercury writes state, giving the client live updates without polling.
4. **Follows existing patterns** — Same as how Vitrum reads tasks, knowledge, reminders. New Rust handler module + React view.

## When NOT to Use

- When you need to send commands TO the target instrument (use the target's actual API)
- When the data isn't file-based (network state, ephemeral process metrics)
- When latency matters (file I/O adds ~1ms; usually irrelevant for dashboards)

## Implementation Reference

`archive/instruments/vitrum-legacy/src-tauri/src/server/mercury.rs` — three GET endpoints reading Mercury's files.
`archive/instruments/vitrum-legacy/client/src/components/MercuryView.tsx` — React dashboard consuming those endpoints.

## Related

- [[phase-derived-ui-state-over-sentinel-derived-ui-state]] — deriving daemon state from health files rather than sentinel files
- — the daemon whose state is being observed
- — the broader Vitrum-Mercury integration design
