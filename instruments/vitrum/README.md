# Vitrum

The glass through which opus is seen — the knowledge/org instrument. A Bun/TypeScript
workspace: one daemon that owns the live org index, and clients that read it. Write
authority is `@vitrum/regula`; every writer goes through it.

## Layout

| Package | Role |
|---------|------|
| `packages/daemon` | The Vitrum daemon (`127.0.0.1:3850`) — live org index (recursive file-watcher), wikilink/backlink resolver, graph (typed-edge merge, `?shape=v2`), fuzzy search, mercury/qmd proxies |
| `packages/regula` | The write authority — org-document schema, legal lifecycle transitions, folder placement, lint. See its README for the charter |
| `packages/cli` | Two bins from one codebase: `regula` (the org verbs — agent surface) and `vitrum` (the dash launcher — operator surface) |
| `packages/tui` | The OpenTUI dashboard (bare `vitrum` opens it) — Dashboard / Tasks / Inbox / Reminders / Knowledge / Files / Graph / Forge / Mercury members |
| `packages/parity` | Golden-master parity harness (`parity record` / `parity replay`) used to verify the Bun daemon against the legacy Rust daemon during the 2026-07 migration; legacy-target replay flows are historical |
| `patches/` | pnpm patched dependencies (`@opentui/core` UAF mitigation) + the opentui.dll native fix |

## Run

- `vitrum` — opens the dash; auto-spawns the daemon on 3850 if nothing answers
- `regula <verb>` — org CRUD (daemon-independent) + index reads (over the daemon)
- `bun packages/daemon/src/index.ts <org_root> --port 3850` — daemon standalone
- `pnpm test` — full workspace test sweep (all five packages)

## History

The original Tauri/Rust tier — Axum daemon on 3847, React GUI/PWA client, and the
`@vitrum/mcp` server — was archived 2026-07-03 to `archive/instruments/vitrum-legacy/`
(history followed the `git mv`; the archived ARCHITECTURE.md documents that tier).
Operating doctrine lives in the `/vitrum` skill.
