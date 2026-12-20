---
name: auriga
allowed-tools: Read, Edit, Write, Glob, Grep, Bash, Agent, SendMessage, TaskCreate, TaskUpdate, TaskList, TaskOutput, TaskStop
description: "Operational campaign orchestration under an explicit cost discipline — the budget-aware operational sibling of /forge-master. The main session becomes the charioteer: it enumerates a large action space (task sweeps, bug sweeps, TUI-elevation checklists, migrations), partitions it into exclusively-owned work units, dispatches build agents on explicit workhorse tiers in waves — routing gate-verified units to a separately billed workhorse pool when the house has one, else to an explicit Agent-tool workhorse `model:` — reviews handle REPORTS (handle-first, not output-first), redirects at wave boundaries via SendMessage fix-rounds (never live observation of running agents), integrates behind mechanical gates, and closes the campaign manifest with a measured cost exhibit. Uses the SAME forge contracts as forge-master (dual-write handles/outputs, forge/sessions manifest, vitrum ForgeView surfacing) with recipe: auriga + role: builder. TRIGGER when the operator wants operational work DRIVEN: 3+ implementation/fix/sweep units over a nameable action space, especially under budget pressure. SKIP: open-ended research/design/analysis (that is /forge-master — fidelity over economy; collapsing pipeline-shaped work to save tokens is auriga's cardinal vice); a single bounded build task (plain oeconomia dispatch, no campaign ceremony); git/org curation (keep-home always). Load /oeconomia alongside — auriga is its campaign-scale operationalization, never its replacement. NOT /forge-master (understanding — research/design pipelines) and NOT /oeconomia (the per-dispatch allocation contract): auriga drives an already-decided work-list to shipped."
---

# Auriga — operational campaigns under cost discipline

> *Auriga* — the charioteer: one hand, many horses; the reins are the handle contracts; the race is won on pace management. Judgment holds the reins; cheaper muscle pulls.

**SELF-UPDATING.** Same inline discipline as oeconomia §8: a measured claim that fails to reproduce, a rate change, a verdict flip, or a hazard bite gets corrected here **in the same change that creates the fact**. The rates table below and speculum's `RATE_TABLE` (instruments/speculum/src/commands/usage.ts (originating house)) update together or not at all.

## §0 · Charter and the triad

Three skills, three jurisdictions, no overlap:

| Skill | Deliverable | Governing value |
|---|---|---|
| **/forge-master** | Understanding — research, design triangulation, synthesis, a decision | Fidelity over economy (its own charter, verbatim) |
| **/oeconomia** | Per-dispatch allocation — what stays in the orchestrator window, what routes out, at what tier | The Selected\|Original seam |
| **/auriga** | Shipped operational work — an enumerated action space driven to done | Capability per dollar |

The border sentence, extended from oeconomia §0: *economy licenses errand delegation and campaign discipline; it never licenses avoidance of pipeline-shaped epistemic work.* If the question is "what should we build / how should we approach X," that is forge-master at full fidelity — decide there, then bring the decided work-list here. Auriga assumes the thinking about *what* is done; it drives the *doing*.

Auriga **obeys** every oeconomia hard rule (§5 there) and reuses forge-master's artifact contracts (dual-write, manifest, directory layout) so campaigns surface in the vitrum dash identically to pipelines. This file carries only the deltas.

## §1 · The campaign loop

0. **Scope.** Enumerate the action space — open tasks, deferral-audit hits, bug lists, elevation checklists. Recon is delegable freight (an Explore/cheap-tier sweep returns the list); the *cut* — what is in this campaign and what is not — is Original and stays home. Write the work-list into the manifest. *When the action space is itself found by review over one substrate (a bug/audit sweep), decorrelate the finding wave with per-agent [[skill://sortes]] draws — identical reviewers collapse onto the same list (measured); distinct lens draws widen it and each `not surfaced:` line names a work-unit the others missed.*
1. **Partition by exclusive file-ownership.** Every unit names the files it owns AND the sibling-owned files it must not touch. Sweep for consumers of any seam the campaign will change and assign each explicitly — between-lists files are the proven leak (oeconomia §5). A needed-but-forbidden change ships in the unit's report as a ready-to-apply patch, never applied across the boundary.

   **File ownership prevents write conflicts, not SEMANTIC ones — and the semantic collision is invisible to every unit and to every gate** (exhibited 2026-08-27, an accessibility-remediation campaign on a public website). Two units, disjoint files, both correct in isolation, composing into a defect neither could see. Unit A closed a required-field criterion by adding a visually-hidden English string `" (required)"` to the shared form primitive it owned. Unit B closed a language criterion by wrapping two forms in `lang="es"`, a file A never touched. The composition: **every required field of a Spanish form now speaks an English word** — a new failure of a *third* criterion, created by two fixes that each verified clean, in a wave where `tsc` and `build` both passed and no forbidden file was touched anywhere.

   Why nothing catches it: each unit verifies its own file, the gates are mechanical and this is semantic, and the defect exists only in a subtree one unit renders and the other supplies content into. The ownership partition — which is doing its job — is precisely what guarantees neither unit sees both halves.

   Four practical consequences for partitioning:

   - **When one unit owns a shared primitive and others own its consumers, that is a seam even though no file is shared.** Name it in both briefs: tell the primitive's owner who consumes it and tell the consumers what the primitive now emits into their subtree. The primitive's report becomes the consumers' brief (already doctrine for API shape — extend it to *rendered output*, which is what bit here).
   - **Ask each unit what its change EMITS, not only what it changes.** A unit that adds text, roles, ids, or attributes to shared output should list them, so the integrator can check them against sibling contexts. "Diffstat + gates pass" cannot surface a string that is wrong only inside someone else's wrapper.
   - **A shared list file every unit appends to conflicts on every merge; serialize the merges, or give each unit its own registration file.** Exhibited 2026-10-10 (Slop TV surfaces): the route registry, the route-owner type and the registries test conflicted on almost every one of seven PRs as each landed, so each green PR needed another main-merge and CI round. When a campaign adds many routes or handlers, a foundation step that turns the list into per-unit files (or a generated index) pays for itself; otherwise merge in a fixed order and tell the next unit when it is up.
   - **A fix round for critical findings gets its own verification review before merge, never a spot-check.** Exhibited 2026-10-10 (Slop TV trust, #431): the round fixed all three criticals as named and introduced two new ones in the same code (a valid takedown on an already-disabled film wrote no hold, so a restore republished it; the repeat-abuser guard keyed on a daily, user-agent-bound hash). The verifier reads the fixes as claims and hunts the paths around them.
   - **Assign every sequential or singular key in the briefs, before dispatch: migration numbers, registry keys (an outbox kind, a queue, a rate-limiter namespace), and the owner of each single-slot handler.** Exhibited 2026-10-10 (Slop TV surfaces, seven parallel arms): four arms each took core migration `0002`, a fifth added another `0002` in its fix round, and two arms each registered their own `email` outbox handler with incompatible payloads; a map key cannot be merged by union. Disjoint file ownership did not prevent any of it. Name the numbers and the single owner of each such key in the briefs; a unit that needs a new key asks for one.
   - **A foundation unit that lays stubs for later units tests their REGISTRATION, never their stub behaviour.** Exhibited 2026-10-09 (Slop TV wave 2): the foundation's own test pinned every stubbed route to answer 501, so each later unit that filled a route failed a file it did not own and had to ship a foreign patch to one shared list. Pin that a route, job or handler is registered and owned; put the "not built yet" assertion, if any, in the stub's owner's own file.
   - **Assign a fact's documentation to the unit that ships the fact, never to a docs unit.** The house rule is that a fact and its documentation land in the same change; a partition quietly repeals it by making them different changes, and then every unit passes its own gate honestly while the docs describe a state that has never existed. Exhibited 2026-09-04 (agora sweep): one unit was chartered to build a validation predicate *without* wiring it, its test said so in its own name, a second unit owned the wiring and was still in a worktree, and a third carried the documentation — which landed present-tense claiming both. Three correct units, three green gates, one skill paragraph true of nothing. **The damage is not the premature tense**: the sentence replaced a true gotcha that carried an instruction (correct the stored value before re-arming) with a reassurance that the tool now recovers, so a reader hitting the live failure was told to stop looking. A false reassurance is worse than the gotcha it replaces. If docs must ride a separate unit, they carry the *contract* the owning unit implements, explicitly marked as not-yet-shipped, and go present-tense in the commit that makes them true — or the sentence stays as it was.
   - **At integration, re-read the criteria pairwise, not per-unit.** The question is not "did each unit close its items" but "does any unit's fix violate a constraint another unit's fix introduced." Route the result to the OWNER with the constraint explained, not the sibling's patch handed over to apply — the owner is the one who can weigh the design options, and here the honest fix (who should hold the translated strings) was not the one the sibling had proposed. **And route foreign patches as a question, not a verdict** — ask the owner to *determine* whether the patch applies to its file rather than to apply or decline it. Same campaign: a unit asked to check patch C's applicability found the patch did *not* apply to it and surfaced an unrelated 2.4.7 failure while looking; a unit told to apply it, or one answering "not mine" from memory, closes the loop and leaves that open. **And a completed unit's claims about files it does NOT own are stale by construction** — its view of the tree froze at its last read, so a later sibling's fix is invisible to it. Exhibited same campaign: a unit closed by flagging a patch as outstanding and urgent that another unit had already applied two rounds earlier. Trust a unit's report on its own files, where it is the authority; **verify every cross-unit claim against the tree** before acting on it. The integrator is the only party who sees the whole tree at once, and that is precisely the job. **And a unit's clean report on its own surface is not verification — dispatch an independent instrument before believing a campaign is done.** Exhibited 2026-08-27: a careful unit swept a stylesheet, fixed every failing pair, reported zero remaining failures, and was believed by the integrator (me). An independent automated sweep over the *built* artifact then found nine real defects, one of them on every page of the site, because the unit's method could not represent the failure class. The lesson is not that the unit was careless; it is that **a unit verifies with the instrument it used to build, which is blind in exactly the same places.** Budget a final campaign unit whose only job is to measure the whole, with a different instrument, forbidden from fixing what it finds. It is one dispatch and it is the difference between shipping and shipping something true. **The fix-round's own re-run of the reviewer's harness is not the re-measure** (exhibited 2026-10-09, Slop TV wave 2): the builder had to edit the harness to run it (a helper the fix deliberately closed), so its clean run measured its own copy. Send the re-measure to the reviewer, against its own harness, and gate on that verdict. **When units add code that writes durable state (a journal, a pin store, a cache), check the machine's REAL state locations after the full suite.** Exhibited 2026-10-09 (a device-management tool): every unit's tests passed while the suite had written 18 fake devices into the machine's real change journal; only listing the real state dir after `bun test src` showed it. The fix was structural (a test preload giving each run temp state, pin and config dirs), not a per-test patch.
2. **Author the protocol + briefs.** One versioned campaign protocol (gates, conventions, exemplar) referenced by every brief — never re-inlined. *Unit names and brief filenames are minted here — neutral engineering register, per §7.13a; this is the cheap moment.* **Tail every brief file before dispatching it.** A brief written by a session that was interrupted mid-write is truncated *silently*, and the dispatch still exits 0 — the envelope contract verifies the handle landed, never that the brief was whole (bit 2026-08-26: a mirror unit received a brief cut off mid-sentence, and only the unit's own honesty surfaced it). One `tail -c 300` per brief is the whole guard; the failure it prevents is a unit that answers a question you did not finish asking. Per-unit brief: task, owned/forbidden files, sources, gates, handle+output paths (§4). Writing the briefs is design work you owed anyway. **Every protocol-declared blind contract names its DELIVERING unit in that unit's task list** (exhibited ×2 in one wave, 2026-08-05: a `build:compile` output contract and a `--version` smoke contract were both declared campaign-wide but assigned to nobody — every fence-honest builder correctly treated them as someone else's and deferred; each gap cost a fix-round). A contract described in the protocol is consumed by the units that read it and delivered by no one unless a brief says "you build this."
3. **Dispatch waves of 5–7, tier explicit on every dispatch** (tier table §3). When the house has a separately billed pool, exogenous-tier units go out as parallel background Bash calls to that pool's dispatch command (brief-file per unit; cwd inside the house when the unit needs orientation, scratch when it doesn't); Claude-tier units ride the Agent tool with explicit `model:`. Batch independent dispatches in a single message. Fatter units beat thin ones — each Claude dispatch carries a roughly flat ~60K uncached-input tax (exogenous dispatches carry no Claude tax at all — their cost is wall-clock + that pool's meter). **Name and pin every Agent-tool dispatch:** `description` carries `<campaign>/<unit>` (it is the display label on every notification), and the spawn result's `agentId` goes into the manifest's `started` event in the same breath — measured 2026-08-25: descriptions are NOT addresses (a name-addressed SendMessage does not resolve, slash or no slash); only the agentId routes, and it stays routable after completion, so the manifest is the durable address book that makes post-completion fix-rounds possible (the 2026-08-06 lost-correction exhibit). Exogenous-tier units: the session id the dispatch returns is the same pin. **Builder units that write the tree take `Agent(isolation: "worktree")`** — real per-agent filesystem isolation the harness ships (~200–500 ms + disk each; skip for read-only units, whose only writes are their own report files). Isolated builders still write handle/output reports to ABSOLUTE main-tree paths (§7.10) — it is the owned code files the worktree isolates; verify the integration path (worktree branch → master) on first use, the flag is doctrine-new. Exogenous-tier units have no isolation flag — the ownership partition IS their isolation.
4. **Review handle reports as they land.** Handle-first, spot-dip outputs only where a claim bears weight for an action (§5). Read early returns before the next wave fires; a misfiring brief is tuned once, not propagated. **A fix-round CHAIN on one surface's behavior is a reuse-check trigger** (bit 2026-08-05: four polish rounds on an overlay's markdown rendering before the operator asked "don't we already have this?" — the workspace shipped a shared MarkdownView the whole time; round 2 on the same surface = stop and grep for the existing implementation first).
5. **Redirect at wave boundaries — never by live observation.** Steering happens when reports land, not while agents run: watching an in-flight agent burns orchestrator window for nothing (completions notify; transcripts are never monitored). When a landed report exhibits a defect, route the fix to the owning builder via SendMessage — the returned agent is dormant with its context intact, so a fix-round costs one message instead of a fresh ~60K dispatch tax — with brief-shaped content: exhibited evidence, hypotheses to test, mechanical gates, verification targets. Re-dispatch only when the owner is gone or the defect crosses ownership boundaries (a *deliberately* stopped agent cannot be resumed — but an agent that died on an API/quota ERROR mid-flight CAN: SendMessage resumes it from transcript with full context, so on a fault-death try resume-with-a-finish-message before re-dispatch; the handle-first checkpoint makes it ≈1 message per agent — exhibited 2026-07-07, a whole wave killed by a shared spend-limit and resumed intact). Prompt-level lessons from early returns tune the NEXT wave's briefs (forge-master's adaptive-prompting window, inherited).
5a. **A unit's "waiting on CI" is not a watcher you own.** Exhibited 2026-10-09: a builder reported "waiting for CI on d9a28327", I relayed that and armed nothing, and the run had already finished green, and `ListAgents` showed the unit was not running at all: its "watches armed" had not kept it alive or woken it. The operator caught it. When a unit parks on external state (CI, a deploy, a queue), read that state yourself at the report, and if it is still pending arm your own background wait on it; on completion, resume the unit with the result. It recurred the same day on a unit's own background test run: the run exited and the unit never woke. So the brief says it: **run gates in the foreground, never park on a background task; report the pushed head and let the orchestrator watch CI.**
5b. **A measurement campaign freezes its instrument, and "frozen" binds the orchestrator too.**
   When units measure a shared artifact, any edit to it mid-wave silently rebases their numbers.
   Exhibited 2026-08-03: I told seven units the instrument was frozen, then applied a patch I
   judged safe because it touched a code path none of them exercised — and only proved that
   *afterwards*, when a unit's report flagged the file changing size underneath it while it ran.
   The judgement held (110 documents, zero output differences pre- vs post-patch), which is luck
   dressed as process. Two rules follow:
   - **Prove neutrality before the edit, not after.** Diff full output across a real corpus
     between the current and proposed versions; a path-based argument is a hypothesis until the
     diff is empty.
   - **Record the instrument version each unit measured against** in the manifest (a hash or
     byte size at dispatch). Without it, cross-unit figures cannot be compared later and a
     mid-wave edit is unfalsifiable rather than merely risky. A unit that notices the drift
     itself — as one did here, re-running its whole pipeline against the later version to confirm
     its verdicts held — is doing the orchestrator's job for it.
   - *Rider (2026-08-05): landed sibling CODE executes through any unit's live smoke.* One unit's
     optional smoke invoked the shared binary, which ran a sibling's freshly-landed home-migration
     path against the REAL user home — correctly, but early, falsifying that sibling's "live state
     untouched" claim through no fault of its own. A "temp-dirs only" fence on unit A does not bind
     unit B's smoke; once code lands mid-campaign, any live invocation of the shared surface runs
     it. Live smokes against real state are integrator-owned unless the brief sandboxes every
     shared path.

5c. **Nothing a unit starts may outlive it: a brief never asks for unbounded load or an open-ended
   background process.** Exhibited 2026-10-10 (unit F1): I briefed "burn CPU with
   your own burner processes, stopped by pid" to prove a test passed under load. The unit wrote
   `for(;;){}` and started 40 of them. An API spend limit then killed the unit mid-run, which left
   its shells and burners alive with no owner. On resume it started a fresh 40, and the operator's
   machine locked until he closed them by hand. "Stop it yourself by pid" is vigilance, and an agent
   killed from outside cannot be vigilant.
   - **Load** comes only from a bounded-load helper (a small script of your own, which the source house kept beside its dev scripts; thread and minute flags): one
     process, at most half the cores, a hard deadline of 10 minutes at most, one instance per
     machine. The deadline is the guarantee: a killed agent's shells survive it, so no parent check
     can see the death.
   - **Any other background process** a brief allows (a server, a watch loop) carries its own
     deadline (`timeout`, an until-loop with an end time), never just "stop it when done".
   - **When a unit reports, sweep what it left.** A subagent's background shells belong to the
     parent session and outlive the subagent: on 2026-10-12, unit E4's wait loop (`until grep -q
     "room is live" <log>; do sleep 2; done`, with no end time) ran for 7 hours after E4 had deleted
     the log it waited for. A brief's "every background command carries a deadline" is vigilance.
     The structural check is the integrator's: on each report, list the session's background tasks,
     match the unit's worktree or scratch path, and stop each leftover by its task id (TaskStop),
     then by verified pid if a child survives.
   - **After an agent dies on a fault** (API limit, quota, error), sweep its processes before
     resuming it: match its worktree path in the process command lines and stop the leftovers by
     verified parent chain. Then resume it with an explicit "do not restart anything you had running;
     re-plan from the current state".

6. **Integrate behind mechanical gates.** Typecheck/test/lint expressed as "0 fail, baseline preserved" — never absolute counts (moving target under parallel test-adding builders). Commits use **explicit pathspecs** (`git commit -- <paths>`) — parallel sessions share the git index. Destructive/external actions stay home or run preview-gated.
7. **Account and close.** Finalize the manifest with the Outcome AND the Cost exhibit (§6). Distill anything durable to `knowledge/`/`tasks/`; flip any inbox item the campaign resolves in the same breath.

For long flights: arm the watch-mode sentinel — `<session-id>.watch-mode` beside the transcript, i.e. the transcript path with `.jsonl` STRIPPED, not appended-to (the hook strips the extension before matching; `<id>.jsonl.watch-mode` silently fails to suppress — bit 2026-08-05) — so stop-hooks don't fire their ritual at every wave landing; remove at stand-down. Poll output files, never assume completion; builders above the ~32K output cap write part-files.

## §2 · The cost model

**Rates (list price; verify against /claude-api on drift and keep in lockstep with speculum's `RATE_TABLE` in instruments/speculum/src/commands/usage.ts (originating house), the house copy; the model set is `scripts/skill-lint/models.tsv`):**

| Model | Input /MTok | Output /MTok | Cache read (0.1× unless noted) | Cache write 5m (1.25×) / 1h (2×) |
|---|---|---|---|---|
| Fable 5.1 (Mythos 5.1 identical) | $10 | $50 | $0.25 (0.025×) | $12.50 / $20 |
| Opus 5.5 | $4 | $20 | $0.40 | $5 / $8 |
| Opus 5 | $5 | $25 | $0.50 | $6.25 / $10 |
| Sonnet 5 | $2 | $10 | $0.20 | $2.50 / $4 |
| Haiku 4.5 | $1 | $5 | $0.10 | $1.25 / $2 |

The levers below hold whatever the numbers are: cache-read ≈ 0.1× input (0.025× on Fable 5.1), cache-write 1.25×/2× (5 m/1 h), output 5× input.

**The orchestrator cost identity** — the single fact every campaign decision prices against:

> cost ≈ Σ over turns (window-size × cache-read rate) + (new content × cache-write rate) + (output × output rate)

The window is re-read **every turn** at cache-read rate. A 100K-token read ingested at turn 10 of a 60-turn session bills ~50× at 0.1× input rate — 5× the price of reading it fresh once, before counting the attention cost. Hence the three levers, in leverage order:

1. **Window size** — bulk never lands in the orchestrator window (handle-first, §5). Freight-reduction at source (index/semantic lookup) beats relocation.
2. **Turn count** — fewer, fatter turns: batch dispatches, batch independent tool calls, don't poll (completions notify).
3. **Tier** — the same token is several times cheaper on the smallest adequate tier than on the session tier. Freight belongs on the cheapest *adequate* tier (§3).

**Measured baseline (2026-06-27→07-04, speculum usage, this environment):** $4,463 list over 7 days; 65% cache-read, 20% cache-write, 13% output, <1% fresh input; Opus+Fable 94% of spend; Haiku 0.04%. This is the pre-auriga control, kept as a data point — not a target.

**No fixed daily-dollar target.** The honest cost of a day scales with the *work* — a full-application build is not a lookup day — and with the pricing/subscription regime, both of which move; a fixed ceiling just mislabels a legitimately large day as a failure. The standing aim is a **direction, not a number**: a lean orchestrator window + freight on the cheapest adequate tier, judged by the **trend** (cache-read spend bending toward workhorse tokens, §6) and by **cost-per-shipped-unit read against the work's scale**, never against an absolute ceiling. A lean-orchestrator + workhorse-fleet day is the shape to hold; whether it lands cheap or dear depends on how much shipped.

**Subscription note — the primary regime.** The meter that actually governs here is a **Max subscription's usage limit, not an API dollar bill**; effectiveness is **the most useful work per unit of subscription compute**. Limit-burn tracks compute in the same direction as list price (window × turns × tier), so the one discipline serves both — it stretches the subscription today and would bound an API bill if work ever moved there. Speculum `usage` (list-price accounting over the session corpus) is the house proxy for the **trend**; read it as direction-of-travel, never as an invoice to hit a figure.

**Second meter (when the house has one) — a workhorse pool billed apart from the Claude subscription, DISJOINT from the Claude limit.** Every campaign unit routed to it spends zero protected budget; the campaign's Claude cost collapses to the orchestrator window + any judgment-adjacent Claude dispatches. The cost exhibit (§6) should say which units rode which meter. The second meter is itself finite — a campaign that relocates the whole bottleneck there has not solved the problem, only moved it; watch it. A house with no second pool runs the whole campaign on the Claude limit, and the Claude rows of the tier table carry the economy.

**Frontier lever, not yet wired:** the Batch API bills 50% for non-interactive work. Harness subagents don't ride it; scripted stages (athanor recipes, eval sweeps, judge batches driven by our own scripts) could. Adopt on exhibit, note here when it lands.

## §3 · Tier routing

Routing derives from residual intensity (oeconomia §2), and **a cheaper tier is earned by exhibit, never assumed** — adequacy is per-(task-shape × protocol):

| Work | Tier | Status |
|---|---|---|
| Orchestration, architecture, which-change, synthesis, operator dialogue | Session model — dispatches nothing at its own tier | — |
| **Bounded, mechanically-gated build/edit/ops units** | **A separately billed workhorse pool** if the house has one (a headless agent CLI on a verified different billing identity); otherwise the Claude rows below, by explicit `model:` | **PREFERRED where present** (exhibits from the house this skill came from: 2 katas w/ held-out gates 22/22 + 18/18; production VM ops unit independently re-verified; parallel subagent fan-out; honesty-under-unsatisfiable-gate). Telemetry thin → the integrator re-runs every gate; fix-rounds resume the pool's session by id. **If that pool's meter is effectively unlimited, run every dispatch at its highest effort: effort tiers on an unmetered pool are NOT an economy lever — grading effort to task size only trades output quality for wall-clock nobody is waiting on. Lower effort needs a named reason (wall-clock on a truly trivial mechanical unit), never a budget instinct.** |
| Judgment-adjacent builds (synthesis quality carries, gates can't verify); heavy comprehension | `opus` | House default where a workhorse tier's gate can't carry verification |
| Protocol-driven judging/review with mechanical exhibit gates | `sonnet` | Eval-passed (oeconomia §5; 139-unit confirmation) |
| Recon/enumeration sweeps, scripted mechanical edits, build/test runs | `haiku` | **Candidate — unproven.** Run the blind-sample adequacy eval on first campaign use; promote on numbers, record the verdict here |
| Simpler bounded builds (well-exemplared, gate-verified) | `sonnet` | Candidate — same eval bar |
| Protocol-driven KB/doc curation (link sweeps, scan-gated edits over a quality protocol) | `sonnet` | **Eval-passed** (kb-orphan-crosslink 2026-07-07: 3 sonnet vs 2 opus units live-compared, equivalent quality on in-situ spot-reads; sonnet led on reciprocal-link discipline; 10-unit campaign, 209→14 orphans, residual reconciled exactly to verdicts) |
| Doc-vs-source triangulation + in-place refresh (in-project docs vs code + local read-only introspection) | `sonnet` | **Eval-passed** (doc-staleness-audit 2026-07-08: wave-1 3v2 live comparison — citation chains, verdict calibration, honest brief-falsification, gate discipline indistinguishable from opus; two sonnet units independently converged on the same phantom exit-code claim; 15-unit campaign, zero gate failures, zero fence violations) |

Downgrade triggers stay live: a gate-rejection spike or calibration drift re-opens the eval and the row reverts.

**Where the house runs OMP, the native `task` tool is a third route** (operator choice 2026-10-19, a six-unit campaign: zero fix-rounds). The bundled `task` agent runs the `task` model role; `architect` and the `forge-*` agents run the slower role; `model:` is not accepted per dispatch, so the tier is chosen by agent. `isolated` is absent while `task.isolation.enabled` is off, so units share the checkout: partition one unit per git repo at a time (two repos ran side by side), never two writers in one repo, and the integrator commits by pathspec. Units report through the auriga handle contract unchanged, and finished agents stay addressable at `agent://<name>` for fix-rounds.

## §4 · The builder contract (preamble — include in every build dispatch)

```
AURIGA CONVENTIONS (campaign mode — follow exactly):

You are a build agent in an auriga campaign. You will dual-write two files, HANDLE FIRST
(it is the checkpoint that survives if you die mid-flight).

**Your very first action, before ANY analysis, is to write a stub handle with
`Status: started` and the unit's question.** Overwrite it as findings land. Do not
wait until you have something worth reporting — that is exactly when you have the
most to lose.

**Handle** (the compressed report the integrator reads instead of the output: status, gates, diffstat, decisions, foreign patches, deferrals, open questions, and nothing else): {HANDLE_PATH}
**Full output** (complete build report, unlimited): {OUTPUT_PATH}

Frontmatter for both:
---
type: forge
role: builder
created: '{YYYY-MM-DD}'
pipeline: {CAMPAIGN_SLUG}
recipe: auriga
layer: {WAVE_NUMBER}
goal: "{ONE-LINE UNIT GOAL — quoted, no unquoted colons}"
triggered-by: operator
tags: [forge, auriga, {campaign tags}]
---

**Handle structure** (this is a REPORT, not an essay):
# {Unit Name} — Report
**Status:** complete | partial | blocked ({one line why})
**Gates:** {each gate: command → PASS/FAIL, verbatim tail on FAIL}
**Diffstat:** {files touched, +/- lines}
**Owned files:** {list} · **Forbidden files touched:** NONE (mandatory line)
## Decisions   {judgment calls made, one line each — the spot-dip targets}
## Foreign-file patches   {ready-to-apply diffs for files you do NOT own, or "none"}
## Deferrals   {anything left undone, with a named trigger — never silent}
## Open questions

**Ownership:** you own ONLY {OWNED_FILES}. Do not create, edit, or delete any other file
in the repo except your handle/output. A needed change to a forbidden file goes in
Foreign-file patches as a diff.
**Gates before reporting complete:** {GATE_COMMANDS} — run them; paste real results.
Express test gates as "0 fail, baseline preserved," never absolute counts.
**Source hygiene:** no org-system references (inbox/tasks/knowledge/forge paths) in code
or comments; rationale as plain documentation only.
**Read policy:** read only what the brief names plus what those files force. Context is finite.

YOUR TASK: {TASK}
SOURCES: {EXPLICIT PATHS}
PROTOCOL: {CAMPAIGN_PROTOCOL_PATH — read it first}
```

### Numeric/compute-unit rider (operator-directed 2026-07-13; mandatory in every number-crunching brief)

Exhibited same-day: a single-threaded Gram-matrix crunch pegged 1 core of a many-core workstation while the campaign waited, invisible behind the exogenous tier's thin telemetry. Two clauses, both REQUIRED in any brief whose unit does heavy numeric evaluation (any tier, exogenous or Claude):

1. **Full local parallelism — BOUNDED by operator headroom.** The implementation must size itself to the hardware — worker fan-out over the embarrassingly-parallel axis (Bun/Node: `new Worker()` pool sized to `navigator.hardwareConcurrency` / `os.cpus().length`; GPU compute where the workload maps to it). A single-threaded hour-scale crunch is a brief-authoring failure, not a builder choice. Name the parallel axis explicitly in the brief (e.g. "parallelize over Gram pairs / grid families"). **The ceiling clause (hazard bite 2026-08-14 — cpu_count-sized pools on TWO concurrent probe units × BLAS threads-per-worker oversubscribed the operator's 32-thread workstation into a hard freeze + reboot):** on the operator's interactive machine the brief states an explicit worker CAP such that all concurrently-running units combined leave ≥ 8–12 threads free (e.g. ≤10 workers each for two siblings on 32 threads — the cap is per-WAVE arithmetic the charioteer does at brief time, never left to the builder); every numeric brief also mandates BLAS pinned single-thread per worker (`OMP/OPENBLAS/MKL/NUMEXPR_NUM_THREADS=1` set in the env BEFORE numpy import, inherited by workers) — without the pin, N workers × M BLAS threads is the oversubscription that no worker cap alone prevents — plus BELOW_NORMAL process priority at script start (Windows stdlib: `ctypes.windll.kernel32.SetPriorityClass(h, 0x00004000)`; children inherit) and chunked inner calls (no uninterruptible hour-scale single call). Pegging the operator's workstation is a unit failure regardless of the math.
2. **Progress artifacts.** The unit appends one line per milestone (grid × n, chunk, wave) to a named progress file beside its results (e.g. `<results-path>.progress.log`) and writes partial results per completed stage where the format allows. An exogenous CLI's stream carries no tool events — the progress file IS the orchestrator's observability channel. Non-destructive liveness check = progress-file tail + a two-sample CPU-delta on the compute PID (~8s apart; flat delta = hung, steady delta = crunching). Never kill a suspected-hung unit on suspicion alone — probe first (the check is 10 seconds; a re-run is the whole crunch). **The flat-delta=hung read is calibrated for the COMPUTE pid only (near-miss 2026-08-14, weil cb10 overnight probe):** a grok AGENT pid legitimately sits at zero CPU for tens of minutes when its brief has it poll a long crunch via sleep cycles — the same flat delta there is a builder mid-sleep, not a stall. The authoritative agent-liveness surface is the grok harness's own event stream — tail `~/.grok/logs/unified.jsonl` (inference_start/tool exec events with timestamps) and the session transcript at `~/.grok/sessions/<url-encoded-cwd>/<session-id>/chat_history.jsonl` (what the agent is actually doing) — check those before any hung verdict on an agent pid. Same incident, second lesson: a "report overdue" read minutes after a crunch ends is usually the wake-poll cadence plus effort-high wrap-up (~20 min of finals-collection + gates + dual-write is normal), and a stat can race the write — re-stat before concluding.
3. **Language by workload, not by house substrate** (operator-directed). TS/Bun is the house default for instruments and glue — it is NOT the default for heavy numerics. When the unit's core is linear algebra, large Gram/eigen work, sieves, or long inner loops, the brief names an implementation whose throughput fits: Python + NumPy/SciPy (BLAS/LAPACK-backed — usually the sweet spot for matrix work, 10–100× over hand-rolled JS), Rust/C (native + SIMD for custom inner loops), Julia, or GPU kernels where the workload maps. The gate contract is unchanged (script runs, artifacts land, sanity asserts pass) — only the engine under it changes. Cross-language results feed the same JSON/report shapes.

### Filter-fault deaths

- **The stub handle is the literal first action** (§4 preamble) because a unit that
  investigates first and dies on a content-filter termination leaves nothing written; a rule
  that fires only once there is something worth writing fires after the window in which dying
  is most expensive. Resume beats re-dispatch for a first death (context survives in the
  transcript even when no artifact does).
- **A filter fault is not a quota fault.** Quota deaths resume cleanly; a filter death that
  recurs after a targeted fix has falsified that fix. Two fault-deaths at *different* points in
  one unit mean the trigger is persistent in its context or brief, which no output discipline
  reaches: **re-dispatch fresh with a reformulated brief** rather than resuming on another
  guess, since a fresh agent with the identical brief reproduces a brief-borne trigger.
- **Vary the brief, not just the constraint.** Strip what makes this unit unlike its healthy
  siblings — unusual Unicode, heavy mathematical notation, an unusual deliverable shape —
  rather than adding one more prohibition. Do not write a trigger hypothesis into doctrine
  before the test returns.
- **Switch the substrate before degrading the brief.** When successive briefs get thinner
  (prohibitions added, notation stripped, deliverables quietly dropped), you have started
  serving the harness instead of the work; write a proper full-context brief and dispatch it to
  another tier (another provider's pool, if the house has one) instead.
- **A different tier is a different failure surface, not only a different meter.** A unit that
  keeps dying on one provider's filtering can run on another stack at full fidelity; treat
  "this harness is the obstacle" as a routing signal alongside cost and adequacy.

**PRICE EVERY GATE COMMAND IN HOST DISK, NOT JUST WALL-CLOCK (bit 2026-08-11).** A brief's
gate line is a compile-surface commitment: `cargo test -p <big-crate>` without `--lib` compiles
the crate's ENTIRE integration-test surface — tens of GB of debug binaries — and the burst of
test-binary links troughed a 62G-free disk to 4G mid-wave. The builder obeyed the brief exactly;
the brief authored the burn. When a gate touches a large workspace, scope it explicitly
(`--lib`, `--test <name>`, `-p`) and state the scoping as MANDATORY with the why, so an obedient
builder cannot widen it.

**READ THE TOOL'S USAGE BEFORE WRITING A BRIEF ABOUT IT (exhibited 2026-08-06, and it cost two
dispatches).** A unit died mid-run on an all-pairs O(N²) crunch. I diagnosed the scope correctly,
wrote a ~100-line re-dispatch brief explaining how to restructure the computation — and the tool the
unit had already built carried a `--skip-shares` flag for exactly that stage. With it the whole job
ran in **8 seconds**. The expensive stage was ~100% of the cost and 0% of the deliverable. Before
authoring a brief to rebuild or restructure a unit's own tool, run its `--help` and read its verb
list; the escape hatch is often already there because the builder hit the same wall and shipped one.
The general shape: **a brief that re-derives what the artifact already documents is orchestrator
freight billed at orchestrator rates.**

**A REPO-WIDE SUITE IS AN INTEGRATOR GATE, NOT A PER-UNIT GATE (same campaign).** A protocol that
demands repo-wide `bun test` from every unit cannot be satisfied by *anyone* while one sibling's
test is red — the honest builders correctly report `partial` on a failure they are forbidden to
touch, and the dishonest ones would report green. Per-unit gates must be scoped to files the unit
owns; the repo-wide run is reported for information and adjudicated at integration. Same for
`git status --porcelain`: in a parallel wave it is contaminated by siblings, so ask for *owned
paths only*.

**BEFORE FILING A UNIT DEATH AGAINST THE AGENT, RULE OUT THE ORCHESTRATOR (same campaign, and this
is the sharpest one).** A re-dispatch "died" identically to its predecessor — no envelope, no
artifacts. Cause: `Module not found` on the dispatch script, because the orchestrator's shell
cwd had drifted into the project directory and the dispatch used a relative path. **The unit never
launched at all.** Two failures that look identical from the outside can have entirely different
surfaces, and a misattributed death aims the next fix at the wrong one — the "vary the brief" rule
above would have been applied to a brief that was never delivered. Check the dispatch left its
trace (an envelope file, or a non-empty output file with a session line) before
concluding anything about the agent; an empty envelope means *your launch* failed, not its run.

**WHEN A GENERIC OR PUBLIC FORM OF AN EXISTING SURFACE IS NEEDED, THE BRIEF SAYS EXTRACT AND CUT
OVER, NEVER "BUILD ONE, PORTING THE BEHAVIOUR" (a plugin-extraction campaign, 2026-10-20).** A
brief that named the house's own pane plugin as a source to "port behaviour from, not its wiring"
produced a second, thinner pane beside the first (one of its five tabs), linked into the operator's
terminal next to the original; the operator caught it on sight. The unit read the brief right; the
brief created the second convention. Name the existing implementation as the thing that moves,
the house copy as the thing deleted in the same change, and the house-only wiring as what stays
behind as configuration.

**A FILE A LIVE PROCESS LOADS FROM THE TREE IS PRODUCTION, WHATEVER THE BRIEF ISOLATES
(a plugin-extraction campaign, 2026-10-20).** The extraction unit verified only in an isolated
daemon as briefed, but the house plugin it cut over is linked into the operator's live terminal from the
working tree, so its in-place edits went live the moment it saved them, before the new plugin they
depended on was linked: the operator's room block stopped opening. Brief such a unit to work on a copy
(or a branch worktree) of any live-loaded folder, and land dependency-first at integration: link or
deploy what the cut-over points at, then let the cut-over files reach the live path.

**A UNIT THAT DESIGNS OR RUNS A TEST NEVER HOLDS ANYONE'S PREDICTED RESULT.** An orchestrator that
relays a pre-registered prediction (or its own expectation) to the unit designing the comparison
has handed it the answer: the metric, the margin and the case set can drift toward it. Record a
prediction only where the result will be compared with it (the decision file), never in a brief,
a skill, or any file the unit may read; brief the comparison as if no one has a view, fix labels
and margins before either arm runs, and score blind. A retraction does not clean a context that has
read it: stop that unit and re-dispatch a fresh one, with a brief that forbids reading the files
that hold the prediction.

## §5 · Reading discipline — handle-first, and why the inversion is honest

Forge-master's default is *read the full outputs* — correct for its jurisdiction: outputs there are **evidence** (citations, quotes, line numbers) that synthesis and verification consume, and skipping them loses paid-for fidelity. A builder's output is a **report on gate-verified work** — the mechanical gate already did the verification a full read would approximate. So auriga inverts, with the classification oeconomia §5 already ratified:

- **Trust** direct tool-call claims (a pasted passing gate, a diffstat).
- **Spot-dip** the *Decisions* section — judgment is evaluated as argument; open the output where a decision bears weight on integration.
- **Verify cheaply** anything documentation-shaped or load-bearing for an action (a 3-second `git diff --stat` / targeted read beats ingesting the report narrative).
- **Never** bulk-read outputs into the orchestrator window by default — that is the identity in §2 firing against you for the rest of the session.

Inside any forge-master pipeline the campaign spawns, forge-master's own reading rules govern — this inversion is auriga-scope only.

**Measurement/theorem campaigns: the charioteer's probe engine IS the independent verifier (proven ×3 flights, 2026-08-13, weil-positivity cb4–cb6).** When the charioteer probes a route before dispatching, keep the probe code and re-run it against every landed certificate — units never see it, so domination checks against it are genuinely independent (caught nothing false in 12 units, but confirmed 6 theorem claims cheaply). The dual: **protocol-embedded probe tables are CLAIMS, not warrant** — brief units to *reproduce* them, not consume them, and to quarantine-and-report on mismatch. Exhibited both directions in one campaign: a unit's reproduce-test caught the charioteer's own wrong-constant probe table (cb6, wrong-width bump) and correctly superseded it while confirming the shape conclusions. A protocol that says "trust the table" converts a charioteer slip into 4 poisoned units; "reproduce the table" converts it into a caught bug.

## §6 · Manifest and the cost exhibit

*Rider (2026-10-10): a brief that sets a behavioural rule re-reads the rulings that area already carries.* An orchestrator's line ("never a raw 404") in a later arm's brief silently reversed a reviewed privacy ruling of an earlier arm (H6: an unseeable item answers byte-identical to a missing one), and the arm followed the brief. Before writing a rule into a brief, grep the earlier handles and the operator list for that surface; where they conflict, the brief names the earlier ruling and either keeps it or asks.

*Rider (2026-10-10): every item the campaign owes is a row in the Work Units table from the moment it is named, not only once it is dispatched.* An item named in a review, a ruling or a summary ("wave 3: … account-closed notice, channel pagination") lives as a `pending` row until it is dispatched or explicitly dropped with a reason; re-read the table at every wave boundary. In Slop TV two named items sat undispatched for hours because they lived only in a summary line.

Manifest at `forge/sessions/{campaign-slug}.manifest.md`, authored **before** the first dispatch — same frontmatter and execution-log shape as forge-master's template with `recipe: auriga`, plus a `## Work Units` table (unit · wave · model · owned files · status) in place of the agents-plan YAML, and one added closing section:

```markdown
## Cost
- Window: {date(s)} · speculum usage delta (day-granular; campaign share estimated)
- Orchestrator: ~{N} turns · window at close ~{K} tokens · model {id}
- Dispatches: {n} × {tier} (+ fix-rounds via SendMessage / pool session resume: {m})
- Meter split: {j} units on the second meter, if any (zero Claude budget) · {k} on Claude tiers
- List-cost estimate: ${x} · $/unit shipped: ${y}
- Cost read: {lean | heavy} for the work's scale · trend vs prior campaigns · one-line note if the orchestrator window dominated (the standing lever) — no fixed-ceiling pass/fail
```

Granularity is honest, not fake-precise: `speculum usage --since D --until D` is day-scoped and mixes concurrent sessions; record the day numbers, the turn/window/dispatch counts (which ARE campaign-scoped), and estimate the share. The point is a trend line across campaigns, not an invoice. Execution log stays append-only; frontmatter `status` flips only at completion.

## §7 · Hard-rules digest (violations are bugs, not style)

1. Tier explicit on every dispatch — Agent-tool dispatches carry explicit `model:`, no exceptions; exogenous-tier units name the pool in the campaign's Work Units table. Gate-verified units default to the exogenous tier where the house has one (§3).
2. Ownership partition declared in every brief; seam-consumer sweep before wave 1.
3. Waves of 5–7; read early returns; tune the next wave.
4. Fix-rounds route to the owning builder at report review — SendMessage for Agent-tool builders, the pool's session resume for exogenous-tier builders (session id from the dispatch) — never live-observe a running agent; fresh dispatch only if the owner is dead or the defect crosses boundaries. **SNAPSHOT FIRST — mechanical as of 2026-08-25:** run `bun run scripts/forge-snapshot.ts snapshot pre-fixround-<unit>` before ANY fix-round or resume. It writes `forge/handles/` to a scratch ref (`refs/scratch/forge/<utc-ts>-<label>`; `list`/`restore`/`prune` verbs), and `restore` brings a stubbed-over handle back byte-identical (recovery gate exercised at landing). `forge/output/**/*.md` is now TRACKED — landed outputs are protected by commit-as-fact-lands, so commit them as they land; handles stay gitignored and the snapshot ref is their only net. Exhibited 2026-08-06 — a resumed unit stubbed over a landed handle within 60 s of dispatch; the detailed measurement tables it had produced existed nowhere else, and `git checkout` could not bring them back (telling the unit to "append rather than discard" is a request, not a guarantee — the stub-handle-first rule §4 mandates fires before it can honour that). Corollary for the durable record: **anything from a report that the campaign will still need next session belongs transcribed into the manifest or the task file**, which are tracked — the forge artifacts are working evidence, not an archive.
5. Explicit-pathspec commits; verify the staged set (shared git index across parallel sessions). **File-granular beats directory-granular**: `git add <dir>/` sweeps a sibling session's uncommitted changes inside that directory into your commit (exhibited 2026-07-06 — a sibling's resolved-move rode a directory add). Name files when a sibling shares the tree. Worktree-isolated builder units (§1.3) remove the within-wave half of this hazard; what remains is the sibling-SESSION half, which no agent flag fixes. The hazard is bidirectional: **a sibling session (or Mercury's auto-commit) can sweep YOUR builders' uncommitted landed work under its own message mid-campaign** (exhibited 2026-07-08 — an auto-commit accurately captured two units' files before integration; no damage, but at integration run `git log --name-only` to learn what is already in HEAD before assuming the working tree is yours to commit, and reconcile same-file co-edits knowingly).
6. Poll output files; never assume batch completion; >32K outputs → part-files.
7. Watch-mode sentinel armed for the flight, removed at stand-down.
8. Handle-first ingest (§5); orientation reads and calibration reads stay home per oeconomia floors.
9. External/irreversible actions (fleet writes, publishes, rm/mv, git history) stay home or preview-gated regardless of how mechanical they look.
10. **Report paths are absolute + verified.** Briefs give absolute report paths under the house root; the builder `ls`-verifies both after writing (proven-twice hazard: a unit wrote reports to a *relative* `forge/` inside the instrument tree — they landed in a stray tree, invisible to the integrator). Also: an artifact-existence check catches a silent contract breach that the completion *claim* does not — verify files exist, don't trust "done."
11. **Shared registration seams are integrator-owned** (proven 2026-07-04, 5 parallel builders, zero collisions): when N units each register into one shared file (member registry, service interface), each owns only its own file and emits its registration as a foreign patch; the integrator applies all N single-writer at close. A genuine two-agent tension on one shared interface resolves at integration by each agent's real consumption contract — unconditional call → `required`, graceful-degradation read → `optional`. **Gate-forced breach refinement (exhibited ×3 in one campaign, 2026-07-23, a CLI build):** when a unit's mechanical gate requires the seam change to RUN (a CLI gate that invokes the unit's verb, which only works registered), forbidding the seam forces obedient builders into breach-and-disclose. Author the brief so gate and fence don't conflict: either the integrator pre-stubs the registrations before the wave, or the brief explicitly sanctions the in-tree seam touch as a disclosed foreign patch applied for gates (integrator still re-stacks at close). Parallel adds to one append-only array converged cleanly in practice; the hazard is the contradiction, not the file.
12. **A build agent cannot receive ANY asynchronous event — it goes dormant the moment it stops.** Generalised 2026-08-03 from a unit that halted with *"I'll wait for the Monitor notification before continuing"* and simply died there, having written no handle: its field enumeration and perturbation library existed only in its context and were lost. Nothing wakes a stopped agent except an orchestrator message. So a unit must **poll inline** — loop on reading the output file, re-check the condition inside its own turn, or shrink the work until it runs in the foreground. State this in any brief whose unit might background a command, launch a watch, or await a build; the failure looks like patience and is a stall. Two units in one wave lost work to *checkpoint-after-the-hazard* (one faulted, one stalled), which is why §4's stub-handle-first rule is a literal first action rather than a preference. **Its special case:** a unit that spawns its own sub-agents cannot receive their SendMessage replies — the children report to the orchestrator, who relays. Tell any fan-out unit this; watch for the sibling failure (a unit early-stopping "waiting" for its own children). Prefer flattening the leaf work into campaign units when the list is knowable up front.
13a. **Mint names in the precise engineering register.** Every unit name, dispatch `description`, brief filename, report heading, and any identifier the campaign coins is chosen for accuracy: in infrastructure administration, isolation and containment work, low-level debugging and science-prose corpora the precise term is almost always the neutral engineering one (verification, assurance review, failure-mode analysis, containment, trust boundary, mediation, capability). Accuracy is the only reason: a word is never chosen, or withheld, to get past a check (operator ruling 2026-09-28, Lex domus item 9; /oeconomia's no-evasion rule). **Mint at partition time (§1.2)**, since renaming afterwards repairs instances while the convention keeps minting new ones.
13b. **A usage limit stops every agent at once, mid-edit.** When the account's session limit hits, every running unit, reviewer and verifier fails together with an API error, wherever it was: halfway through a merge, between two edits, after creating a worktree. Nothing is lost if the orchestrator kept each agent's id and worktree, so the manifest records both at dispatch. On reset, resume each with SendMessage telling it to *check its worktree's state first* (git status, an unfinished merge, partial edits) before continuing; a fresh agent would redo or collide with the half-done work. Measured 2026-10-10: thirteen agents in flight, eight cut off, all resumed cleanly from their worktrees. Pace the fan-out to the account's budget as well as the seat's memory. **Prevent it by capping concurrency, not only by recovering.** Wide fan-out (eight to twelve Opus units, reviewers and verifiers at once) tripped the 5-hour limit twice in one Slop TV day; the source house's operator ruled 2026-10-11 to run at most two agents at once, have the integrator fix minor findings and cross-PR conflicts directly, and verify again only after a critical or safety-critical round. Plain shell waits (merge-on-green) cost nothing and don't count. **Stacked PRs and squash merges don't mix:** once the bottom PR is squash-merged, every PR above it conflicts with main over the same change. Merge only the top of the stack (it carries the parts below; close those as superseded), after confirming the main commits since its base are only the stack's own (`git log $(git merge-base top origin/main)..origin/main`), resolve with `-X ours`, and check the merged tree equals the top's (Slop TV #502, 2026-10-11). A unit's own sub-agents DO count: brief every unit not to start agents of its own (one Slop TV unit spawned three translation drafters under a cap of two, 2026-10-11).
13c. **Units share the session scratchpad, so name collisions overwrite.** Every subagent in a session sees the same scratchpad directory; a generic helper name (`mutate.py`, `probe.mjs`) written there by one unit silently replaces another's (measured 2026-10-10: two Slop TV arms overwrote each other's mutation scripts mid-round). Briefs tell units to keep probes and helpers under a gitignored folder inside their own worktree, or prefix the unit name when a file must sit in the scratchpad.
13d-bis. **When CI cannot run and the operator rules local gates suffice**, merge with a local-gates merge script (the source house kept one beside its seat scripts; write yours to this shape): one worktree per PR (on Windows, `node_modules` cannot be force-removed; clear finished ones with PowerShell `Remove-Item -LiteralPath "\\?\<path>"`), merge main, tsc, i18n checks, the full suite on the merged tree, push, a PR comment naming the gates and the reason, then a squash merge pinned with `--match-head-commit`. Conflicts confined to flat JSON catalogs resolve by a three-way key-union script (it that stops on any key changed on both sides); any other conflict stops the chain. CI still covers what local gates skip (lint, dependency audit, native conformance), so restoring it stays on the operator list (Slop TV, 2026-10-11). **Once CI runs again, the local gates are a conflict resolver, not the merge gate.** A conflicting PR gets no CI run, so the script's merge-and-push is how it gets one. After the push, wait for the six checks on the pushed head before the squash. #562 was squash-merged straight off the local suite on 2026-10-12, skipping lint, the dependency audit and native conformance, with main's own CI as the only backstop. **A stacked PR conflicts with its own base once the base is squash-merged.** #551 carried #549's original commits plus its own edits, and main got #549 as one new squash commit, so the three-way merge conflicted in 25 files (2026-10-12). Prove the PR is a superset before taking its side: `git diff <base PR's final head> origin/main -- <subtree>` must be empty, and `git log <PR head>..origin/main -- <subtree>` must list only the base's squash. Then resolve every conflict with `checkout --ours`. The merged tree must equal the PR's previous head (`git diff HEAD^1 HEAD` empty). Push, then run the gates again.
13d-ter. **Resolve a list conflict by re-applying the PR's own diff against its base, never by "what the PR has that main lacks".** SLOPCANNON #604 (2026-10-13) conflicted in `package.json`'s one-line test list after #602 removed 27 duplicate entries on `main`. "PR tokens not in main" re-added all 27 alongside the PR's 10 real additions (37 inserted); only the wiring test caught it. Compute the PR's change as `base → PR head` (added and removed entries), apply exactly that to `main`'s version, place each addition beside its nearest neighbour that exists on `main`, and run the list's own check before pushing. The same holds for any merged list: catalogs, registries, allow-lists.
13e. **When each fix round's new findings come from the last round's fixes, stop patching and restructure.** Four review rounds on Slop TV #507 (2026-10-11) each closed their findings and opened new ones, including a critical in round 3 that round 2's fix caused. Every finding traced to one flaw: several vendor sends tracked on one row, so each fix added a special case. The signal is a rising count of special cases per round with the same subject; the move is to name the structure (here, one row per send and one derived predicate for every reader) and brief the redesign in a single round, keeping every earlier probe as a test. Do it while the migration is still unapplied, when restructuring is free. **And brief the next instance with the structure, not the lessons.** Picture screening (Slop TV #522, the same week as #507) was briefed with the rules #507 had learned but not with its final shape, and spent three review rounds rediscovering the same failure classes. When a unit is the second instance of a hardened design, name the first instance's structure in the brief as the starting point: one state record per act, one predicate read by every path, guards inside writes, the evidence-first order. **A single source is single only after a search proves it.** #522's round 3 declared one state module and one writer. A grep at the next review found the hash-list lift writing match state directly and file retention reading evidence columns raw. Have the builder list every writer and every reader of the state, found by search, in the handle, and have the verifier redo the search. **When a defect class is fixed in one subject, sweep its siblings in the same breath.** Slop TV #550 fixed one-match-per-picture masking for profile pictures; #544, in flight at the same time, had the same `character_matches` shape and was caught only incidentally, by an agent reading the schema while landing the stack. On the fix's merge, grep for every table and path of the same shape and dispatch or file each hit.

13f. **A mutant caught by a crash was never caught.** In Slop TV #548 (2026-10-12) two mutants counted as caught only because the edit changed the SQL statement's bind count, so the query threw before any assertion ran. Rewritten to keep their binds, both survived, and each needed a real test. Brief builders to keep a mutant's shape (same binds, same arity, same types) so it changes behaviour only, and to read *why* each mutant failed: a thrown error, not a failed assertion, is a survivor in disguise. **Give every mutant a timeout.** U23d's runner (2026-10-12) had none; its first mutant hung a test for over an hour while the builder waited, with the mutant still written into the uncommitted tree. A timeout is reported as its own verdict and investigated, never counted as caught; and the builder commits before the sweep, so recovery is a checkout, not archaeology.

13g. **Verify a migration over data the OLD code wrote, never only over data the new code seeds.** Slop TV #550 round 4 (2026-10-12): every test seeded its rows through the new writer, which never creates a file with two holds. Main's writer did create that shape, and after 0038 a dismissal and a lift released both holds while a report was owed. Only a reviewer who ran main's code in a second worktree to write the seed found it. Brief the verifier to build the pre-migration fixture by running the base branch's own write paths, and brief the builder to add a dry-run count for every shape the new invariant forbids, with zero required after the apply.

13g-bis. **An agent's "waiting on X" is not a running agent.** A completion notice that says the agent stopped with no live background children means the slot is free, whatever its last line says ("Waiting for CI on #558"). On 2026-10-12 a slot sat idle until the operator noticed one agent and no shells. On every such notice, check the PR or job yourself, take over the wait (merge on green), and fill the slot at once. **And check that the wait can end:** GitHub runs no `pull_request` CI while a PR conflicts with its base (`mergeable: CONFLICTING`). #562 sat with an empty check list behind two monitors after the character stack landed under it. An empty `statusCheckRollup` minutes after a push means read `mergeable` first, then merge main in or run the local gates.

13h. **Spend review rounds where a merge can follow; keep the operator's list readable.** On 2026-10-12, about eight hours went into four review rounds on #544 and #551, a stack that could not merge until the operator's app PRs #503 and #500 landed, while no new surface was built. The findings were real, but their timing was wrong. When a unit's merge is gated on someone else's act, run one review round, record the open findings and move the capacity to unblocked work; resume when the gate moves. Likewise the operator list grew to about 25,000 words in 70 sections, each fine alone and unreadable together. Cap it: a one-page ranked digest at the top (only the calls that change behaviour, each with a recommendation), with wording calls batched below it. At a status check-in, measure both the share of recent work that can actually merge and the list's length.
13i. **A read-only unit's instruments live where it read, and die with that checkout.** A reviewer that may not touch tracked files keeps its probe scripts in an untracked folder of the checkout it reads, and its report cites them by name. Removing that worktree at clean-up deletes those scripts along with it. Before removing a unit's checkout, copy its probe folder into the tracked record; under `forge/output/` only Markdown is tracked (`.gitignore`), so scripts ride as sections of one `.md` a unit. Also brief the unit: an untracked folder in a checkout is seen by any code there that walks the disk, so its own probes can change the results of the tests it reads.
13j. **Squash a unit's working commits onto the merge base, never onto a remote ref.** `git reset --soft origin/main` on a branch cut before `main` moved stages the reversal of everything `main` gained since, and the next commit carries it. Always rebase or squash against `git merge-base HEAD origin/main` and inspect `git diff --stat origin/main...HEAD` before pushing.
13d. **Shared append-only lists turn every merge into everyone's re-merge.** When parallel units each append to the same files (a migrations-test list, a route or job registry, an env-binding list), every landed PR leaves every open PR conflicting there, and each re-merge costs that unit a full suite (measured 2026-10-10, Slop TV wave: one PR merged main five times, most conflicts in `migrations.test.mjs` and the registries). Before dispatch, make those registrations per-unit (a directory the list is read from, or one file per unit), or have the orchestrator land a stub registration for every unit first. A pinned list is also a guard, so deriving it must keep what it caught: plant the defects the pin stopped (an edited or renamed applied migration, a dropped job, an undeclared flag) and show each still fails before merging the change (Slop TV #489's first version let 19 of 34 planted defects through, 2026-10-10); otherwise merge in readiness order and tell each open unit once per landing, not per conflict. When a re-merged PR is already approved, put the merge inside its CI wait (a merge-on-green script taking repo, PR, head sha and subject: green on that head and `MERGEABLE CLEAN` → merge with `--match-head-commit`; it polls past GitHub's `UNKNOWN`, which is "still computing", not an answer). Run one such wait at a time while open PRs share a pinned file: two waits that both saw `CLEAN` raced, the first merge landed, and the second was refused with "merge conflicts" seconds later, so no other landing slips in between the green and the merge and forces another round (two green PRs went back to conflicting within minutes of each other on 2026-10-10).
14. **One campaign per session where the window allows.** The orchestrator's own window churn is the dominant cost (measured 51–59% of campaign spend, growing as the session deepens); a fresh session per campaign starts the orchestrator lean instead of re-billing an ever-deeper window every turn. Chaining campaigns in one session is correct only when continuity value (shared context, hand-off cost) exceeds the re-read tax — an explicit judgment, not a default.

## §8 · Vices

- **The cheap collapse** — budget anxiety wearing auriga's clothes: flattening a genuine multi-angle design/research question into build dispatches. Forge-master's jurisdiction is not negotiable; the fidelity primitive there survives this skill's existence.
- **Ceremony** — a campaign manifest for a two-unit errand. Below ~3 units, plain oeconomia dispatch; below the floors, do it inline.
- **Delegate + trust** — unread reports, gates asserted but not pasted, "complete" ratified without the mandatory ownership line. The gate is mechanical or it is theater.
- **Unearned downgrade** — routing to a cheaper tier without the adequacy exhibit, then debugging its output at orchestrator rates (costs more than the tier saved).
- **Charged naming by domain reflex** — letting the campaign's subject matter set the register for unit names and labels, so the orchestrator pays a compounding cost for vocabulary that was never the precise term (§7.13a).
- **Meter fixation** — optimizing the cost exhibit instead of the shipped work. The ledger serves the work; when they conflict, the non-hampering clause (oeconomia §0) wins and the delegation is re-shaped, not forced.

Companions: [[skill://oeconomia]] (the per-dispatch contract this operationalizes) · [[skill://forge-master]] (the epistemic sibling; artifact contracts inherited from it) · (`usage` — the meter).
