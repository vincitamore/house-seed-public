---
name: vitrum
description: "Vitrum — opus's knowledge/org instrument at instruments/vitrum/ (a clean Bun workspace: packages/{regula,cli,tui,daemon}). THE daemon is the Bun/TypeScript one at packages/daemon/ on 127.0.0.1:3850: index + wikilink/backlink resolver + graph (typed-edge merge, ?shape=v2) + fuzzy search + live file-watcher + mercury/qmd proxies, with @vitrum/regula as its parse core. Clients: the `regula` CLI (agent org surface — regula-direct CRUD + daemon index reads; /regula is its operating skill) + the dash (bare `vitrum` — the glass; operator+agent). Write authority is @vitrum/regula (schema/lifecycle/placement/lint); federation lands last as an amore-stack sidecar. Use when operating or developing Vitrum: the daemon, the CLI, the dashboard, the regula write-core, the knowledge graph, or the parity harness. Load /opentui alongside for TUI-building craft. SKIP for plain org CRUD/reads that touch no instrument code or daemon internals — that is /regula usage, not Vitrum development. NOT local inference."
allowed-tools: Read, Edit, Write, Glob, Grep, Bash
---

# vitrum — instrument operating + development guide

Vitrum is opus's **knowledge/org instrument** — the lens onto the org system. The **Bun daemon** (`packages/daemon/`, port 3850) owns the live index (documents, wikilink/backlink resolver, graph, search, file-watcher, mercury/qmd proxies) and serves it over HTTP/JSON to the **clients** — the CLI (agent org surface) and the OpenTUI dash. This skill is operational: how to operate the daemon, develop the CLI + TUI, and reason about the read/write authority split.

> *vitrum* — Latin: glass. The viewer. This skill grows with the build — see §0.2.

---

## §0 · What Vitrum is + the disciplines

### §0.1 · The one architectural fact: daemon + clients, reads vs writes

**Vitrum is a daemon with many clients, and authority is split by direction.**

- **The Bun daemon owns READS** (`packages/daemon/`, `127.0.0.1:3850`) — the live index (recursive file-watcher, one admission filter), wikilink/backlink resolver, graph (typed-edge merge, `?shape=v2`), fuzzy search, mercury/qmd proxies. This is what the CLI and dash read.
- **`@vitrum/regula` owns WRITES** — schema, legal lifecycle transitions, folder placement, lint. The single write-core, shared by the CLI and TUI (see §4); also the Bun daemon's parse core.
- **Legacy code is read-only reference, nothing runs from it**: the Rust/Axum daemon, Tauri shell, React GUI/PWA and `@vitrum/mcp` at archive/instruments/vitrum-legacy/ (originating house) (the federation integration code is the named reference value), and the examen MCP at archive/instruments/examen/ (originating house). SSH + the TUI covers mobile; a remote/mobile surface, if wanted, builds fresh on the Bun daemon.
- **Clients by bin:** `regula` = the org verbs (agent surface, the rule's hand); bare `vitrum` = the dash (operator surface, the glass). A client exit never stops the daemon.

The CLI is **hybrid by design**: it mutates through `regula` (direct-file, daemon-independent — works even when the daemon is down) and reads the index over the Bun daemon's HTTP API (graph/search/backlinks live only there).

### §0.2 · Skill maintenance — inline, not batched (the build is live)

> **A stale skill is worse than no skill.** Vitrum's CLI + TUI are under active construction; this skill is the operational map of a moving surface. Keep it accurate as you build — drift here misleads the next session.

**The canonical verb surface is `regula commands --json`** (the CLI's own capability manifest — `packages/cli/src/commands.ts`), not §3's table. The table is a hand-annotated snapshot for orientation; when it and the manifest disagree, the manifest wins and the table is stale.

**When this skill MUST be updated (in the same change that creates the fact):**
- **You add or change a CLI verb** → §3's command surface gets the row, before the commit (and it must match `regula commands --json`).
- **You add a `regula` verb or change a lifecycle rule** → §4 gets it, before the commit.
- **You build or change a TUI member** → §5 gets it, before the commit.
- **You change the daemon's API or operating model** (a new route an agent uses, a standalone daemon mode, a port/bind change) → §1/§2, before the commit.
- **You hit a non-obvious gotcha** → §6, before the next commit. The act of noticing is the trigger.
- **The org-surface CLI grows or repoints** (a verb lands, a client repoints, a skill moves) → update §1 + §3 and the `/regula` skill together.

This skill carries operational state only. Doctrine + decisions live in the task and `inbox/decisions/`; history in git. Don't accrete changelogs here.

### §0.3 · Deferral discipline

Default is do-now. Defer only with a **concrete trigger** ("when the CLI reaches examen parity", "when headless SSH needs a standalone daemon") or an honest indefinite reason. No calendar buckets ("v1", "later").

### §0.4 · Where "what's the current build" lives

NOT here. The active build + ordered plan live in (the single surface for all vitrum/vinculum work); the TUI architecture decision in. This skill describes *what exists and how to use it*.

---

## §1 · Architecture

```
                      ┌─────────────────────────────────────────────┐
   WRITES             │  @vitrum/regula  (Bun/TS, packages/regula)   │
   (schema/lifecycle) │  schema · legal transitions · placement ·    │
                      │  lint — the single write authority           │
                      └───────────────▲─────────────▲────────────────┘
                                      │ direct-file  │ direct-file
                    ┌─────────────────┴───┐   ┌──────┴────────────────┐
                    │  `regula` (agent —  │   │  `vitrum` (operator — │
                    │  the org verbs)     │   │  the dash/glass)      │
                    └─────────┬───────────┘   └──────┬────────────────┘
   READS                     │ HTTP /api/*          │ HTTP /api/*
   (index/graph/search) ┌────▼──────────────────────▼────────────────┐
                        │  Bun daemon  (packages/daemon/) :3850       │
                        │  live index (fs.watch) · backlinks · GRAPH  │
                        │  (typed-edge merge) · search · mercury/qmd  │
                        └─────────────────────────────────────────────┘
```

**One write authority (north star).** The org system has one source (frontmatter-in-files, schema'd by CLAUDE.md). Two write-encoders of one schema = latent drift, so `regula` is the single write authority every client defers to; `/regula` is its operating skill. Operator surface = TUI; agent surface = CLI; one daemon + one regula under both.

---

## §2 · Operating the daemon

**The Bun daemon (3850) is THE daemon** — `bun packages/daemon/src/index.ts <org_root> --port 3850` from `instruments/vitrum`, or `bun run start` inside `packages/daemon` (its package.json `start` script), on any OS (or let the dash's `ensureDaemon` spawn it); live file-watcher, `--no-watch` opt-out, `/api/daemon/status` identity handshake.

- **Bind:** HTTP on `127.0.0.1:{port}` (default **3850**), loopback only. **All `/api/*` routes are unauthenticated on loopback** — a local CLI/TUI client needs no token. There is **no remote listener**; a remote/mobile surface is a deliberate build-fresh scope on this daemon (HTTPS + auth + the mutating tier — see below).
- **Parse core:** the daemon imports `@vitrum/regula` as its parse/write core — one parser for the whole schema (Workstream C in ). regula carries legacy-exact overrides: frontmatter is ALL-OR-NOTHING (a type-mismatched field like string-form `tags:` voids the whole struct); raw-scalar verbatim dates + signature block-maps; title/links/excerpt rules.
- **Identity handshake:** `/api/daemon/status` (shape-compatible with the TUI's `isDaemonUp`; reports no PTY + `info.service: vitrum-bun-daemon`).
- **File-watcher:** recursive `fs.watch` keeps the index current. Every event passes the SAME `shouldExclude` as the walk (`core/watcher.ts` — one admission filter; never fork it). Debounced batches (300ms quiet / 2s max-wait, `$VITRUM_WATCH_DEBOUNCE_MS`) re-parse changed docs and refill the SAME Map instances in place (cold-rebuild-equivalence pinned by test). Unclassifiable events (null filename, admitted-dir events, vanished dirs holding docs, >200-path storms) fall back to a full reconcile through the same `applyChanges` path. `--no-watch` opts out. win32: event names arrive backslash-relative; creates fire rename+change pairs (deduped); the FIRST write into a new dir takes the reconcile path, writes into existing dirs the fast batch path (`reindex: N updated … ms` log line).
- **Mercury + qmd routes:** `/api/mercury/{health,status,log,halt,wake,sleep,dream}` (state-file reads and sentinel writes under instruments/mercury/ (originating house); Mercury, the autonomous dream daemon, is not present in this house, so these routes answer offline) and `/api/qmd/search` (HTTP client to the warm qmd daemon on 8181, IPv6-probe fallback).
- **Graph shapes:** `/api/graph?shape=v2` serves kind:file nodes, the forge pipeline|dream split, a `subtype` field, and excludes worktrees; the default response is the legacy shape.
- **Parity harness:** the originating house keeps a golden-master harness (`parity record` / `parity replay`) from the daemon's migration to Bun; it is not shipped here, and nothing in this house depends on it.
- **Mutating endpoints: deferred** until a remote/mobile surface is wanted (that scope carries an HTTPS listener + auth + the mutating routes; CLI/TUI write regula-direct meanwhile). Reference: `packages/daemon/spec/mutating-shapes.md` — any port pins a new regula-shaped contract. Federation is consumed from amore-stack as a sidecar process boundary and lands last.
- **`/api/graph?edges=wiki|semantic|both`** (2026-07-01): the daemon merges the vinculum typed-edge layer (graph/edges.jsonl (originating house), read per request, absent-tolerated) into the graph response. `wiki` (default) skips the store read entirely — provably unchanged behavior; `semantic` = typed edges only; `both` = wiki + typed, with a `refines_wikilink` typed edge REPLACING the plain wiki link for its pair (one edge per pair, never parallels). `GraphLink` gains optional `relation`/`tier`/`edgeKind` (serde skip-if-none). Served tiers only — candidates never serve. Store schema: `graph/README.md`; derivation: instruments/vinculum/ (originating house).
- **Launch — hosts:** the dash's `ensureDaemon` (packages/tui/src/daemon.ts) reuses whatever passes the `/api/daemon/status` shape handshake on the port (default **3850**), else **spawns the Bun daemon** (`packages/daemon/src/index.ts` under the TUI's own bun executable) detached; `$VITRUM_DAEMON_BIN` points it at a standalone binary instead. Cold-index ~2.5s at boot. A stale daemon still serves pre-change behavior after code edits — kill by specific PID, respawn, verify via a live probe (never via a build's exit code alone).
- **Health/logs:** `/api/health` + `/api/daemon/status`; a dash-spawned daemon's stderr is captured at `~/.vitrum/daemon-spawn.err` (stamped per spawn — the first place to look when a spawn dies on boot); stdout is discarded, so run the daemon foreground when you need the `reindex:` log lines.

- **One house per install — not multi-tenant:** a second house runs its own vitrum copy with its own package names, house CLI and daemon port (a sibling house runs on **:3851**), while this one stays single-house on **:3850** with `regula`/`vitrum`. Do **not** extend this package for multi-org dual-run; concurrent use is two installs, not env gymnastics. Transitional: the org-root walk still accepts `AGENT.md` for accidental cwd.


---

## §3 · The CLI  *(under construction — `packages/cli`)*

The agent's primary org surface. Built to the house contract (see [[skill://opentui]] §3): ok-first `--json` envelope, ratified exit codes, `commands --json` manifest (incl. a per-command **flag registry** — the single source for the unknown-flag policy, completion, and help), shell completion. **Contract behaviors (2026-07-01):** unknown flags **refuse with exit 64 on write verbs** / warn on stderr for reads; errors emit a one-line stderr summary (`--quiet` suppresses); org-root resolution **refuses** when neither `$VITRUM_ORG_ROOT` nor the `(CLAUDE.md|AGENT.md)+tasks/` markers resolve (no cwd fallback); daemon reads time out (15s default, `$VITRUM_TIMEOUT_MS`) → exit 124. **Hybrid:** org CRUD via `regula` (direct-file), index reads over the daemon HTTP API — **default `127.0.0.1:3850`**, override with `$VITRUM_PORT` / `$VITRUM_URL`.

Live surface (examen-parity core; grows verb-by-verb — the canonical enumeration is **`regula commands --json`**, not this table, which is a hand-annotated orientation snapshot; reconcile the two when they disagree):

| Area | Verbs | Path |
|---|---|---|
| dash | `dash` — exec the OpenTUI dashboard (operator surface) | spawns `packages/tui` |
| status | **`status [--json]`** — orientation counts (tasks/inbox/reminders/mercury; the most-used examen verb; human text default, the one verb with `hasHumanOutput`) | regula (daemon-independent) |
| tasks | `task list\|get\|create\|complete\|pause` + `task update` (tags/blocked-by, in place) + **`task status <ref> --to <status>`** (atomic status↔folder reconcile) + **`task block <ref> --on <decision\|peer\|corpus\|hardware\|external> --by "<text>"`** (atomic status+folder+taxonomy stamping via `regula.blockTask`). **`task create` carries the anti-stub contract** (aether port 2026-07-22): title+tags+`--description` (one-line goal ≥16 chars) required; body optional → scaffolded with `TASK_BODY_SCAFFOLD_MARKER` for native-tool expansion, or `--body`/`--body-file`/`--body-file -`; optional `--priority high\|medium\|low`; `allowThin` escape for test fixtures | regula (direct-file) |
| inbox | `inbox list\|capture\|resolve` + **`inbox move <ref> <type>`, `inbox archive <ref>`, `inbox get <ref>`** | regula |
| knowledge | `knowledge list\|get\|create\|update` | regula |
| reminders | `reminder list\|create\|complete\|dismiss\|snooze` + **`reminder update <ref> [--at --repeat --until --tags…]`, `reminder get <ref>`** | regula |
| index reads | `graph --json`, **`links <path>`** (resolved outbound + backlinks — the text graph-navigator), **`search <q> --mode index\|lex\|vec\|hybrid [--type] [--n]`** (index→`/api/search` client-scoped; lex/vec/hybrid→`/api/qmd/search` server-honored; `--type` only filters index mode — qmd items carry no type) | daemon HTTP |
| lint | `lint` | regula |
| relink | **`relink <from> <to>`** — rewrite inbound references (org-relative paths, every link form) across the org tree without moving anything; repairs links broken by past moves. Lifecycle moves relink automatically and report `relinked: [...]` | regula |
| inbox promote | `inbox promote <ref> --to task\|knowledge [--title --tags --folder]` — triage promotion (creates via regula, lifecycle'd sources resolve with a `Promoted to [[…]]` wikilink, captures archive; loud half-state guard) | regula |
| athanor | `athanor list\|recipes\|run\|status\|results` — `recipes` reads the REAL registry (the retired MCP's literal had drifted); `run` always passes `--name` (run→status coherent) + `--preview`; `list` reads `forge/sessions/` only (dreams are `/mercury`'s) | subprocess + fs |
| mercury | (not present in this house; the verbs report Mercury offline) `mercury status\|log\|halt\|wake\|sleep\|dream\|engine` — `sleep` = phase toggle, `dream` = unconditional force-dream (`--recipe` checked against the proxy's frozen list but ADVISORY — Mercury's planner picks from its action catalog), `wake` = unconditional; `engine` has no effect (Mercury's state manager pins `queryEngine: "grok"` on every save); all over `/api/mercury/*` (sentinel semantics single-authority in the daemon) | daemon HTTP |

Verbs the CLI deliberately does not carry: the collapse census (`examen-collapse-census.md` under `packages/cli/spec`). Drift seam: the daemon proxy's `--recipe` validation list (`ALLOWED_DREAM_RECIPES` in `packages/daemon/src/proxies/mercury.ts`) is a frozen snapshot; Mercury's live catalog is `ACTION_PARITY_TABLE` in instruments/mercury/src/actions.ts (originating house). Reconcile the proxy against it when the catalog changes.

**The earn-its-keep bar (⊢):** every write verb must make the *correct* action **easier than manual file editing** — that's why it gets used where examen didn't. `regula task complete X` = status flip + folder move + completed-date + inbox-lifecycle nudge, atomically (correctness-by-construction). A verb that's merely "examen with a different transport" fails the bar.

---

## §4 · `regula` — the write authority  (`packages/regula`)

The Bun/TS package that *governs* org-document form + lifecycle (named for the monastic Rule). It is the one place "complete a task" / "resolve an inbox item" is encoded, so it can't be done wrong. Faithful machine-encoding of CLAUDE.md's schemas — not a competing source.

- `src/schema.ts` — the pure spine: document types, status domains, placement rules as total functions (`taskFolder`, `reminderFolder`, `inboxFolder`, status guards). Tested (`bun test`).
- verbs (create/update/complete/pause/resolve/lint…) build on the spine — **atomic status + folder reconciliation** (the improvement over examen, whose `task_update` set status without moving the file).
- **Every lifecycle move relinks** (`src/relink.ts` `moveWithRelink`): the rename lands first, then inbound path references across `*.md` (excluding `projects/`, `node_modules`, `.git`, anything through a symlink/junction; rg scan, fs-walk fallback) are rewritten in place; verbs return `relinked` (+ `relinkError` if the pass failed; the move stands). Bounded match: tasks/foo (originating house) never hits tasks/foo-bar (originating house) or archive/tasks/foo (originating house).
- Full charter: `instruments/vitrum/packages/regula/README.md`.

---

## §5 · The TUI  *(under construction — `packages/tui`)*

A Bun + OpenTUI dashboard. **For the craft of building it, load [[skill://opentui]]** (the OpenTUI rendering model, the primitives to reimplement, the smoke-test harness, the gotchas). Vitrum-specific members (Dashboard / Tasks / Inbox / Reminders / Knowledge / Files / Graph / Forge / Mercury — the surfaces inherited from the archived GUI, reworked) share `regula` with the CLI for mutations.

**Launch: bare `vitrum`** (the canonical operator entry — the glass opens on invocation; `vitrum dash` remains a compat alias; works from any directory since the launcher resolves the TUI entry off the CLI source location, not the cwd). The dev-loop equivalent is `bun src/index.tsx` from `packages/tui`. **Bin split: `regula` = the org verbs (the rule's hand, agent surface), `vitrum` = the glass (dash launcher, operator surface)** — two bins, one `packages/cli` codebase.

**The graph is the headline first demo:** force-directed (`d3-force`) + clustering + choosable layouts, rendered via a braille sub-cell canvas + truecolor over `/api/graph`. The open risk is clean rendering at corpus scale — the live node/link total is what `/api/graph?shape=v2` returns (also the dash graph member's status line); it is thousands of nodes and grows with the substrate, so never hardcode it. Scope to neighborhoods + a text graph-navigator (`/api/files` `resolvedBacklinks`/`resolvedOutbound`) as the always-legible fallback. Verdict + evidence:.

### §5.1 · Design language — the contract every member is held to

Every member shares one visual vocabulary so the views cohere instead of drifting as members accrete. Source of truth: `packages/tui/src/theme.ts` + the `components/` primitives, mirroring the GUI's Horizon theme translated to terminal truecolor. A new member is held to this section.

**Theme system (swappable).** `theme.ts` holds a registry (`THEMES`) of named themes — the legacy GUI's six (Horizon *default*, Dracula, Nord, Tokyo Night, Catppuccin Mocha, Gruvbox) mirrored **exactly** from its `theme.tsx` (now archive/instruments/vitrum-legacy/client/src/lib/theme.tsx (originating house)), plus curated additions incl. light themes (the live set is the `THEMES` keys — count them there, never here). Each theme is 13 semantic colors (hex). `ThemeProvider` (`src/ThemeProvider.tsx`) holds the active theme; **`usePalette()` returns the resolved `Palette` (RGBA per slot) — a view reads colors from it and never hard-codes RGBA.** The picker (`src/ThemePicker.tsx`, opened with `t`) live-previews on arrow / commits on Enter / reverts on Esc, persisting to `~/.vitrum/config.json` (`VITRUM_THEME` env overrides — used by smokes/screenshots). Adding a theme = one `THEMES` entry.

**Palette semantics** (the 13 slots): `background`/`foreground` (canvas/body); `primary` (accent + section headers + active borders); `secondary` (alt accent); `success`/`warning`/`error`/`info` (status); `border` (subtle 1px); `borderActive` (focus); `muted` (labels/secondary text); `selection` (elevated/badge bg). Map doc types + Mercury phases to slots via `typeColor(palette, type)` / `mercuryColor(palette, phase)` — never a fixed hex.

**The flat aesthetic** (from the GUI): flat, border-based, dark-or-light. 1px `borderStyle="single"` (hard corners — the GUI has 0 radius); no shadows/blur/gradients. **Hierarchy is carried by color, not size** (terminal cells are fixed): the saturated element is the signal (a stat's number, a section header in `primary`), everything else `muted`. Monospace is a given.

**NO EMOJI** (operator-firm, 2026-06-30): the colorful emoji-font rendering is jarring against the flat monospace surface. The vocabulary is **monochrome Unicode glyphs** — `● ◆ ◇ ◧ ◔ ⬡ ▣ ▶ ▸ ▾ ☽ ⌘ ├─ └─ ↳ › · … ✓` (these render single-colour and are fine) — **or nothing** (color does the work: red `●`/text for overdue, amber for soon). Emoji-presentation pictographs (`⏰`, `⚠️`, `✅`, `❌`, clocks/warnings/checkmarks-with-VS16) are OUT. When in doubt, prefer a geometric glyph or plain text + color over any character that renders in colour.

**Component vocabulary** (`packages/tui/src/components/`): `Panel` (bordered, `primary` header, optional muted `headerRight`, `active`→`borderActive`) is the repeating container. `Stat` (bordered cell: color-coded value over muted label; `onSelect` → clickable nav card). `ListView` (windowed, scrollable, mouse+keyboard) is the flat-list backbone (simple windowed lists). `GroupedList` (collapsible ▼/▶ group headers + count, collapse persisted via `config.ts`, one cursor over headers+rows, ←/→ collapse) is the grouped backbone (Tasks by status, Inbox by type, Reminders by status); a `defaultCollapsed` prop overrides which groups start closed, and an optional per-row `mainColor` tones the left text (Reminders renders overdue rows red). **`DocView` is the ONE unified FILE surface (view + edit + link-nav)** — it **routes by extension**: `.md` → **`MarkdownView`** (our OWN renderer — `md-render.ts` parser + fixed-slot windowed scrollable view; replaced OpenTUI's native `<markdown>`, which segfaults on content change / long docs — see `/opentui`); source files → `<code filetype syntaxStyle>` with tree-sitter highlighting (TS/JS/Zig; plain otherwise), read/written **raw** (no frontmatter). `e` edits (`<textarea>`, Ctrl+S → `regula.writeDoc` for md / raw `writeFileSync` for code) — the **editor is syntax-highlighted too** (manual `highlightOnce` → `addHighlightByCharRange`, debounced, since `<textarea>` has no built-in tree-sitter); `b` opens resolved links (outbound + backlinks from `/api/files`) and following one pushes an internal **nav stack** (Esc pops, then closes). Handles absolute/cross-tree paths. **Every member that shows a file embeds `DocView` — never reimplement markdown/code render or edit.** Compose members from these; don't re-draw borders, re-implement list nav, or re-render content ad hoc. Three ported refinements (aether 2026-07-22): the DocView **panel header shows the full basename+extension** (`doc-view-header.ts` `docViewHeaderLabel`/`pathBaseName` — copy-paste friendly; `extractTitle` retained for PDF-export title only); **`md-render.ts` renders LaTeX math** (inline `\(…\)`/`$…$` before emphasis, display `\[…\]`/`$$…$$`, table-cell flattening) via `math-render.ts` — katex used as *parser only*, output is Unicode approximation, `math` tone → `palette.secondary`; **MercuryMember** reads proxy-computed `health.healthy` for freshness (the hardcoded 180s check false-flagged "Offline" during 300s dreaming heartbeats) and renders log rows through `formatDaemonLogCell` (ASCII-fold + fixed-width pad — multi-byte glyphs mis-advance the Zig cell grid and smear residual characters).

**Members are master-detail with regula-backed actions.** A list member is two *modes*, not two panes (responsive at any width): the grouped list, and `DocView` for the selected doc (Enter opens, Esc returns; `onSaved` reloads). **Both modes are keep-mounted, toggled via `visible`** (2026-07-01): `detailPath` persists (what the mounted DocView renders), `detailOpen` gates visibility + each side's `inputActive` — opening/closing a doc is never a mount/unmount (the OpenTUI-0.4.2 teardown UAF; the last unconverted sites were these five member-local DocViews). Item actions are single keys on the current selection routed through **regula write verbs** — Tasks: `setTaskStatus`/`completeTask`/`pauseTask` (`c`/`a`/`b`/`r`/`p`, atomic status↔folder); Inbox: `resolveInbox` (`r`, lifecycle flip + note), `moveInbox` (`m`, triage), `archiveInbox` (`x`), `deleteDoc` (`d`) — the climb over the GUI's raw `PATCH`+`POST move`; Reminders: `completeReminder`/`dismissReminder`/`setReminderStatus`/`snoozeReminder`/`createReminder` (`c` complete · `d` dismiss · `o` ongoing · `r` reactivate · `s` snooze · `n` new, atomic status↔folder); a flash line confirms (auto-clears ~2.5s via the shared `components/use-flash.ts` hook — `useCallback`-stable setter, latest-wins timer; never a bare `useState` that persists forever). Daemon-independent, so actions work with the daemon down. Destructive/structured actions go through **overlay modals** (`components/Modal.tsx`: `ResolveModal` status-chips + `<input>` note, `PickModal` triage target / reminder-snooze presets, `ConfirmModal` delete; `CreateReminderModal` title + when picker — the presets plus a "custom date/time…" option that reveals an editable field, ↑↓ moving focus into it). Reminder timing helpers (`reminder-when.ts`: `toLocalIso`/`WHEN_PRESETS`/`formatCountdown` + `parseLocalDateTime` — accepts `YYYY-MM-DD HH:mm`, am/pm, and bare-date→9am, rejecting rolled-over dates) back the snooze picker, the create modal, and the live row countdowns.

**Keyboard capture — exactly one handler is live.** Many components register `useKeyboard` (Shell nav, each member, GroupedList, DocView, modals) and OpenTUI fires *all* of them per key. The discipline: a component that needs exclusive input (the DocView `<textarea>` while editing, any modal) reports up via `onCapture`/`onEditingChange`; the **Shell gates its global nav on `picker || capture`**, and the member passes `inputActive={false}` to the mounted-but-inactive `GroupedList`. Without this, typing into the editor would also trigger member-switch digits / the theme key. Any new editor/modal MUST participate in capture.

**Grouping defaults to collapsed.** `GroupedList`/`TreeView` start with every group/folder closed (the structure-first overview); the user expands what they want and GROUP collapse state persists (`config.ts` `collapsed`; *never-set* → default-collapsed, distinct from user-set-empty). A member can override the first-run default with `GroupedList.defaultCollapsed` (Reminders collapses only completed/dismissed, keeping active groups open) — the user's later toggles still win and persist. **TREE expansion is deliberately per-session** (resolved 2026-07-03, A4 sweep): the dead `config.expanded` write path was DELETED (never restored; `getExpanded` had zero readers, and FileTree's own comment records that restoring a large expansion set crashed the native renderer) — `TreeView`/`FileTree` start fresh each launch by design. GROUP collapse persistence (`config.ts collapsed`) is the live, kept mechanism.

**KB browser** (`KnowledgeMember`) = **`TreeView`** — a proper nested folder tree (`tree.ts` `buildTree`/`flattenTree`, mirrors the Tauri `buildFolderTree`): ▾/▸ folder carets + recursive counts + depth indentation, files as leaves opened into `DocView`. One cursor walks the visible rows; mouse + keyboard co-equal.

**Search is a global palette (`/` from any member), not per-page bars.** `SearchOverlay` (`src/SearchOverlay.tsx`) wraps both backends: `index` → the daemon's fuzzy index (`GET /api/search?q=&type=`, scoped to the active member's type); `lex`/`vec`/`hybrid` → the **qmd** semantic daemon (`GET /api/qmd/search?q=&mode=&n=&rerank=`). Tab cycles modes, Ctrl+R toggles qmd reranking, Enter searches then opens the selection. **Results group two levels — category → subcategory** (Tasks → active/completed/paused…, Inbox → captures/decisions…, Knowledge → folder), rank-preserved (top result's category+subcategory lead). **qmd can span several trees' collections in one index → results can be absolute / cross-tree paths**; `DocView` opens absolute paths as-is (org-relative paths join the org root). A pick hands the path to the **Shell**, which hosts a global `DocView` over the member. Search needs the daemon up.

**Graph typed-edge overlay** (2026-07-01): the graph member renders the vinculum semantic layer as a RENDER-ONLY overlay — a **second fetch** of `/api/graph?edges=semantic` supplies overlay links while layout + `graphSignature` stay wiki-only (toggling can never reflow; old-daemon responses defensively filtered by `edgeKind`). Config modal render-side knob `typedEdges: off|on` (default OFF — default-on reserved for future focus/neighborhood contexts); when on, the wiki web dims and typed edges draw by FAMILY color (asserted bright / inferred ~60%), a clickable family legend (blit geometry-hit-test pattern) toggles families, `typed N` joins the status line, hiddenTypes respected at render time. Synthetic typed edges demo offline; `render/overlay.ts` is the pure core.

**Graph legend drill-down** (2026-07-07): BOTH legends are hierarchical. Type legend (top-right): a parent row's caret zone (2 cells, `▾`/`▸`) expands the type into subcategories — task/reminder → status, inbox → subfolder, other docs/files → second path segment (root-level files → `(root)`, shown only when the type also has real subfolders; `render/subkey.ts` is the per-node derivation, the cross-node flat-type gate lives in the legend builder) — each sub-row toggleable individually; row body still toggles the whole type. Family legend (top-left) mirrors: families expand into their relations (present-in-data, count-0 relations stay listed so an all-hidden relation remains toggleable). Parent partially hidden → `◐` in the glyph cell (caret stays independent); fully hidden → `○`. All state GraphView-local + session-only (`hiddenSubs` keyed `` `${type} ${sub}` ``, `hiddenRelations` bare relation names); render-time only (no reflow), selection guard covers sub-hides, status line reads `N types +M subs hidden` / `N families +M relations hidden`. Pure cores: `buildTypeLegendRows`/`buildFamilyLegendRows`/`legendHitAt` in `graph-view/blit.ts` — draw and hit-test evaluate the SAME geometry, `legendHitAt` returns a discriminated union (`expand`/`toggle-parent`/`toggle-sub`). The 14-row cap counts parents only; sub-rows are uncapped and clamp identically in draw + hit-test. **TUI repointed to `?shape=v2` same day** (wiki fetch only — the semantic fetch reads links, shape-independent): forge splits into `pipeline` (`⎔`) | `dream` (`☽`) types, `file` nodes (`▤`) appear for on-disk non-md wikilink targets, worktrees drop out; new glyph entries APPENDED to `NODE_GLYPH` so existing `KNOWN_TYPES` indices/typeColor stay stable, and `forge`'s entry is kept for old-daemon legacy responses (every v2 field is optional downstream — an old daemon degrades cleanly). The server `subtype` field is deliberately unused: `render/subkey.ts` derives the same values client-side AND covers knowledge folders, which `subtype` doesn't. **Search-to-focus** (same day): `s` in the graph opens a node-search modal (`graph-view/node-search.ts` pure matcher — label-prefix > label-substring > path-substring, multi-word AND, linkCount tiebreak; `NodeSearchModal.tsx` keep-mounted overlay, uncontrolled input per the SearchOverlay pattern) — Enter jumps straight into n-hop focus mode on the picked node, un-hiding its legend type/sub first so the seed can't land invisible; the graph member now reports `onCapture` to the shell so global hotkeys stay quiet while typing. (`/` remains the shell's global DOC search; `s` searches the graph's node set incl. placeholders/files.)

**Graph transient-orphan filter** (2026-07-02): zero-link nodes under transient-by-design paths (`archive/`, `forge/` whole-tree, `inbox/captures/`, `tasks/completed/`, `reminders/completed/`) are hidden by default — render-side only, same no-reflow doctrine as the overlay (layout/`graphSignature` untouched; hidden nodes excluded from draw/hit-test/selection, selection cleared if it becomes hidden). Config knob `orphans: hide-transient|all`; status line shows `orphans -N`. Pure core `render/orphans.ts` (`TRANSIENT_ORPHAN_PREFIXES` is the decided surface); a LINKED doc under any transient path is never hidden. Effect: collapses the bulk transient-orphan set (the large majority, by design) down to the small fix-worthy remainder — the `orphans -N` status-line delta is the live count.

**One shared open-surface: the Shell-hosted global `DocView`.** Search picks, **graph-node opens** (GraphView `onOpen` — Enter or click-an-already-selected node; the node id *is* the doc path), and the **Files browser** all funnel into it. **`FilesMember`** = **`FileTree`** (`components/FileTree.tsx`) — a *lazy* filesystem tree over the org root (reads each dir only on expand; the house tree is far too big to walk eagerly; build/vcs dirs + binaries filtered) → DocView. This is how code becomes reachable in the TUI. Members: Dashboard · Tasks · Inbox · Reminders · Knowledge · **Files** · Graph.

**Code highlighting grammars.** OpenTUI bundles only TS/JS/Zig/markdown tree-sitter grammars. `src/code-grammars.ts` registers more via `addDefaultParsers` (called once at startup in `index.tsx`): wasm from the **`tree-sitter-wasms`** dep + compact hand-written highlight queries — **rust/python/bash/go/c/lua/ruby/json/toml/yaml** (extensions mapped in `md.ts` `filetypeOf`). **PowerShell has no precompiled wasm there → `.ps1` renders plain** until a grammar is sourced. Adding a language = one `LANGS` entry (grammar name + query) if `tree-sitter-wasms` ships it.

**Mouse + keyboard are co-equal — both first-class on every view.** OpenTUI dispatches `onMouseDown`/`onMouseOver`/`onMouseOut`/`onMouseScroll` to the box under the cursor (built-in hit-testing), so interactivity is per-element: nav tabs and stat cards are **clickable with hover highlight** (`onMouseOver`/`Out` toggle the active border / selection bg), list rows **hover-highlight + click-activate + wheel-scroll**, and each also has a keyboard path (Ctrl+N/P + 1-9 for tabs, arrows/page/home/end/Enter for lists). `ListView` bakes this in (a keyboard cursor the viewport follows; hover that highlights *without* scrolling; wheel-scroll; click-activate). When a shell overlay (the theme picker) owns input, members take `inputActive={false}` to yield the keyboard while staying mounted.

**Responsiveness is a primitive — every view respects terminal size.** Read `useTerminalDimensions()`; flex to fill available room and degrade gracefully when small. Never assume 80×24.
- **Width — reflow, don't overflow.** The Dashboard stats reflow 6 / 3 / 2 columns by width (`chunk` + render rows); the graph derives cols/rows from dims.
- **Height — use the room.** The main content panel `flexGrow={1}` to fill; size lists to the height budget (`dims.height − chrome`) so a taller terminal shows *more*, not whitespace.
- **Don't clip the essential.** Blocks that must stay intact get `flexShrink={0}` — else vertical overflow compresses them and clips/garbles content (observed on the stat cards at 24 rows).
- **OpenTUI layout caveat.** `<box>` accepts `flexDirection`/`flexGrow`/`flexShrink`/`minWidth`/`margin`/`padding`, but **not** `justifyContent="space-between"` or `flexWrap="wrap"` as string values — they throw (recovered-render error). For right-alignment use a `<box flexGrow={1} />` spacer; for wrapping, chunk by width in code.
- **No file I/O in render.** regula reads run in a `useEffect`, not `useMemo`/render — a long synchronous render races the dimensions external store and triggers a recovered-render error.

Members fill the canvas: root `<box flexGrow={1} backgroundColor={palette.background}>`, and the shell sets the same bg so light themes fill the screen.

### §5.2 · The Forge member — a reconstruction, not a list

Forge is the one member whose surface isn't a flat type-listing. There is **no "list pipelines" shape on disk** — a pipeline is rebuilt client-side from many files sharing a `pipeline` key. Treat these as load-bearing:

- **Reconstruction.** `packages/tui/src/forge/forge-data.ts::buildForgeData` groups a flat `ForgeListItem[]` (from regula `listForge`) into `pipeline → layer → agent-pair` trees: pipeline name from `pipeline:` frontmatter or inferred from the path; layers key off `layer:`; **handle + output pair by `concern`** parsed from `layerN-concern.md`; the **manifest** (`forge/sessions/` or forge/dreams/sessions/ (originating house)) supplies status/reviewStatus/goal/recipe/created + the **shape** (`depth`/`width`/`total-agents`).
- **Two-tier lazy load is mandatory.** `listForge` reads only the lightweight roots (sessions/dreams/proposals/recipes — hundreds of manifests); the far heavier `forge/handles/` + `forge/output/` (thousands, growing per campaign) load **per-pipeline on expand** via `listForgePipelineDetails`. Collapsed pipelines still show real shape — from the manifest fields, no load needed (a climb over the Tauri view, which showed 0/0).
- **The order-sensitive exclusion trap.** Light dreams = forge/dreams/ (originating house) **except** forge/dreams/sessions/ (originating house) — the heavy dream MANIFESTS must fall through to pipeline grouping so they become the **dreamPipelines review queue**. Mis-bucketing them empties the review surface (the 2026-06-17 reorg trap; there is a test pinning it).
- **Sections, not a list.** Tabs Pipelines / Dreams / Recipes / Proposals with pending-alert badges; Dreams sub-groups into pending/reviewed pipelines + pending/acted/other light dreams; Proposals into pending/applied/rejected/stale. `forge-rows.ts::flattenForge` produces the windowed row tree; pending groups open by default, terminal groups collapsed.
- **Lifecycle actions are atomic regula verbs** (`markDreamActed`, `markPipelineReviewed`, `resolveProposal`) — `resolveProposal` patches status AND moves into `forge/proposals/<target>/` in ONE verb. Never client-side patch-then-move (the Tauri view did; it's the half-complete anti-pattern the inbox-resolve handler exists to avoid).
- **gray-matter date gotcha.** Unquoted YAML dates (`created: 2026-06-04`) parse to a `Date`, not a string — `.localeCompare` then throws. Normalize at the regula boundary (`asDate` → `YYYY-MM-DD`); `String()`-wrap any date sort defensively.
- **Sort by `created → started → completed`, not `created` alone.** Operator/custom (forge-master) manifests carry `started`/`completed` but **no `created`**; dream manifests carry `created`. Sorting on `created` alone buries every recent custom run beneath old dream pipelines. `pipelineDate()` falls through the three; `listForge` projects `started`/`completed` (full ISO, via `asTime`) for the sub-day tiebreak.
- **`forge/handles/` + `forge/output/` are GITIGNORED** (only `forge/sessions/*.manifest.md` is tracked). So handle/output artifacts are **local-only — they never sync across devices and aren't in git history**. A pipeline run on another device (or whose local artifacts were cleaned) shows here as **manifest-only**: the manifest synced via git, the artifacts didn't. This is expected, not data loss — hence the collapsed "Manifest-only — no artifacts" group (keep the manifest for provenance; don't delete). `forgePipelineDirs()` (cheap, two readdirs) tells the browser which pipelines actually have content on *this* machine without loading the full handles/output tree.

### §5.3 · Debugging native segfaults (the OpenTUI Zig renderer)

A native crash in OpenTUI's Zig core bypasses Bun's JS handlers (no `uncaughtException`), so a JS try/catch can never see it. Three debug surfaces, in narrowing order: **`~/.vitrum/tui-debug.log`** (always-on breadcrumbs — the LAST line is what the TUI was doing when it died; a `docview read X` with no following `docview shown X` = the native render of X crashed), **`~/.vitrum/tui-crash.log`** (the `dash` launcher's captured TUI stderr + exit code — `3221225477` = a Windows access violation), and a **procdump first-chance minidump** (WER LocalDumps does NOT work for `bun.exe`; procdump intercepts the AV before Bun's in-process handler). **Full runbook — the procdump invocation, WinDbg analysis, the in-tree patch mechanism, and the build-tree/PDB locations — is in `references/native-crash-forensics.md` (beside this skill).**

Mitigation patterns already applied:
- **The OpenTUI 0.4.2 native use-after-free is patched IN-TREE** (`instruments/vitrum/patches/@opentui__core@0.4.2.patch`, pnpm `patchedDependencies`, + a self-built `opentui.dll`); the residual mechanism relocated to a Bun trampoline-page executability fault, guarded by a `VirtualQuery`-before-call check that logs `[opentui-guard]` and replays the cached measure size. Two maintenance gotchas: **on a Windows seat running the self-built dll, any `pnpm install` in `instruments/vitrum` may restore the prebuilt dll** → re-run the dll's deploy script + re-verify the load beacon; and **on any `@opentui` version bump the patch MUST be revisited** (pnpm refuses to apply a patch across versions). Full mechanism + evidence: `references/native-crash-forensics.md` and the resolved investigations it cites.
- **Debounce anything that re-reads+re-renders a document on rapid input** (Forge's detail pane uses `loadedPath`, 130ms) — flicking selections must not pump per-keypress markdown/tree-sitter renders through the native buffer.
- **In a poll-heavy member, `useMemo` the slow-changing sections so a fast poll doesn't re-reconcile every bordered box.** The Mercury member crashed (native segfault, ~57s in) because a 2s log-tail poll re-rendered its 7 bordered boxes each tick; memoizing the status cards + Δ/Git on `[health, status, …]` means only the log panel redraws per poll. Pair with **skip-`setState`-when-unchanged** on the tail (same length + last line) so an idle source stops churning entirely, and a `tickRender('<Member>')` breadcrumb so a recurrence shows its render rate.
- **Keep child structure UNIFORM — never swap `<text>`↔`<box>` on a data condition.** The Mercury Git box swapped element types when `health.git` arrived; the variable-child mount/unmount is the use-after-free class. Render the same shape always (a 2-line column), content-only.

### §5.4 · The Mercury member — a daemon operations console (observe + operate, NOT chat)

*Not present in this house: there is no Mercury daemon here, so the member shows `Offline`. The section stays because the member is in the code and its patterns (status grid over a demoted log, file-tail planes, a launcher for lifecycle) apply to any daemon a house adds.*

`MercuryMember.tsx` is the reskin's last member, and it breaks two of the usual member conventions on purpose:

- **It is NOT conversation/chat.** Operator↔Mercury conversation was deprecated (unused in months; bare-model chat lives in `oraculum tui`). The member surfaces NONE of the proxy's `conversation`/`command`/`response`/`feedback`/`sessions` endpoints. It is a monitor + control surface that **mirrors the Tauri MercuryView's status layout** (not a giant log — the operator was explicit): a **status-card grid** (`Stat` cards: Phase+bpm · Dreams+last-cycle · Last Event · Uptime+engine, `Offline`/muted when down) + **Δ-since-last-cycle** and **Git** boxes (`health.delta`/`health.git`), with the **log demoted to one panel below** (`l` cycles daemon stdout → stderr → structured activity log; **scrollable** — 1000-line buffer, `↑↓`/PageUp-Down/Home/End/wheel, anchors while scrolled up, `End` follows the tail). Plus **governance** (`s` sleep-wake · `e` engine · `h` halt — the proxy POSTs, halt confirm-gated) · **process lifecycle** (`r` start · `k` kill) · a `⚑ N review → Forge` pointer (`buildForgeData(listForge)` pending dreams+proposals → `onNavigate('Forge')`; Forge keeps the mutation surface, Mercury only points).
- **Three data planes, not just regula+daemon.** (1) **HTTP** against the Mercury proxy for `/health`·`/status`·`/log`·`/notifications` + the governance POSTs — the *deliberate* exception to the regula-first rule, because Mercury's state files are a live process's runtime exhaust (reading them daemon-down is a stale snapshot, and the Rust handlers already encode the staleness/parse logic). (2) **Direct file reads** to tail the captured daemon stdout/stderr (`mercury.daemon.{out,err}`) — works with the Vitrum daemon down, fast-polled (~1.5s) for a live feel; fixed-slot windowed render (resize-safe). (3) **`child_process`** for lifecycle.

**Process lifecycle is the genuinely new capability** (the proxy can't start/kill the process, only signal a running one). The pattern: a **launcher** that spawns the daemon hidden+detached, **redirects stdout/stderr to capture files** (this is what makes logs viewable — a boot-time scheduler path doesn't capture them), writes a pidfile, and guards against double-start (Mercury isn't an HTTP server, so the guard reads `mercury.health.json` freshness, not a health port). The member shells out to the launcher for start and tree-kills the pidfile's process for stop. The original launcher was a Windows PowerShell script; the shape is OS-neutral (a Bun or shell launcher does the same on macOS or Linux). **No PTY** — the Tauri GUI did this via the heavyweight `grid_term` PTY subsystem, but line-based daemon logs need only a launcher + a file tail. Reusable for any house daemon. `*.daemon.{out,err,pid}` are gitignored.

---

## §6 · Gotchas

- **Local API is loopback + unauthenticated; there is no remote listener** — a remote/mobile surface (HTTPS + auth) is a deliberate build-fresh scope on the Bun daemon; never assume one exists.
- **One admission filter for every index-entry path** (contract-encoded): the watcher routes every event through the same `shouldExclude` as the walk. The forked-filter class is banned — the legacy daemon's watcher/walk filter fork caused mid-run index contamination (inbox/investigations/resolved/legacy-vitrum-daemon-watcher-bypasses-walk-filter.md (originating house)).
- **`regula` writes are daemon-independent** — CRUD works with the daemon down; only index reads (graph/search) need it. Don't make CRUD verbs depend on the daemon.
- **`status: complete` → folder `completed/`** (the historical asymmetry regula encodes); reminders' `completed`/`dismissed` → `reminders/completed/`; terminal inbox states → `inbox/<type>/resolved/`.

---

## §7 · Compounding discipline — each use leaves the surface sharper

*Vitrum is a re-used instrument under active construction; the iron-rod doctrine (║) applies to the tool itself. Continuity lives in this skill, `regula`, the daemon, and the knowledge articles — not in any one session's memory (↻). Every non-trivial session that touches Vitrum is expected to leave at least one of them better.*

1. **Link the salient findings (∮)** → `knowledge/<area>/<topic>.md`, wikilinked into *Related* below.
2. **Develop this skill + `/opentui` (⬚)** — a new verb, member, daemon behavior, or gotcha → the right § here (Vitrum-specific) or the `/opentui` skill (reusable craft), with a code-read citation.
3. **Forge through tool tensions (║)** — when the CLI/daemon/regula resists, fix-now or file a `tasks/backlog/` item; don't route around twice.
4. **Verify the inherited frame (↻)** — verify an API/route claim against `packages/daemon/src/` when load-bearing; a contradiction is a finding, not a footnote.

---

## Related

- [[skill://opentui]] — the craft of building the CLI/TUI (load alongside for any TUI work).
- — the daemon-client reference pattern (Vitrum is the same shape).
- [[skill://regula]] — the org-operating discipline over this CLI (successor to the retired examen MCP).
- — the active build + ordered plan (the single surface for all vitrum/vinculum work).
- — the TUI architecture decision + graph-renderer verdict.
- `instruments/vitrum/packages/regula/README.md` — the write-authority charter.
- `references/native-crash-forensics.md` — the OpenTUI/Bun native-crash debugging runbook (offloaded from §5.3).
- [[graph/README]] — the typed semantic edge layer the daemon merges into `/api/graph`.
