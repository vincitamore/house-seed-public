---
name: sentinel
description: Base discipline for session-hosted autonomous watches (sentinels) — the arm/notify/review/re-arm loop, watch-mode hook suppression, predicate verification, escalation ladder, autonomous-latitude charter, and stand-down reporting. Load BEFORE starting any watch, alongside the domain skills the watch needs (for example a network-device CLI or a deploy tool) and, when one exists, the watch's archetype skill (a security watch, an app-health watch — archetypes layer on this file, never substitute for it). SKIP when no watch is being armed this session — this is not a general infrastructure-monitoring reference. NOT a scheduled job (that is where a watch graduates once it needs to run forever, not this bounded per-session form) — a sentinel is a deployment, not an institution.
allowed-tools: Read, Glob, Grep, Bash, Edit, Write
---

# /sentinel — base discipline for session-hosted watches

A **sentinel** is a session-hosted autonomous watch: operator-initiated, bounded-duration,
running detection cycles against live infrastructure with standing authority to mitigate
and record. Distilled from a 2026-06-10/11 overnight network storm guard (84 clean cycles,
13 hours) during a data-path reroute through a WireGuard tunnel.

**A sentinel is a deployment, not an institution.** It has a reason to exist NOW and a
condition under which it stands down. Anything that should run *forever* graduates to a scheduled job
(the house's cron runner, or a persistent poller with alerting)
— a sentinel that never stands down is the signal that it should graduate. Per-session
latitude is broad precisely BECAUSE the deployment is bounded and operator-chartered.

## §0 · Skill maintenance (SELF-UPDATING) — read first

A stale watch-discipline skill is worse than none — the next watch inherits whatever this
file says, whether or not it's still true. Update **in the same session that surfaces the
fact**, never batched to stand-down or campaign end:

- **A gotcha that cost a live mistake** (a predicate that lies, a hook that doesn't
  suppress, a channel that silently drops) → land it in "The six disciplines" below.
- **A discipline actually violated during a watch** → sharpen its wording there (each of
  the six already cost a mistake once — that is why it exists).
- **A new watch shape used twice** → the trigger for a new archetype skill, never
  speculative creation ahead of a second real watch needing it. An unused archetype is rot.

**Admission filter.** A cross-watch gotcha or a loop/charter rule that would bite the
*next* watch too → this skill. A domain-specific cadence, trigger catalog, or
pre-authorized action list → the matching archetype skill, or a new one per the trigger above — never inlined here. A deep
incident write-up or mechanism explanation → `knowledge/`, linked from here. Anything
about one specific watch's run → that watch's task file, not this skill.

**Where dynamic state lives — NOT here.** What is currently armed, cycles run so far,
incidents this watch, the live mitigation/reverse pair → the watch's own task file,
created at ARM (see Succession below), and `context/current-state.md` if the watch is a
standing project concern. This skill states standing reality only: the loop, the
disciplines, the charter.

The base/archetype split mirrors primitives-over-opinions: this file is the alphabet,
archetypes are the genres.

## The operating loop

**Pick the primitive by the watch's shape (2026-09-03).** The bounded CYCLE/RE-ARM loop below is for *sampling* watches, where the script measures something on a cadence and each cycle's result must be reviewed. An *event-stream* watch (a room bus, a log tail, a feed, anything that can emit "one line per arrival") does not belong in that loop: arm it **once** under the harness `Monitor` tool with `persistent: true` and a command that never exits (`agora watch <room> --stream --follow --json`, `tail -f … | grep --line-buffered …`), and let each stdout line wake the session. A bounded `--for` watch that lapses and is re-armed pays a turn per lapse whether or not anything arrived; over a day that is the context budget spent on silence. Narrow the wakes at the source (`--wake addressed|mine`, a grep alternation), never by shortening the cadence.

```
ARM (once)          → baseline + verify predicates + verify alert channel + verify standing
                      access + set watch-mode
CYCLE (background)  → watcher script samples every <cadence>; exits 0 (clean) or 42 (fired)
NOTIFY              → task-notification re-invokes the session
REVIEW (sync)       → read the PRIOR cycle's output file SYNCHRONOUSLY (never chain the
                      review into the next background call — it hides results from you)
RE-ARM              → relaunch the watcher in background; one small turn per cycle
ENRICHED (hourly)   → deeper checks (topology/route/state reads) + the capture self-check
STAND-DOWN          → final report + remove watch-mode sentinel + commit
```

Watcher scripts live in `$TEMP/<name>-watch.sh` (session-scoped, disposable). Contract:
internal loop of N samples × interval ≈ 9 minutes per cycle (under the Bash tool's
timeout), `exit 0` clean / `exit 42` mitigation-fired / other = infra failure. On 42 the
script performs its pre-authorized mitigation ITSELF (no model in the loop for the kill)
and prints exactly what it executed + the reverse command. (Archetypes may deviate to
detect-only watchers where recovery is diagnosis-bound rather than speed-bound — the
deviation must be named in the archetype, not silent.)

**Standing access is an ARM predicate.** Any credential with a session/expiry the watch
depends on (a credential vault's 30-min auto-extending session, API tokens) gets
verified at ARM and the cadence checked against its lifetime; an auth failure mid-watch
is an infra failure (non-42 exit), never a clean cycle — a watch that cannot see must
say so, not report quiet.

## The six disciplines (each one cost a live mistake — do not relearn them)

1. **Verify every predicate both ways at arm time.** Run the detector against a
   known-true AND known-false case before trusting it. (A `grep 'time'` corrector check
   matched `timeout` — inverted truth for 40 cycles; a sniffer `set` failed silently and
   the capture ran unfiltered — twice.)
2. **The watch outranks the case.** When a side-investigation appears mid-watch, RE-ARM
   FIRST, investigate second. (The storm guard sat un-armed 10 minutes during the
   conntrack chase.)
3. **Review synchronously; background only the watcher.** See loop above.
4. **cwd is hostile.** Every probe carries its own `cd` or absolute paths — the working
   directory drifts across turns and failed probes return EMPTY, not errors. Pipe `2>&1`
   somewhere you will read; `2>/dev/null` on an unverified command hides module-not-found.
5. **Verify the alert channel at arm time, before the operator leaves.** The canonical
   channel is one that reaches the operator's phone and is proven daily (for example
   e-mail sent by the edge router itself, exercised every day by a collector's cron
   alerts, with the phone notifying on mail so it carries pager utility). Durable
   fallback: the git record (always written anyway).
6. **Cadence = risk profile.** ~9-min cycles for active-incident watches (storm/loop);
   30–60-min for trend watches (logs, anomalies). Detection latency inside a cycle comes
   from the script's INTERNAL sample interval (e.g. 20s), not the cycle length.
   **Cadence is set by the counterpart's clock, not the harness's** (operator
   correction 2026-09-03): a watch whose only mover is a human or another agent
   polls at the rate that party can act — when they are asleep, a 20-minute poll is
   pure token burn. Retire it for a one-shot at their morning (session cron,
   `recurring: false`) plus the tree reminder as the fallback if the session dies.

## Watch-mode hook suppression

The stop-maintenance-check hook supports a session-scoped sentinel: create
`~/.claude/projects/<project-dir>/<session-id>.watch-mode` at ARM (the session id appears
in the background task output paths: `...\Temp\claude\<project-dir>\<SESSION-ID>\tasks\...`);
12h self-expiry, `touch` to refresh on long watches. An `agora watch` under Claude Code arms,
refreshes and removes this sentinel itself (its `src/harness.mjs`); only hand-rolled watches
need the manual step. With the sentinel present the hook skips only a turn that was a background
delivery and did nothing but read (or post to a room); a delivery turn that edited, committed or
claimed, and every human prompt, still gets the checklist. **REMOVE IT AT STAND-DOWN** — and
because the hook is silenced, the maintenance discipline is INTERNALIZED:

- At every enriched interval, run the capture self-check: did the last hour produce a
  reusable insight (→ `knowledge/`), a bug (→ `inbox/investigations/`), a state change
  (→ the watch's task file)? Write it NOW, not at stand-down.
- Stand-down REQUIRES a watch report: cycles run, incidents, mitigations fired,
  anomalies parked, disciplines violated (honestly), committed to the watch's task file.

## Autonomous-latitude charter (the standing orders)

Granted by the operator per-watch ("resolve issues, keep a clean record"). Within it:

- **Resolve** what the watch surfaces, including config writes via the domain tooling —
  snapshot-first, dry-run-first where available, verify-read after every write whose
  flags you haven't used before (a silently-dropped matcher flag once built an over-broad
  firewall rule).
- **Record in the same breath**: every action lands in the watch's task file + git
  (commit + push as it happens; pull with a plain rebase on enumerated, committed paths, never `--autostash` and never a stash of a shared tree). The morning
  review must read as a narrative, not archaeology. Failed attempts are recorded too —
  including your own wrong calls (attribution honesty has its own memory entry; respect it).
- **Park what isn't urgent**: a mystery with margin (e.g. a failed backup 17h old against
  a 48h threshold) becomes an `inbox/investigations/` file with the full evidence matrix
  + untested hypotheses + pickup instructions — not a 3am rabbit hole. State the margin
  explicitly when parking.
- **Pre-authorized mitigations only fire from the script** (deterministic, fast); the
  session VERIFIES after, then notifies. Everything beyond the pre-authorized list:
  escalate, don't improvise — the ladder is observe → mitigate (pre-authorized) →
  notify (verified channel) → wake the operator (only for: safety, data loss in
  progress, or mitigation that failed to hold).

## Monitor vs. campaign separation, recap cadence & protective tightening

Adapted from `NVIDIA/AutoFA` (`70980d4`, Apache-2.0 / CC-BY-4.0):

- **Monitor vs. campaign separation:** stopping, pausing, or reattaching a sentinel watch changes supervision only; it never cancels, pauses, or restarts the underlying job or campaign being watched. Record explicit job-stop intent separately so a watch restart never revives stopped work.
- **Substantive-only recap cadence:** during an active campaign watch, default to ~10-minute (600s) substantive progress recaps and message earlier only for real state transitions (completed milestone, blocker, mitigation/intervention, terminal outcome, or explicit status request). Poll timeouts, refreshed timestamps, routine counter increments, and healthy ticks in the same phase stay zero-noise silent; a wake is a cue to inspect, not automatically to notify, and silent technical acknowledgments never defer a due substantive recap.
- **Protective admission tightening under degraded capacity:** when capacity, spend headroom, or infrastructure health degrades mid-watch (or tighter caps/reserves are queued), enforce the stricter admission limits immediately on new dispatches while in-flight work drains safely. Never charge infrastructure or capacity blocks as work stagnation, and never consume delivery reserves on new exploratory work.

## Succession

Assume the session can die mid-watch. The watch's task file must always carry: what is
armed, the exact mitigation command + its REVERSE, the alert channel state, and the
interpretation rule ("if a successor finds X disabled: that was the guard, not drift —
re-enable with Y after investigating"). Write this at ARM, not when trouble starts.

## Archetype skills

| Skill | Watch | Status |
|---|---|---|
| (security watch) | log/access-surface watch: collector syslog/pcap, core access-control-list growth, WG peer anomalies, WAN exposure drift | archetype once a second real watch needs it |
| (app-health watch) | app health: deploy-VM health endpoints, container state, in-place app logs, resource/disk, deploy drift; observe+propose instrumentation latitude (deploys supervised-only) | archetype once a second real watch needs it |
| (storm/loop guard) | L2/STP/CPU during topology changes — the worked example in the base | run from base, archetype if recurring |

---

Companions: the archetype skills, once built (layered on this base) · the domain skills for
whatever the watch drives (a network-device CLI for fleet reads and writes, a deploy tool for
app-health watches) · [[skill://agora]] (event-stream watches on a room).
