# Examen → Vitrum CLI Collapse Census

> Disposition census for the examen MCP retirement. Read-only survey; anchors every claim to
> `file:line`. Produced for the integrator designing the CLI's **second tranche**.
>
> **Scope note.** All examen paths are `instruments/examen/src/index.ts` (a single 2920-line file).
> CLI = `instruments/vitrum/packages/cli/src/commands.ts`. regula = `instruments/vitrum/packages/regula/src/*`.
> Bun daemon = `instruments/vitrum/packages/daemon/src/*`.

---

## 0. Headline numbers

- **39 tools registered** in the examen `tools: Tool[]` array (`examen/src/index.ts:2212-2662`).
  The file header comment says "36 tools" (`examen/src/index.ts:8`) and the skill says "36 MCP tools"
  (`.claude/skills/examen/SKILL.md:9`) — **both stale**: they predate the 3 `profile_*` tools
  (`examen/src/index.ts:2620-2661`), which were added after. This is a live drift exhibit.
- **5 MCP resources** (`examen/src/index.ts:2678-2711`): claude-md, voice, project-map, current-state, design-system.
- **Two distinct daemons in play.** examen's `profile_*` tools call the **legacy Rust daemon on 3847**
  (`examen/src/index.ts:44-45` `VITRUM_PORT` default 3847). The CLI's daemon reads target the **Bun
  daemon on 3850** (`cli/src/daemon.ts:13-20` — "the Bun daemon, the dash's primary since 2026-07-02;
  `VITRUM_PORT=3847` reaches the frozen legacy daemon"). This split matters for `profile_*` (see §5).

---

## 1. Full tool inventory (39)

Registry: the `tools` array `examen/src/index.ts:2212-2662`; dispatch `switch` `examen/src/index.ts:2756-2903`.
Substrate legend: **fs** = direct `node:fs` + `gray-matter` (examen's own handlers, predating regula);
**subproc** = spawns a child process; **amore-API** = HTTPS fetch to www.amore.build; **mercury-files** =
reads/writes `instruments/mercury/*` sentinels/state; **rust-daemon** = fetch to 127.0.0.1:3847.

| # | Tool | Behavior | Substrate (impl:line) | Side effects |
|---|------|----------|----------------------|--------------|
| 1 | `status` | Rich org overview: task counts, active-task array, recent knowledge, pending inbox, reminders-by-status, instruments w/ versions, Mercury health, last-5 pipelines | fs `handleStatus` :182-338 (reads mercury.health.json :273) | read-only |
| 2 | `read` | Read any doc by org-relative path → `{path,title,frontmatter,content}` | fs `handleRead` :344-359 | read-only |
| 3 | `task_list` | List tasks, filter by status/tag | fs `handleTaskList` :365-403 | read-only |
| 4 | `task_create` | New task w/ frontmatter at `tasks/` root | fs `handleTaskCreate` :405-438 | writes file |
| 5 | `task_update` | Update status, tags (replace/add/remove), blocked-by (replace/add/remove) **in place** | fs `handleTaskUpdate` :440-500 | writes frontmatter (no move even on status change) |
| 6 | `task_complete` | status=complete + move to `tasks/completed/` | fs `handleTaskComplete` :502-530 | writes + `renameSync` |
| 7 | `task_pause` | status=paused + append reason + move to `tasks/paused/` | fs `handleTaskPause` :532-564 | writes + `renameSync` |
| 8 | `knowledge_create` | New KB article, optional subfolder | fs `handleKnowledgeCreate` :570-606 | writes file (mkdir) |
| 9 | `knowledge_search` | **Naive substring** scoring over title/tags/content | fs `handleKnowledgeSearch` :608-654 | read-only |
| 10 | `knowledge_update` | Replace/append content, replace/add tags, restamp `updated` | fs `handleKnowledgeUpdate` :656-697 | writes frontmatter+body |
| 11 | `inbox_capture` | Quick capture to `inbox/captures/` (timestamp filename) | fs `handleInboxCapture` :703-732 | writes file |
| 12 | `inbox_list` | Flat list of all `type:inbox\|ticket` under `inbox/` | fs `handleInboxList` :734-755 | read-only |
| 13 | `inbox_process` | **Promote** inbox item → task \| knowledge \| archive (retypes frontmatter, deletes source) | fs `handleInboxProcess` :757-852 | writes target + `unlinkSync` source |
| 14 | `reminder_list` | List reminders, filter by status | fs `handleReminderList` :861-896 | read-only |
| 15 | `reminder_create` | New reminder (ongoing if `repeat`, else pending) | fs `handleReminderCreate` :898-939 | writes file |
| 16 | `reminder_update` | Update remind-at, repeat, tags in place | fs `handleReminderUpdate` :941-996 | writes frontmatter |
| 17 | `reminder_complete` | status=completed + move to `reminders/completed/` | fs `handleReminderComplete` :998-1026 | writes + `renameSync` |
| 18 | `reminder_dismiss` | status=dismissed + move to `reminders/completed/` | fs `handleReminderDismiss` :1028-1056 | writes + `renameSync` |
| 19 | `reminder_snooze` | status=snoozed + set snoozed-until (stays in place) | fs `handleReminderSnooze` :1058-1081 | writes frontmatter |
| 20 | `archive` | Move any file → `archive/{emails\|tickets\|research\|reports}[/subfolder]` (frontmatter untouched) | fs `handleArchive` :1090-1126 | `renameSync` |
| 21 | `archive_search` | Naive substring scoring over `archive/` corpus | fs `handleArchiveSearch` :1128-1183 | read-only |
| 22 | `sync` | Push local → amore.build via `python scripts/org-sync.py [--full]` | **subproc** `handleSync` :1189-1206 (`execSync`) | shells python; network |
| 23 | `pull_changes` | Pull web-edited docs back to local; conflict detection via md5 | **amore-API** `handlePullChanges` :1224-1358 (fetch `www.amore.build/api/org/changes|document|mark-synced`) | writes local files + POST mark-synced |
| 24 | `resolve_conflict` | keep-local (POST mark-synced) or keep-web (overwrite local) | **amore-API** `handleResolveConflict` :1360-1444 | writes local file + POST |
| 25 | `lint` | Frontmatter validation (type/created/status/tags per type) | fs `handleLint` :1511-1545 + `lintFrontmatter` :1457-1509 | read-only |
| 26 | `tag_stats` | Tag histogram, orphan tags, untagged docs (scans tasks/knowledge/inbox/reminders + project READMEs) | fs `handleTagStats` :1547-1616 | read-only |
| 27 | `athanor_run` | Start a pipeline: spawn detached `bun run instruments/athanor/src/index.ts` | **subproc** `handleAthanorRun` :1644-1720 (`spawn` :1695) | detached child; writes concerns tmp + log; in-memory `runningPipelines` map :1623 |
| 28 | `athanor_status` | Read pipeline manifest + running-map + error log | fs `handleAthanorStatus` :1722-1796 | read-only |
| 29 | `athanor_results` | Read layer handles/outputs from `forge/handles|output/<name>/` | fs `handleAthanorResults` :1798-1867 | read-only |
| 30 | `athanor_list` | List `forge/sessions/*.manifest.md` w/ status | fs `handleAthanorList` :1869-1907 | read-only |
| 31 | `athanor_recipes` | **Hardcoded** 12-recipe list (in-code literal) | in-code `handleAthanorRecipes` :1909-1926 | read-only |
| 32 | `mercury_status` | Read mercury.health.json + mercury.state.json, compute isAlive | **mercury-files** `handleMercuryStatus` :1932-1982 | read-only |
| 33 | `mercury_log` | Tail mercury.log w/ optional string filter | **mercury-files** `handleMercuryLog` :1984-2006 | read-only |
| 34 | `mercury_halt` | Write `mercury.halt` sentinel | **mercury-files** `handleMercuryHalt` :2008-2025 | writes sentinel |
| 35 | `mercury_wake` | **Unconditionally** write `mercury.wake` sentinel | **mercury-files** `handleMercuryWake` :2027-2037 | writes sentinel |
| 36 | `mercury_dream` | **Unconditionally** write `mercury.sleep` sentinel | **mercury-files** `handleMercuryDream` :2039-2049 | writes sentinel |
| 37 | `profile_get` | GET the node profile from Vitrum | **rust-daemon** `handleProfileGet` :2055-2068 (fetch `:3847/api/profile`) | read-only (network) |
| 38 | `profile_update` | Merge-update profile fields; optional publish; hand-parses YAML frontmatter to merge | **rust-daemon** `handleProfileUpdate` :2070-2189 (PUT `:3847/api/profile`) | PUT (+ optional POST publish) |
| 39 | `profile_publish` | Push profile to relay | **rust-daemon** `handleProfilePublish` :2191-2206 (POST `:3847/api/profile/publish`) | POST |

---

## 2. Coverage map

CLI live verbs: `cli/src/commands.ts:80-573` (`COMMANDS`). regula exports: `regula/src/index.ts:1-14`.
Buckets: **CLI** = shipped verb; **regula-only** = regula function exists, no CLI verb; **daemon** = Bun-daemon
route exists; **none** = no coverage anywhere in the Vitrum stack.

| examen tool | Disposition | Covered by (exhibit) | Notes / semantic delta |
|-------------|-------------|----------------------|------------------------|
| `status` | **CLI** (reshaped) | `status` `commands.ts:82-90` → `regula.getStatusSummary` `status.ts:101-108` | CLI status = compact counts only. examen status ALSO returns instruments-with-versions, last-5 pipelines, active-task/recent-knowledge/pending-inbox arrays, Mercury health — **none of that is in the CLI status**. Different contract, same name. |
| `read` | **regula-only** | `regula.readDoc`/`tryReadDoc` `doc.ts:22,50` | No generic `read <path>` CLI verb. CLI has typed `task get`/`knowledge get`/`inbox get`/`reminder get` only. A generic reader is a trivial wrap of `readDoc` but is **not yet exposed**. |
| `task_list` | **CLI** | `task list` `commands.ts:426-437` | ✓ (CLI drops tag filter; examen had `tag`) |
| `task_create` | **CLI** | `task create` `commands.ts:94-116` | ✓ (CLI adds `--status` placement) |
| `task_update` | **CLI** (split) | `task update` (tags/blockers) `commands.ts:167-188` **+** `task status` `:154-165` **+** `task block` `:134-152` | **Semantic mismatch:** examen `task_update` takes `status` and mutates in place (no folder move). CLI `task update` **refuses status** — status moves went to the atomic `task status`/`task block`/`task pause`/`task complete` verbs that reconcile the folder. A migration that maps `task_update {status}` → `task update` will silently no-op the status change. |
| `task_complete` | **CLI** | `task complete` `commands.ts:117-124` | ✓ |
| `task_pause` | **CLI** | `task pause` `commands.ts:125-132` | ✓ |
| `knowledge_create` | **CLI** | `knowledge create` `commands.ts:191-213` | ✓ |
| `knowledge_search` | **CLI** (upgraded) | `search --mode` `commands.ts:504-553` (+ `knowledge list` `:446-456`) | examen's was naive substring `handleKnowledgeSearch:608`. CLI `search` routes to daemon fuzzy index or qmd (lex/vec/hybrid). **No knowledge-folder-scoped keyword verb** — `search` is corpus-wide (client-side `--type` filter, index mode only). |
| `knowledge_update` | **CLI** | `knowledge update` `commands.ts:214-234` | ✓ |
| `inbox_capture` | **CLI** | `inbox capture` `commands.ts:237-258` | ✓ |
| `inbox_list` | **CLI** (upgraded) | `inbox list` `commands.ts:259-272` | CLI adds lifecycle awareness (`--all`, `--type`, excludes `resolved/`). examen's was flat. |
| `inbox_process` | **none** (GAP) | — | **No CLI verb and no regula function** promotes an inbox item to task/knowledge. `regula.moveInbox` (retype-folder) `inbox.ts:236`, `archiveInbox` `:259`, `resolveInbox` `:176` exist but none is the inbox→task / inbox→knowledge promotion `handleInboxProcess:757-852` performs. See §5-archive for the archive-destination divergence. **This is the sharpest first-tranche gap.** |
| `reminder_list` | **CLI** | `reminder list` `commands.ts:466-477` | ✓ |
| `reminder_create` | **CLI** | `reminder create` `commands.ts:324-354` | ✓ |
| `reminder_update` | **CLI** | `reminder update` `commands.ts:384-411` | ✓ |
| `reminder_complete` | **CLI** | `reminder complete` `commands.ts:356-362` | ✓ |
| `reminder_dismiss` | **CLI** | `reminder dismiss` `commands.ts:363-370` | ✓ |
| `reminder_snooze` | **CLI** | `reminder snooze` `commands.ts:371-382` | ✓ |
| `archive` | **none** | — | No generic archive verb in regula/CLI. `regula.archiveInbox` `inbox.ts:259` archives ONLY inbox items and ONLY to `archive/inbox/<type>/` — NOT the examen `archive/{emails\|tickets\|research\|reports}` semantics `handleArchive:1090`. Second-tranche target. |
| `archive_search` | **daemon (partial)** | daemon `/api/search` index (walk admits `archive/` — `walk.ts:27-73`, archive not excluded) | `search --mode index` reaches archive content because the Bun index walks `archive/`. **But** no folder-scoped archive search, and **qmd does NOT index archive** (its collections are opus-context/inbox/tasks/knowledge/forge only — `mcp__qmd__` server instructions). So `--mode lex/vec/hybrid` misses archive; only `--mode index` sees it. |
| `sync` | **none** | — | Shells `org-sync.py`. No CLI/regula/daemon equivalent. |
| `pull_changes` | **none** | — | amore.build API. No equivalent. |
| `resolve_conflict` | **none** | — | amore.build API. No equivalent. |
| `lint` | **CLI** (upgraded) | `lint` `commands.ts:414-422` → `regula.lint` `lint.ts:176` | regula lint is richer (status↔folder placement `lint.ts:93`, current-state staleness `lint.ts:55`). Exit-code aware (`EXIT.ACTIONABLE` on errors). |
| `tag_stats` | **none** | — | No regula/CLI/daemon tag-stats. (`tags/` is Mercury-regenerable derived state; no read-side aggregator in the stack.) |
| `athanor_run` | **none** | — | Subprocess spawn of athanor. No CLI/regula/daemon. |
| `athanor_status` | **none** | — | Manifest read; no CLI verb. |
| `athanor_results` | **none** | — | Handle/output read; no CLI verb. |
| `athanor_list` | **regula-only (partial)** | `regula.listForge` `forge.ts:165-174` | `listForge` walks `forge/sessions|dreams|proposals|recipes` and projects manifest shape — overlaps `athanor_list`'s manifest listing but is not identical (listForge is the lightweight-forge browser feed, not scoped to athanor sessions). Not CLI-exposed. |
| `athanor_recipes` | **none** | — | Hardcoded list; no equivalent (the canonical recipe registry is `athanor/src/recipe/registry.ts`, per `.claude/skills/mercury/SKILL.md:139`). |
| `mercury_status` | **daemon** | `GET /api/mercury/status` + `/health` `routes/mercury.ts:28-31` → `readStatus`/`readHealth` `proxies/mercury.ts:107,206` | Daemon splits into `/health` (heartbeat) + `/status` (state.json+version). examen `mercury_status` reads both in one call. Data equivalent; shape differs. |
| `mercury_log` | **daemon** | `GET /api/mercury/log?limit=N` `routes/mercury.ts:32-37` → `readLog` `proxies/mercury.ts:310` | 1:1 (daemon adds structured line parse `:294`; examen returns raw lines). |
| `mercury_halt` | **daemon** | `POST /api/mercury/halt` `routes/mercury.ts:45-46` → `writeHalt` `proxies/mercury.ts:334` | 1:1 (payload text differs: examen `"halted at <iso>"` :2018 vs daemon `"halted from vitrum"` :336). |
| `mercury_wake` | **daemon (partial / mismatch)** | `POST /api/mercury/sleep` toggle `routes/mercury.ts:47-48` → `toggleSleep` `proxies/mercury.ts:359` | **Not 1:1.** examen `mercury_wake` writes `mercury.wake` **unconditionally** `:2028-2030`. Daemon has no dedicated wake route — `/sleep` is a **phase-dependent toggle**: writes `mercury.wake` ONLY if currently dreaming/drowsy, else writes `mercury.sleep` `proxies/mercury.ts:361-374`. So wake-when-awake is unreachable via the daemon. |
| `mercury_dream` | **daemon (partial / mismatch)** | `POST /api/mercury/sleep` toggle (same route) | **Not 1:1.** examen `mercury_dream` writes `mercury.sleep` **unconditionally** `:2040-2042`. Daemon `/sleep` writes `mercury.sleep` ONLY if currently awake, else it wakes. So force-dream-while-dreaming is unreachable via the daemon toggle. |
| `profile_get` | **none in Bun stack** | legacy Rust daemon `:3847/api/profile` | Bun daemon has **no profile route** (`routes/` has no profile.ts; proxies are mercury+qmd only — `proxies/*.ts`). See §5-profile. |
| `profile_update` | **none in Bun stack** | legacy Rust daemon `:3847/api/profile` (PUT) | " |
| `profile_publish` | **none in Bun stack** | legacy Rust daemon `:3847/api/profile/publish` (POST) | " |

**Also present in the daemon but with NO examen equivalent:** `POST /api/mercury/engine` (set queryEngine
local\|claude) `routes/mercury.ts:49-60` → `setEngine` `proxies/mercury.ts:384`. A new capability the collapse
could surface as a CLI verb.

---

## 3. Usage census — documented consumers

Grep of `mcp__examen__\w+` across `*.md`: **73 occurrences in 16 files** (many are historical/archive
research and completed-task records, not live workflow). Live documented-workflow consumers:

**Live consumers (skills):**
- `.claude/skills/examen/SKILL.md` — the examen skill itself. `allowed-tools` enumerates **36 tools**
  (`:4`) — note it lists the 5 mercury + 5 athanor + archive/sync/pull but **omits all 3 `profile_*`**
  and `tag_stats` is present; the catalog body (`:24-91`) documents every family. Self-describes as
  "LEGACY org surface in active migration" pointing at `/vitrum` (`:3`). Orientation protocol uses
  `status`/`inbox_list`/`reminder_list`/`lint` (`:15-18`).
- `.claude/skills/mercury/SKILL.md` — references `mercury_status`/`_halt`/`_wake`/`_log`/`_dream`
  (`:21-26`) as one of two control paths (the other = raw sentinel `touch`). Also names `athanor_recipes`/
  `athanor_run` for recipe-registry sync (`:139,151`).
- `.claude/skills/forge-master/SKILL.md` — `mcp__examen__athanor_run` as the "use existing recipe"
  path (`:33`).

**Stale / not-actually-pointed-at-opus:**
- `.claude/skills/org/SKILL.md` **does not exist in the house tree**. The active `/org` skill is
  **user-global** at `~/.claude/skills/org/SKILL.md` and is **badly stale**: it targets
  the `claude-org` tree (the pre-materia tree), references a mobile-satellite repo,
  a `queries/` folder, and the old lattice glyph `δ` — and it uses **zero examen MCP tools** (pure
  Read/Glob/Grep/Bash/Write/Edit, `~/.claude/skills/org/SKILL.md:4`). "Repoint /org at the CLI" is
  really "rewrite /org, which currently points at neither opus nor examen."

**Agents:** the six custom subagents live user-global (`~/.claude/agents/*.md`); grep for
`examen|mcp__|vitrum|athanor|mercury_` across them → **no matches**. No agent invokes examen.

**Zero documented-consumer tools** (registered but referenced in NO live skill/agent workflow; only in
archive/completed records):
- `read` (2) — no skill names it in a workflow beyond the examen catalog table.
- `tag_stats` — in the examen catalog only; no workflow step invokes it.
- `archive` / `archive_search` — examen catalog only; no live triage workflow calls them.
- `sync` / `pull_changes` / `resolve_conflict` — examen catalog + the completed `bidirectional-org-sync`
  task; **no live skill invokes them** (the amore.build sync is not in any current orientation/maintenance ritual).
- `profile_get` / `profile_update` / `profile_publish` — **not even listed** in the examen skill's
  `allowed-tools`; referenced only in archive research + the composable-primitives KB. Effectively
  orphaned from the skill surface already.
- `inbox_process` — named in the examen catalog (`SKILL.md:53,96`) but the CLI's inbox lifecycle
  (resolve/move/archive) has diverged from it; see §5.

---

## 4. The `opus://*` MCP resources

List handler `examen/src/index.ts:2678-2711`; read handler (disk mapping) `:2714-2747`.
`RESOURCE_SCHEME` = `${ORG_NAME}://` = `opus://` (`:34`).

| Resource URI | Disk file (read handler) | Re-home need |
|--------------|--------------------------|--------------|
| `opus://claude-md` | `CLAUDE.md` (`:2720`) | Plain file. Any consumer can `Read` it directly. |
| `opus://voice` | `context/voice.md` (`:2723`) | Plain file. |
| `opus://project-map` | `context/project-map.md` (`:2726`) | Plain file. |
| `opus://current-state` | `context/current-state.md` (`:2729`) | Plain file. |
| `opus://design-system` | `knowledge/architecture/vitrum/design-system.md` (`:2732`) | Plain file (note: the only resource NOT at a well-known root — it's buried in `knowledge/`). |

All five are **plain markdown files**; the resource layer is a thin path-alias + existence check
(`:2738-2746`). **No consumer reads them AS MCP resources** in any live skill/agent — orientation loads
`CLAUDE.md`/`context/*` via the CLAUDE.md memory-import + OMP extensions (per project CLAUDE.md), not via
`opus://` URIs. `design-system` is referenced by `profile_update`'s own tool description as a pointer
(`examen/src/index.ts:2647`) but that's documentation text, not a resource fetch. Re-homing = either
drop the resource layer entirely (consumers already use file paths) or expose `vitrum read <path>` and
let callers name the file. **No MCP-resource-specific consumer to migrate.**

---

## 5. Family deep-dives

### athanor_* — how examen drives athanor

- **Invocation = detached subprocess, not import.** `handleAthanorRun` `:1644` builds a `bun run
  instruments/athanor/src/index.ts --recipe … --goal … --sources … --org-root …` argv `:1661-1668`,
  writes complex `concerns` to a temp JSON file to dodge Windows shell escaping `:1675-1681`, then
  `spawn('bun', …, {detached:true, stdio:['ignore', logFd, logFd]})` `:1695-1700`, `child.unref()`.
  Returns immediately. Run state lives in an **in-process `Map`** (`runningPipelines` `:1623`) that dies
  with the MCP process — so status is reconstructed from disk, not memory.
- **State on disk:** manifest at `forge/sessions/<name>.manifest.md` (`SESSIONS_DIR` `:39`); handles at
  `forge/handles/<name>/`, outputs at `forge/output/<name>/` (`:40-41`); crash log at
  `forge/.tmp/<name>.log` `:1692`. `athanor_status` `:1722` reads manifest frontmatter + execution-log
  section by regex; `athanor_results` `:1798` reads per-layer handle/output files; `athanor_recipes`
  `:1909` is a **hardcoded 12-item literal** (drift-prone vs `athanor/src/recipe/registry.ts`).
- **What a CLI verb wraps:** the same detached `bun` spawn (run) + the same manifest/handle/output fs
  reads (status/results/list). `regula.listForge` `forge.ts:165` already reads the manifest set (partial
  `athanor_list`). No daemon route exists for athanor. **A CLI `athanor` family is a fresh subprocess+fs
  wrapper, not a regula or daemon delegation.** The recipe list should read the registry, not re-hardcode.

### mercury_* — state files and daemon overlap

examen mercury tools touch these files under `instruments/mercury/` (all direct fs):
- `mercury_status` reads `mercury.health.json` + `mercury.state.json` `:1933-1934`.
- `mercury_log` reads `mercury.log` `:1985`.
- `mercury_halt` writes `mercury.halt` `:2009`.
- `mercury_wake` writes `mercury.wake` **unconditionally** `:2028`.
- `mercury_dream` writes `mercury.sleep` **unconditionally** `:2040`.

Bun daemon `/api/mercury/*` (`routes/mercury.ts`, proxy `proxies/mercury.ts`; file map `proxies/mercury.ts:7-14`):

| examen tool | Bun daemon route | Fit |
|-------------|------------------|-----|
| `mercury_status` | `GET /health` + `GET /status` `routes:28-31` | **1:1 data** (daemon splits into two calls; reads same two files + package.json version) |
| `mercury_log` | `GET /log?limit=N` `routes:32-37` | **1:1** (daemon adds structured parse) |
| `mercury_halt` | `POST /halt` `routes:45-46` | **1:1** (different payload text) |
| `mercury_wake` | *(none — folded into `POST /sleep` toggle)* | **mismatch:** toggle writes `mercury.wake` only when phase∈{dreaming,drowsy} `proxies:361-368` |
| `mercury_dream` | *(none — folded into `POST /sleep` toggle)* | **mismatch:** toggle writes `mercury.sleep` only when NOT dreaming `proxies:369-374` |
| *(no examen tool)* | `POST /engine {engine}` `routes:49-60` | **daemon-only** new capability (set queryEngine local\|claude, atomic tmp+rename `proxies:384-411`) |

Net: **3 of 5 mercury tools map cleanly to daemon routes; `wake` and `dream` do not** — the daemon
collapsed the two unconditional sentinel-writes into one phase-dependent `/sleep` toggle, which cannot
express "wake regardless of phase" or "force-dream while already dreaming." If the CLI's mercury verbs
proxy the daemon, they inherit the toggle semantics (a behavior change from examen). If they want
examen's unconditional semantics they must write sentinels directly (like the `/mercury` skill's raw
`touch` path). The daemon route header explicitly notes deprecated routes (conversation/sessions/etc.)
were **not ported** `routes/mercury.ts:6-9`.

### sync family — what actually runs

- `sync` `:1189` → `execSync('python scripts/org-sync.py [--full]', {cwd:ORG_ROOT, timeout:60000})`.
  **Not git** — a Python push to amore.build. 60s timeout, throws on failure.
- `pull_changes` `:1224` → `fetch www.amore.build/api/org/changes` → per-doc `fetch …/api/org/document`
  → writes local file (hand-serializes frontmatter YAML `:1305-1317`) → `POST …/api/org/mark-synced`.
  md5 conflict detection vs `doc.localChecksum` `:1270`.
- `resolve_conflict` `:1360` → keep-local = `POST mark-synced`; keep-web = fetch doc + overwrite local +
  mark-synced.
- **Auth:** all three read `AUTH_TOKEN` from `scripts/.org-sync-config.json` `:48-61` (the amore.build
  admin token). **Live-workflow usage: none.** No current skill/agent invokes sync/pull/resolve; they
  appear only in the examen catalog and the completed `bidirectional-org-sync` task. This family is the
  most plausibly **droppable-rather-than-ported** (facts only — not a recommendation).

### archive family — semantics + the open decision

- `archive` `:1090` moves ANY file to `archive/{emails|tickets|research|reports}[/subfolder]` via
  `renameSync`; **frontmatter is NOT changed** (`newFrontmatter = {...doc.frontmatter}` is only used in
  the `inbox_process`→archive path `:825`; the standalone `archive` tool just moves the file `:1118`).
- `archive_search` `:1128` naive substring scoring over the whole `archive/` tree.
- **CLI divergence:** the CLI's only archive-ish verb is `inbox archive` `commands.ts:305-312` →
  `regula.archiveInbox` `inbox.ts:259`, which is inbox-scoped and targets `archive/inbox/<type>/`
  (per that function) — a **different destination taxonomy** than examen's `archive/{emails|tickets|
  research|reports}`. examen's `inbox_process {destination:archive}` used `archive/<category>`
  (`handleInboxProcess:814-826`) with the 4-category set. So there are **three archive destination
  models** in play (examen `archive`, examen `inbox_process`, regula `archiveInbox`) that a second
  tranche must reconcile.
- **Interaction with the open frontmatter decision** (`inbox/decisions/retype-archive-corpus-frontmatter-on-archive-move.md`,
  `status: open`): examen `archive` moves without retyping, so `archive/` retains `type: inbox|ticket`
  — exactly the condition that decision flags (archive corpus surfacing in `type:inbox` queries, doc
  line 13). The decision is **leaning option 3** (additive `archived:` stamp) but unruled (line 27). A
  CLI archive verb's frontmatter behavior is **downstream of that unmade decision** — building it now
  either presupposes an answer or must be revised when the decision lands. The decision itself says
  "whatever is chosen, the examen lint task should encode it as a rule" (line 25). *(Interaction noted;
  no recommendation.)*

### profile_* — what they touch, real usage

- All three call the **legacy Rust daemon on 127.0.0.1:3847** (`VITRUM_URL` `:44-45`), NOT the Bun
  daemon (3850). The Bun daemon has **no profile route or proxy** (routes = health/status/launch-presets/
  files/assets/search/graph/projects/daemon-status/mercury/qmd; proxies = mercury/qmd only).
- `profile_get` `:2055` GET `/api/profile`. `profile_update` `:2070` GET-merge-PUT `/api/profile`
  (hand-parses the existing YAML frontmatter — display-name/tagline/interests/links/layout — to merge,
  `:2096-2154`), optional `POST /api/profile/publish` `:2167`. `profile_publish` `:2191` POST
  `/api/profile/publish`.
- The daemon (Vitrum) owns Ed25519 signing on save (tool description `:2627` "handles signing") and
  relay publish for federation discovery.
- **Real usage:** effectively orphaned — **not in the examen skill's `allowed-tools`** (`SKILL.md:4`
  omits them), referenced only in archive research + one KB article. The GUI/PWA profile editors are
  the live profile surface, not the MCP tools.
- **Collapse implication:** repointing profile into the CLI means the CLI must reach **3847** (the
  frozen legacy daemon) OR the Bun daemon (3850) must gain a profile route/proxy first. Today neither
  the CLI daemon client nor the Bun daemon knows about profiles.

---

## 6. Open questions for the integrator (facts only)

1. **Count/skill drift:** examen registers **39** tools (`index.ts:2212-2662`) but the header comment
   (`:8`), the examen skill body (`SKILL.md:9`), and the skill's `allowed-tools` (`SKILL.md:4`, 36 entries,
   omits `profile_*`) all say 36. Any "parity reached" gate must reconcile against 39, not 36.
2. **`inbox_process` has no successor.** No CLI verb or regula function promotes inbox→task or
   inbox→knowledge (`handleInboxProcess:757` is unreplaced). The CLI's inbox lifecycle (resolve/move/
   archive) diverged toward the lifecycle model without carrying the promote path.
3. **`task_update {status}` semantic break.** examen mutated status in place; the CLI splits status into
   move-reconciling verbs and `task update` refuses status. A naming-only migration silently drops status changes.
4. **Mercury `wake`/`dream` are not 1:1 with the daemon.** examen writes sentinels unconditionally;
   the Bun daemon's `/sleep` is a phase-dependent toggle (`proxies/mercury.ts:359`). CLI mercury verbs
   must choose: inherit toggle semantics (behavior change) or write sentinels directly. The daemon also
   exposes `/engine` with no examen equivalent.
5. **`profile_*` target the frozen 3847 daemon, which the Bun stack does not serve.** Collapsing profile
   needs either a Bun-daemon profile route/proxy or CLI access to 3847. Profile tools are already orphaned
   from the skill surface.
6. **Archive taxonomy is three-way inconsistent** (examen `archive` 4-category, examen `inbox_process`
   4-category-with-retype, regula `archiveInbox` `archive/inbox/<type>/`) AND its frontmatter behavior is
   gated on the **open** retype-archive decision. A CLI archive verb can't be specced without picking a
   taxonomy and a frontmatter policy.
7. **qmd does not index `archive/`** (collections: opus-context/inbox/tasks/knowledge/forge). Only the
   Bun index (`walk.ts` admits archive) sees it, so `archive_search` coverage exists **only** through
   `search --mode index`, not the semantic modes.
8. **Zero-live-consumer families** (`sync`/`pull_changes`/`resolve_conflict`, `tag_stats`, `read`,
   `profile_*`): no skill/agent invokes them in a current workflow. Candidates for drop-instead-of-port
   — the integrator should confirm before spending tranche-2 effort porting dead surface.
9. **`athanor_recipes` is a hardcoded literal** (`index.ts:1909`) already known to drift from
   `athanor/src/recipe/registry.ts` (per `mercury/SKILL.md:139`). A CLI successor should read the registry.
10. **The `/org` skill points at neither opus nor examen.** It's a stale user-global skill targeting
    `claude-org`; "repoint /org" is a rewrite, not a repoint (`~/.claude/skills/org/SKILL.md`).
11. **`status` contract is not preserved.** CLI `status` is compact counts; examen `status` returns
    instrument versions, recent pipelines, and active-task/knowledge/inbox arrays. If any consumer relies
    on examen `status`'s rich payload, the CLI status is not a drop-in.
