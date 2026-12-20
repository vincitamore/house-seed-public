---
name: prokope
description: >
  Author and repair long-horizon goal loops: falsifiable success bars, campaign
  briefs, evidence-bearing checkpoints, research pressure, safe handoffs and
  recovery across compaction or session loss. Use for multi-session campaigns,
  a stalled goal, goal-loop doctrine, or "how do we resume this?" when continuity
  is at issue. Scope research rules by goal class; meter pressure changes routing
  and timing, never quality. SKIP one-shot lookups and ordinary single-feature
  work with a clear done bar. Not an agent dispatcher, scheduler, quota meter
  or substitute for domain skills. Load companion skills only for the operations
  they govern.
---

# Prokopē — engineering pursuit across discontinuity

A goal must survive changing sessions, models and context windows without changing
what counts as success. **Evidence licenses completion; durable state carries
continuity; an actual actor or mechanism carries resumption.** None substitutes
for the others.

## §0 · Maintain the operating contract

Revision pass: **2026-09-06** — reconciled goal classes, meter/health separation,
acknowledged succession, live-watch versus cold-session wake, named review,
runtime build evidence, and skill/reference/template consistency. This is a
dated review scope, not a claim that every dependency or future version is current.

When using this or a companion skill:

1. Read the actual installed skill and the references its task routing requires.
   Resolve aliases to their canonical source. A cached description is not the body.
2. Compare the clauses that govern the next action with current operator rulings,
   the installed tool's schema and the runtime actually serving it. File age is
   a review signal, not proof either of staleness or correctness.
3. Repair an exhibited contradiction in the same work unit: body, required
   references, templates, relevant README and maintained public translations.
   Do not leave an old imperative in place under a new corrective footnote.
4. If that repair needs new authority or lies outside ownership, stop relying on
   the affected clause; name the mismatch, safe scoped alternative if one exists,
   owner and follow-up. Do not call the skill refreshed until its claimed scope
   has been checked. Critical unknowns can block the affected operation.
5. Validate structure, then exercise a realistic decision that the old guidance
   got wrong. A date bump, keyword scan or parse check is not a behavioral test.

Changes to goal authority, review, pool accounting, session health, wake/succession,
harness capabilities or companion contracts trigger this check. Keep live balances,
PIDs, queues and campaign status in their records, not the skill. Historical
observations remain evidence of an old run, not current prices, limits or guarantees.

## §1 · Name the goal class before choosing machinery

| Class | Success and working surface | Additional discipline |
|---|---|---|
| **A — open constructive research** | A positive domain result; search log, standing blocks, status tip and executable exhibits | Search-pressure package; independent attacks; persisted lens draws for multi-arm research |
| **B — assay or survey** | Answer the bounded questions, including an honest negative or a pre-agreed scope/time-bounded result | Coverage inventory and uncertainty; no pretending a partial survey exhausted an unbounded space |
| **C — ship or instrument** | Deliverable tested and delivered on the intended surface | Exact-head review and proportionate gates; branch/PR plus runtime/deployment evidence can be the tip |
| **D — ordinary multi-session** | The agreed task result | A light checkpoint; no research bureaucracy by default |

A class-A negative attempt can advance the search without completing it.
A class-B negative answer can be the requested result. Do not force kill quotas,
foundation rewrites, three-arm fan-outs or mathematical novelty onto a shipping task.

**Three distinct outcomes:** achieved success; continuable handoff; authorized
pause/stop. Only achieved success means completed. A stop changes lifecycle as
the tracker supports; it does not certify the unmet bar. A handoff may preserve
active or paused work. Never mark completion to escape a budget or context limit.

## §2 · The brief is the law; exhibits carry the verdict

Write one falsifiable true-success sentence and the operation-space it covers.
Name explicit non-goals, authorization boundaries, standing blocks, and who can
change the bar. Iterations, commits, pipelines, accepted reviews and polished
summaries are not themselves completion.

Avoid vacuous bars quantified only over what the agent happens to discover:
pre-name required coverage independently of discoveries, and close it by name.
A valid bounded survey may find nothing; an empty self-selected inventory does not
prove full coverage. A gap note records an unmet obligation, not its resolution.

For implementation, trace **built → reviewed → landed → delivered → observed**.
Name which stages the request requires. A green isolated worktree does not install
dependencies in the user's checkout; a new client does not replace a resident
service; a push receipt does not prove the remote ref or the surface the user reads.
Verify the actual target and loaded build before claiming delivery. Coordinate
disruptive restarts; a documentation task does not authorize one.

At freeze, name the exact head, test exhibits, independent reviewer(s), response
bound and eligible fallback. Meet the project's review count and security bar;
authors do not supply their own independent acceptance. A timeout routes a read,
not an automatic accept. Check the reader's actual intake/readiness, not just a
name on a roster. Transfer an acceptance across a rebase only under the project's
explicit stable-change class and measured patch/base conditions.

When a self-declared success is repeatedly falsified by the operator, stop silently
rewriting the bar: present clause-by-clause evidence and ask the goal owner to rule
on completion authority. Close named coverage gaps before polishing covered areas.
This is a response to an exhibited failure, not a universal human-approval gate.

## §3 · Diagnose three different kinds of pressure

| Axis | Evidence | Response |
|---|---|---|
| **Work quality / research pressure** | Repeated outcome shape, missing adversarial touch, untested load-bearing claims, stale tips | Inspect the cause; repair the seam, change the experiment/engine or arrange an independent read |
| **Session health** | API/auth/rate/context/tool failures, explicit refusal, missing progress; observed separately from liveness | Classify the failure, preserve checkpoint and ownership, use bounded appropriate recovery |
| **Available capacity / spend** | Dated source-backed observations of the billing pool and its limiting windows | Continue, transfer or wait under authorization and unit needs; keep the quality bar unchanged |

Sessions reference a **billing pool**; sessions sharing a subscription do not each
receive its allowance. Tokens/context size are not a subscription percentage.
An elapsed reset time means **reset due** until a fresh reading confirms capacity.
An API key grants access, not a spending allowance: use an explicitly approved cap
and term. Proposed thresholds are scheduling defaults, never reasons to skip a
necessary test or rush a half-finished handoff. Include transfer, validation and
reviewer-repair costs when choosing where work runs. Escalate additional spend
with need, sourced cost, pool, alternatives (including waiting) and recommendation.

Missing telemetry alone is not a prohibition on necessary authorized work. Seek a
fresh reading where available while judging whether to run the gate, transfer or
wait from actual unit needs, known limits and existing authority. Do not invent a
balance, overspend an approved cap, or make a new mandatory meter-reading gate.

A PID or heartbeat alone does not prove useful progress, healthy tools or readiness.
Treat silence as unknown until the relevant evidence discriminates it. Explicit
refusals require scope and authorization assessment; do not retry, obscure context
or route to another model to defeat a safeguard. Eligible independent work can be
reassigned without changing the original review standard.

For class A, read [pressure-health](references/pressure-health.md) when designing
or diagnosing its search package. No recent falsification is a diagnostic, not a
quota requiring invented kills. Persistent dead-basin work needs a changed method,
not an ever-longer log.

### Delivery reserves and protective tightening

Adapted from `NVIDIA/AutoFA` (`70980d4`, Apache-2.0 / CC-BY-4.0):

- **Delivery reserves (`delivery_reserve_seconds`, `delivery_reserve_usd`):** keep explicit wall-clock and spend headroom inside every bounded campaign cap so exploratory or discovery dispatches stop before exhausting the budget, preserving room to run final verification, write checkpoints, and land deliverables cleanly. Refuse new discovery work whenever `remaining <= delivery_reserve` or the observed `next_dispatch_estimate` exceeds `remaining - delivery_reserve`; finalization and delivery may spend inside the reserve up to the hard cap.
- **Protective admission tightening:** when a tighter cap, earlier deadline, or larger reserve (under an unchanged or tighter cap) is queued while a step is in flight, apply the stricter limit immediately to new dispatch admission while the current step drains safely. Cap expansions, reserve shrinkages, or larger reserves paired with a larger cap wait for full boundary commit.
- **Separate "stop monitoring" from "stop campaign":** detaching or pausing a watcher or supervising driver only suspends conversational check-ins and never cancels, pauses, or kills a healthy underlying long-running job. On a generic stop request, clarify whether to run final verification and deliver saved results before terminating, persist the chosen stop intent, and never let a restarted watcher revive stopped work.

## §4 · Continuity and resumption are separate contracts

Read [compactification-survival](references/compactification-survival.md) when
authoring a boundary/handoff protocol or diagnosing a failed re-entry.

**Before a known boundary, write every fact the continuation relies on into the
durable tip or its cited record; unwritten context gives a successor no warrant.**

- **Compaction:** the session may continue. Reload the brief, coherent tips and
  cited evidence; reconcile contradictions before new effects. Do not restart
  merely because a summary exists.
- **Warm pause:** the session remains, possibly with a retained narrow watch.
  A watch only wakes it on the events that the verified route delivers. A declared
  time does not install a timer; a manual resume verb does not schedule itself.
- **Cold succession:** the old session is gone. Someone or an independently living,
  authorized mechanism must launch/admit the next session. A stopped watch cannot
  do it. If no such mechanism is verified, explicitly name manual restart.
  Name a recovery owner only when that responsibility is actually assigned; otherwise
  report the owner as unresolved and request direction, not an assumed operator chore.
- **Context replacement as an experiment:** use when evidence warrants it, not as
  a guaranteed restoration of judgment. Before ending, checkpoint and name who
  launches the successor, on what trigger, with what authority and readiness test.
  If the outgoing bearer must stop before acknowledgement, record the unowned gap
  and accountable recovery owner; do not pretend a baton was received.

A baton names outgoing/incoming identities and generations, current task/fence,
last durable checkpoint, pending effects, intake/cursors, pool and relevant builds.
Use the installed inheritance protocol, including its dry-run where available.
Responsibility transfers on a readiness receipt, not on dispatch. Refuse duplicate
effects and stale ownership after retries or takeover.

Cooperative watch drain is not process liveness: bind requests and acknowledgements
to the particular watch instance, and credit completion only after successful
delivery flush/checkpoint. Never kill a process merely because a stale record names
its PID. No drain or wake behavior is supplied by this document.

## §5 · Minimal durable surfaces

| Surface | What it owns |
|---|---|
| Brief/task | Class, true-success bar, scope, authority, named readers and ordered re-entry paths |
| Current tip | Verified state, standing blocks, exact revisions, ordered next actions and their owners |
| Evidence | Commands with actual exit status, named failures, test/probe artifacts and limits of coverage |
| Research log (class A) | Attempts, engine classes, load-bearing kills, persisted draws and next frontier |
| Capacity/health records | Pool observations, reset freshness, failure class, recovery, pause and actual wake route |

Use existing records instead of making a second ledger for each concept. Read tips
first, then their cited sources; "tips first" never means "trust tips instead of evidence."
Keep related records at an identifiable coherent revision. Several sequential file
writes are not an atomic transaction; detect a partial checkpoint after a crash.
Persist durable facts as they occur, with the repository's commit/push discipline,
not only at planned session end. Unexpected death has no pre-boundary turn.

When surfaces outgrow orientation, freeze the old era as referenced forensics and
open a lean tip that preserves outstanding obligations. Archive volume, not debt.

## §6 · Compose only the skills the operation needs

- **forge-master:** authorized delegation/topology, explicit file ownership and
  independent outputs. This skill never grants dispatch authority. Child context
  inheritance varies by harness; durable artifacts are required either way.
- **sortes:** for new multi-arm research waves after kickoff, use its actual installed
  catalog/draw/trail contract. Store the draw with the wave. After compaction, recover
  a valid in-flight draw from that record; do not redraw or discard unfinished work
  merely because memory changed. Missing provenance stays unknown. A genuinely new
  wave gets a new draw; repeated identical outcome shape calls for a method change.
- **isda:** light telos/substrate/delta checkpoints when useful; full method only on
  its trigger. Judge novelty against the campaign corpus, not an empty context.
- **oeconomia:** delegation and capacity allocation when choices matter; do not copy
  its historical prices or fixed model lineup into a goal brief.
- **regula:** house task/lifecycle records; **agora** for room identity, intake and
  handoff operations; the project's review/integration skill for landing rules.

Resolve companions through the active harness's skill catalog and read their
instructions. Do not paste another harness's tool names, directory layout, prompt
length cap or hook guarantees as if universal. Verify any relied-on capability.
A stale required dependency is §0 work, not an invitation to guess its contract.

## §7 · Author and operate

1. Set class, scope and falsifiable success. Name who owns scope changes and review.
2. Choose only needed surfaces; give an ordered orientation packet and acceptance
   exhibits. For class A add distinct attack paths and kill criteria proportionate
   to the question, not compulsory fan-out counts.
3. Record continuing authority, pool constraints, health escalation and real
   pause/resume mechanism. No mechanism means an explicit unsupported/manual case.
4. Before a known boundary, checkpoint work and pending effects. After any boundary,
   read the packet and verify ownership, tip consistency and runtime prerequisites.
5. Execute the next authorized evidence-producing action. A missing gate remains
   missing until run; a recovered summary cannot turn it green.
6. On a stall, discriminate quality, capacity and session-health causes (§3).
   Choose a bounded repair, handoff or wait. Repeated context replacement without
   changed evidence/method is thrash; do not repeat it as a ritual.
7. Close only on the real bar, including required delivery observation. Otherwise
   leave a truthful continuation or pause with a named trigger and owner.

Use [goal brief](templates/goal-brief.md) and [prompt pointer](templates/goal-prompt-block.md).
The short prompt points to the durable brief; validate it against the actual arming
interface. Do not infer a universal character cap from a past harness observation.

## §8 · Test the doctrine, not just its spelling

Before calling a revision or brief ready, walk realistic cases:

- A class-C fix has zero research kills: run its shipping gates, do not invent a
  research wave or restart.
- The summary says "done" while the tip records a red gate: inspect the named
  failure and leave success unclaimed.
- A coherent in-flight lens draw survives compaction: keep it; new wave, new draw.
- Two sessions share a nearly exhausted pool: one balance, unchanged tests,
  authorized continue/transfer/wait; no auto-refill when the clock passes reset.
- A reviewer is silent or refuses: record the health distinction and route to an
  eligible independent fallback without bypass or reducing the review count.
- A watch is stopped and only a resume timestamp exists: no automatic wake claim.
- A client is current but its service is old: delivery remains unverified until
  the actual serving build/capability is checked; no unilateral disruptive restart.
- A template still instructs the old behavior: the revision is incomplete.

Structural validation and a second reader complement these cases; neither a keyword
match nor another reader's agreement proves an unexercised operational behavior.

The fuller diagnostic catalog is [collapse-catalog](references/collapse-catalog.md).

## Provenance and local composition

House companion links: [[skill://forge-master]], [[skill://sortes]], [[skill://isda]],
[[skill://oeconomia]], [[skill://regula]]. Review/integration here also loads the
actual project discipline (Agora campaigns: concilium). Read
[corpus-infinity-seed](references/corpus-infinity-seed.md) only for historical
provenance; the July research cases are not the current operational contract.
The September reconciliation follows.

This house-local canonical is translated to the independent public mirror at
`projects/prokope` (public orchestration name: fabrica). Mirror general corrections
without house vocabulary, private paths or live state. This pass does not claim to
synchronize sibling houses' independent copies.
