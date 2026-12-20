---
name: regula
description: "Regula — the house's organization & continuity discipline, served by the org CLI (`regula <verb>`, global bun bin). Tasks, knowledge, inbox/captures + promote, reminders, lint, athanor pipelines. Load BEFORE any org CRUD or continuity op — quick captures, task management, knowledge distillation, inbox triage/promote, reminders, lint/maintenance, or athanor pipeline dispatch. Named for the @vitrum/regula write authority every verb runs through (org CRUD direct-file, works daemon-down; index reads — search/links/graph — over the Bun daemon on 3850). SKIP for a one-off file read/grep that touches no org lifecycle. NOT desktop file organization (that is /organize); NOT vitrum daemon/CLI/dash development (that is /vitrum)."
allowed-tools: Read, Glob, Grep, Bash
---

# Regula — The Rule of the House

The discipline that orders the daily life of the org system: capture, task, distill, triage, maintain. Named for the Latin *regula* — the rule — and for `@vitrum/regula`, the single write authority (schema, lifecycle, placement, lint) every verb below runs through. One rule, every writer under it. (Successor to the retired `/examen` skill; the Ignatian examen's daily-review spirit survives in the orientation protocol below.)

**The surface is the `regula` CLI** (on PATH as a bun global bin; source `instruments/vitrum/packages/cli/`; sibling bin `vitrum` is the glass — bare invocation opens the dash). Every verb supports `--json` (ok-first envelope) and ratified exit codes (0 ok · 1 domain failure · 64 usage · 124 daemon timeout). Org CRUD is regula-direct (works daemon-down); index reads (`search`, `links`, `graph`) ride the Bun daemon on `127.0.0.1:3850` (bare `vitrum` — the glass — starts it; `VITRUM_PORT`/`VITRUM_URL` override). **`regula commands --json` is the authoritative capability manifest** (and `regula help` the one-line list); consult it before assuming a verb or flag rather than trusting the catalog below.

The `regula` CLI succeeds the examen MCP (`mcp__examen__*`, 39 tools, retired 2026-07-03); what collapsed into the CLI, dropped without replacement, or deferred is the census at [[instruments/vitrum/packages/cli/spec/examen-collapse-census.md]].

## §0 · Self-updating

**A stale org-surface skill misroutes every session that trusts it.** This skill maps a live CLI; keep it true in the same change that moves the surface.

**Update triggers (in the same change that creates the fact):**
- **A verb is added / renamed / retired in `commands.ts`** (`instruments/vitrum/packages/cli/src/commands.ts`, the authoritative `COMMANDS` registry) → fix the Verb Catalog row here AND the /vitrum skill's command surface, before the commit.
- **An athanor recipe or a Mercury verb changes** → update the Athanor / Mercury rows below (the Mercury rows matter only if this house adopts the daemon).
- **The last examen-collapse deferred surface lands** (`archive`/`archive_search`, pending the retype-archive-corpus decision) → add the verb and its catalog row.

**The CLI self-describes — prefer it over this prose.** `regula commands --json` emits the live per-verb manifest (name/summary/flags/isWrite); `regula help` lists the same verbs. When a verb or flag is in doubt, run those — never trust a hand-maintained count or flag list here.

**Dynamic state is NOT here.** Task/inbox/reminder counts live in `regula status` and the list verbs; the recipe registry in `regula athanor recipes`. This skill carries operating discipline only — never a snapshot of the queue.

**Deferral discipline:** defer only with a concrete trigger (a named verb, a resolved decision), never a calendar bucket ("v2", "later").

## Orientation Protocol

When `/regula` is invoked, orient in this order:

1. **Quick status**: `regula status` — task/inbox/reminder counts (matches the SessionStart hook; daemon-independent)
2. **Inbox check**: `regula inbox list` — open items needing triage
3. **Reminder check**: `regula reminder list` — anything due or overdue
4. **If maintenance needed**: `regula lint` — structural health (frontmatter validation, staleness)

Then ask the operator what they need.

## Verb Catalog by Operation

### Observe
| Verb | Purpose |
|------|---------|
| `status` | Counts overview (compact by design — compose with `athanor list` for the fuller payload) |
| `lint` | Structural health: frontmatter validation, current-state staleness |
| `search --mode index\|lex\|vec\|hybrid [--type] [--n]` | index = daemon fuzzy (title×3+path+tag×2); lex/vec/hybrid = qmd |
| `links <path>` | Resolved outbound + backlinks for a doc |
| `graph [--json]` | Graph read over the daemon |

### Tasks
`task list | get | create | update | complete | pause | block | status` — `block` takes `--on <decision|peer|corpus|hardware|external>` (the blocked-on taxonomy) + `--by "<free text>"`, atomic.

**Status reflects REALITY, not novelty. `backlog` is not the default for new tasks.** Per the CLAUDE.md
schema, `backlog` means *committed but **not prioritized***, and `active` means *current focus*. So:

- A task carrying a **deadline**, a **closing window**, or work that **loses data / options by waiting**
  is `active` on creation — it is prioritized by its own contents. Filing it `backlog` contradicts the
  task's own text.
- A task that **is what this session is doing** is `active`, not `backlog`, however freshly written.
- `review` is for **needs operator decision/input** — use it when the block is genuinely a judgement you
  cannot make, and move it back out the moment the answers land.

*Operator-corrected twice on 2026-07-27: a deadline-bearing task ("the only item that loses data by
waiting") and the session's own focus task were both filed `backlog` by reflex. The tell is authoring a
task whose body argues urgency while the frontmatter says unprioritized — **read the status field against
the body before saving.***

### Knowledge
`knowledge list | get | create | update` — regula stamps schema frontmatter; tags per the interconnectedness convention.

### Inbox
| Verb | Purpose |
|------|---------|
| `inbox capture` | Quick capture (text + optional source) |
| `inbox list | get | move` | Queue reads + folder moves |
| `inbox resolve <ref>` | Lifecycle'd types: flip status + stamp `resolved:` + one-line `resolution` + move to `resolved/` — resolution in the same breath as the resolving work |
| `inbox archive <ref>` | Non-lifecycle closeout (refuses paths outside `inbox/`) |
| `inbox promote <ref> --to task\|knowledge [--title --tags --folder]` | Triage promotion: creates the doc via regula, then closes the source — lifecycle'd types resolve with a `Promoted to [[...]]` wikilink, captures archive. Loud half-state report if the close step fails |

### Reminders
`reminder list | get | create | update | complete | snooze | dismiss` — ISO datetimes; repeat semantics per the CLAUDE.md schema.

- `regula reminder list` already includes active and completed reminders and takes no `--all` flag; subcommand `--help` is rejected as an unknown command — use `regula commands --json` to inspect verbs and flags.
- **Overdue-reminder sweep procedure:**
  1. Scan top-level `reminders/*.md` for files hand-edited to `status: completed` or `dismissed` and move them into `reminders/completed/` so the root folder reflects only live reminders.
  2. Verify live state for each overdue item before acting, completing, dismissing, or updating it.
  3. Record concrete verification evidence in the reminder body **before** running `regula reminder complete` or `dismiss` (both move the file into `reminders/completed/`).
  4. Resolve linked `inbox/<type>/` investigations (`regula inbox resolve`) and complete linked `tasks/` (`regula task complete`) in the same breath so queues do not drift out of sync.
  5. Run `regula lint` and `regula status`, normalize CRLF to LF on Windows-edited files, and stage only named paths when committing.

### Athanor Pipelines
| Verb | Purpose |
|------|---------|
| `athanor recipes` | Enumerates the REAL registry (name/description/layers — no hardcoded literal; the retired MCP's list had drifted) |
| `athanor run --recipe <r> --goal "..." [--concerns ...] [--name <n>] [--preview]` | Dispatches a detached pipeline; `--preview` prints the exact spawn without running; always passes `--name` so run→status is coherent |
| `athanor status <name>` | Reconstructs from disk: manifest → parsed; crash-log heuristics for starting/failed |
| `athanor results <name>` / `athanor list` | Outputs + manifest listing. NOTE: `list` reads `forge/sessions/` only — a dream daemon's manifests would live in forge/dreams/sessions/ (originating house), which this house does not run |

### Mercury Daemon Control (not present in this house)

Mercury is an autonomous dream daemon the house this system came from runs beside its sessions. This house runs no such daemon: the verbs below still exist in the CLI and report Mercury offline. They are kept so the surface reads whole, and so a house that adopts a daemon later knows where its control lives.

| Verb | Purpose |
|------|---------|
| `mercury status` | Health + phase (merges daemon `/health` + `/status`; truthful when Mercury is offline) |
| `mercury log [--filter <s>] [--n]` | Tail the daemon log |
| `mercury halt` | Halt sentinel — daemon stops within ~2s |
| `mercury wake` | UNCONDITIONAL wake sentinel (works regardless of phase — interrupts dreams, snaps a decaying heartbeat) |
| `mercury sleep` | The PHASE TOGGLE: wakes if dreaming, else forces sleep |
| `mercury dream [--recipe <r>]` | UNCONDITIONAL force-dream. `--recipe` must appear in the daemon proxy's frozen recipe list (else `ok:false`, no write) and is recorded in the sentinel payload as an ADVISORY hint only; Mercury's planner picks from `ACTION_PARITY_TABLE` (instruments/mercury/src/actions.ts (originating house)). Do not read `mercury dream --recipe distill` as "runs distill" |

All mercury verbs ride the Bun daemon's `/api/mercury/*` routes — sentinel semantics live in ONE place (the daemon), shared with the dash.

## Common Operations

**Quick capture**: `regula inbox capture --content "..." [--title "..."] [--tags a,b] [--source capture]` (body may also be the first positional; there is no `--text` flag)
**Create task** (anti-stub contract, ported from the aether reshape 2026-07-22): `regula task create --title "..." --tags a,b --description "One-line goal (≥16 chars)"` — title + tags + one-line goal are REQUIRED. Body is optional: omit it and regula scaffolds a marked template (`<!-- regula:body-scaffold … -->`; expand with native Write/Edit on the returned path — the preferred agent flow), or pass `--body "..."` / `--body-file path.md` / `--body-file -` (stdin; ≥40 chars when supplied). Optional `--priority high|medium|low` → frontmatter. `promoteInbox` now synthesizes a real goal+body instead of dumping raw capture content into `description`.
**Triage inbox**: `inbox list` → `inbox get` each → `inbox promote` (to task/knowledge) or `inbox resolve`/`inbox archive`
**Check Mercury** (only where the daemon runs): `mercury status`, then `mercury log --filter dream` (or "error", "auto-commit") if investigating
**Run pipeline**: `athanor recipes` → `athanor run --preview` (sanity) → `athanor run` → `athanor status <name>`
**Maintenance**: `regula lint` → fix issues

**Read-only drift audit** (tasks/inbox/reminders vs `context/current-state.md`): start with `regula status` + `regula lint --json` — lint emits severity/field/path issues; bucket them by field to size the hygiene surface (staleness, coverage, schema errors) before reading any file. Extend with a filesystem frontmatter walk for what lint does not cover (misplaced `status: complete` files, `blocked-on` breakdown, paused-trigger-vs-tree-state checks, oldest-open inbox items). Cross-check current-state's copied counts against live regula counts — the copied line is the drifting side. Windows-seat pitfalls for the scanner: never run it via a `python - <<EOF` heredoc when it contains backslash path literals (MSYS mangles them into SyntaxError) — write the script to scratch and execute it; and do not trust `$TMPDIR` for redirect targets in git-bash — pass the explicit scratch path.

## Mercury Control Protocol (not present in this house)

Applies only to a house that runs the daemon.

- **Check health**: `mercury status` — phase, bpm, dreaming, staleness
- **Emergency stop**: `mercury halt` — sentinel file, daemon stops within ~2s
- **Restarting Mercury**: nothing to clear (the daemon consumes `mercury.halt` on shutdown); restart from the operator's terminal (or the dash's Mercury member)
- **Force dream**: `mercury dream` — one-shot, consumed after one cycle
- **Wake from sleep/dream**: `mercury wake` — unconditional

## Cron (fixed recurring freight)

`scripts/cron/jobs.json` + `bun scripts/cron/run.ts <job> [--no-commit] [--dry]`. Jobs write only inside their allow-list (`forge/proposals/`, `forge/output/`, `forge/cron/`, `inbox/captures/`), never move/promote/delete; the session applies their proposals with the inbox verbs above (`inbox promote` / `move` / `archive`) exactly as for any other proposal. Read forge/cron/log.jsonl (originating house) or the SessionStart `**Cron**` line for the last run per job; MISSING means the scheduler did not fire. Registration across OS schedulers (launchd on macOS, Task Scheduler on Windows, systemd user timers or crontab on Linux): `bun scripts/cron/install.ts [--check|--remove]`. Current jobs: `org-lints` (daily, a deduped drift capture only when a gate fails), `skill-lint-sweep` (daily, one capture when the prompt surface has errors), `qmd-update` (daily).

## Stop-Hook Maintenance Pattern

The stop hook (`~/.claude/hooks/stop-maintenance-check.py`) runs on turn completion and prompts the capture/maintenance checklist. (In a house that runs Mercury it also sends the daemon a wake signal, so dreams happen only when no session is active — operator present means no autonomous action needed.)

---

*Companions:* [[skill://vitrum]] (the instrument this CLI is a client of — daemon/CLI/dash development; its §3 command surface updates together with this catalog) · [[instruments/vitrum/packages/cli/spec/examen-collapse-census.md]] (what the CLI absorbed from the retired examen MCP) · [[knowledge/architecture/patterns/skill-authoring-disciplines]] (the discipline this skill is kept to).
