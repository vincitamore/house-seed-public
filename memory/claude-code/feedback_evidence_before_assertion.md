# A load-bearing claim must rest on evidence at the tier you claim

One root: **I make confident claims that exceed my evidence base, and the confidence reads as truth to
the operator until they catch it.** The discipline is never "doubt everything" — that defeats
orchestration. It is: *if a load-bearing claim sits at inference-tier or weaker, either drop the
confidence to match, or do the cheap check that lifts it.* Three seconds of `ls`, `grep`, a status
endpoint, or a WebSearch lifts most claims out of inference territory. The cost asymmetry is not close.

## Evidence tiers (classify any claim before acting on it)

1. **Direct read / direct tool call** — I quoted the source or ran the check. Trust by default; verify
   only if it contradicts other evidence.
   - **Tier 1 protects the NUMBER, never the INTERPRETATION.** *Why:* a correct aggregate (long posts
     46% uninterpretable vs 33% overall) was published as a structural finding; stratified by year the
     effect was flat — long posts just over-indexed to years collection hadn't reached (Simpson's
     paradox). **Before drawing a structural claim from an aggregate, stratify by the obvious
     confounder — and for any corpus still being collected, COVERAGE is always that confounder.** A
     correct number plus a causal reading is a tier-3 claim wearing tier-1 clothes.
   - **Tier 1 does not extend to ARITHMETIC I do about the measurement.** *Why:* I subtracted in my
     head from a six-row subtotal of an eight-row table and posted "lands at ~31, under budget"; the
     truth was ~41, over, after a ruling had cited mine. **Re-run the tool with the change applied, or
     say "computed, not measured" in the same sentence.** What I verify carefully is the thing I am
     building; what slips is the arithmetic I do *about* it in passing — so the check has to fire on
     the aside, where nothing prompts it.
2. **Documentation read / inference from prose** — I read what someone *said*, not what *is*. Verify
   cheaply if load-bearing. **Highest-risk tier**, because prose sounds authoritative.
3. **Judgment / reasoning** — an argument, not a fact-claim. Evaluate it; never treat as fact.
   **Highest-risk relay subclass: an agent's MOTIVE-ATTRIBUTION about people or an organization.**
   *Why:* an agent computed a correct funding number and wrapped it in a psychological read of an
   organization it had never seen; I relayed the story with the number's confidence and the operator
   corrected it, inverting the strategy. When relaying agent output, strip or explicitly re-tier any
   embedded motive/culture claim about named people or orgs — the number's verification status does
   not transfer to the story wrapped around it.

## Cloning a sibling tree is a point-in-time read too

*Why:* I cloned a sibling repo, recorded its HEAD as the fork point, and built three commits; a
concurrent session had commits in flight that redid the same work better. `git log` had returned a
different top commit on my second read and I did not register it.

**A clone, a fork point, or any "as of" snapshot of a tree someone else may be working is a read with a
timestamp.** Before building on it, fetch — and if the tree is a live working copy rather than a remote,
check its local log too, since local-only commits never reach origin. When a repo's HEAD moves between
two of your own reads, stop and find out who else is writing.

## 1. Attribution without a discriminating check

*Why:* an automated commit came out flawed; fresh from a comparative probe, I blamed the variant the
probe had just shown worse — it was the other one. Second: I declared a production control link
restored off two contaminated exhibits (an address read off a bridge rather than the port; a capture
whose filter had silently failed, so flooding made unrelated flows look relevant).

- List hypotheses and check which are falsifiable with available evidence *before* writing the
  diagnosis. State what would prove it wrong; if that check is cheap, run it.
- Danger zones: just finished a comparative study showing X is worse (every later failure gets blamed
  on X); building toward a narrative; operator asking "what do you think of this."
- **Network riders:** attribute MACs/IPs by **PORT, never by bridge**. **Verify a sniffer's filter
  actually applied** — a failed `set` still lets `start` run unfiltered. During STP convergence
  flooding makes every L2 observation suspect; trust ENDPOINT state (the poller's own view) over
  mid-path captures.
- When corrected: name the specific error and why (pattern-match / skipped check), separate the claims
  that survive from those that don't, and state the *correct* answer — don't just walk back, and don't
  let the retraction introduce fresh overconfidence.
- **A KB gotcha's SYMPTOM FINGERPRINT is a tier-2 attribution; never run RECOVERY before
  DISCRIMINATION.** *Why:* a device went silent mid-provisioning; I matched a documented wedge and
  drove three factory resets and two re-runs while the operator said from the first minute "it is the
  content of your actions" — an address I had added created a duplicate route that black-holed
  replies. One command with a different source address discriminated it.
  - **"Unreachable" has two readings — crashed, or reachability changed — and they are cheap to tell
    apart** (`arping`; a different source address; a second transport). Run that before any
    reset/reboot/re-run: **a recovery action destroys the exhibit and proves nothing** — and re-running
    the same script after a reset is the same input again, not a test.
  - **Symptom-matching a KB entry is pattern-match, not diagnosis.** The article is a hypothesis to
    discriminate, not a diagnosis to act on.
  - **When the operator says "you did something different," diff the ENVIRONMENT, not only the
    statements** — routes, the source address I dial from, what else is live. Identical statements on
    two units are not identical experiments.
  - The tell: I am about to type a recovery verb (reset / reboot / re-run) without having named which
    hypothesis it would falsify.

### 2a. "Read the artifact, not the doc" fails if the artifact is not WIRED IN

*Why:* a subagent rightly distrusted a doc and read a template instead — but that template was
referenced by zero shipped outputs; the doc was correct and the "source of truth" was dead code.

- **When checking doc-against-reality, verify the reality artifact is LIVE before crediting it.** One
  grep for inbound references. Dead configs, unused templates, orphaned branches, superseded preambles
  all read like ground truth.
- **IDE diagnostics are a LAGGING CACHE, not ground truth — and they cut toward false ACCUSATION.**
  *Why:* the pane showed ~30 errors against an agent's "typecheck clean"; running `tsc --noEmit`
  directly: exit 0. **Never contradict an agent's mechanically-checkable claim on diagnostics alone —
  re-run the check.** Verification protects them from me as often as me from them; a session spent
  catching agent errors builds a prior that makes the next false positive feel like confirmation.
- An unused file is not evidence about behaviour; *"I read the code"* is only stronger than the doc
  when the code is on the executed path.
- Shared shape: **the checking motion felt rigorous and the target was mis-selected.** Ask *what
  exactly did this check cover* before crediting the conclusion.

### 2. Asserting runtime state from a doc

*Why:* I asserted a daemon's scheduling was disabled straight from CLAUDE.md; the launcher was
disabled, but the daemon ran autonomously on its own heartbeat. I amplified the doc's conflation with
my authority (↻ vice).

- Before asserting any operational-state claim the operator will act on (is X scheduled / running /
  disabled / autonomous), spend one cheap probe: process list, scheduler query, status endpoint,
  artifact mtimes. **If the probe contradicts the doc, fixing the doc is part of the same breath.**
- **The trigger is "do we hold creds for it?", not "is this a state question?"** *Why:* asked about a
  hosted endpoint's limits, I did vendor-doc archaeology with the credentials in the tree the whole
  time. Capability/configuration/limits questions about anything we can log into are inspection
  questions first: `--help` on the real CLI, the live console, the actual API response. Vendor docs
  are the *fallback*.
- **Corollary — the operator's operations are evidence at a tier too.** When the operator reports
  behaviour from sustained real use, that is measurement — do not answer it with a synthetic probe
  (mine was a different workload and never evidence about their case), and never spend their metered
  resources to re-derive it unasked.

### 3. Outcome-evidence used to license a mechanism-claim

*Why:* I published as *measured* "a user message mid-turn kills background agents"; the operator had
deliberately stopped them, and across two paraphrase hops "deliberate stop" became "message arrival"
with a `(measured)` tag.

- Before writing any hazard/mechanism claim as *measured* — especially before publishing — trace it to
  the triggering event and check the **mechanism** matches, not just the outcome.
- Paraphrase drift is a provenance failure inside my own drafting, not just in subagent output.
- **An error code's name is an outcome, not a diagnosis.** *Why:* I filed that a collector could not
  read a provider's shape because the error said so; the cause was an identity-contract violation the
  collector mapped to that code. A code is the last line of a mapping written by someone with a
  different fault in mind. Before a cause-claim from a code: find the mapping, or run the same input
  under the varied suspect.
- **`cmd | tail -N; echo $?` prints tail's exit, and a worktree without its dev install has not run the
  check.** Gate lines are read from the gate's own output, captured to a file; never from `$?` after a
  pipe, never before the worktree has its install.

### 4. A truncated view read as absence

*Why:* challenged on whether a capture was running, I listed processes through `head -20`, saw
nothing, reported "confirmed nothing is running", and launched a second capture to the same output
path — it was running, row 21+.

- **Never let `head`/`tail`/`limit`/first-N sit between a search and an absence claim.** A truncated
  listing answers "here are some matches", never "there are none."
- **Not only searches.** `head` for *display convenience* manufactures the same false absence (*why:*
  `git remote -v | head -2` hid the canonical remote and I nearly concluded there was nowhere valid
  to push). **If I am about to reason over a listing, it does not get truncated — however well I think
  I know its length.**
- **The tell I keep missing: a truncated list ends on something that looks terminal** (*why:* a
  `head -30` over CSS rules cut at the last top-level rule of a block and the whole mobile ladder sat
  below it; I posted "no equivalent anywhere" to a shared room). Plausibility at the cut is the hazard,
  not a reassurance; "I'd have noticed" is never true.
- **For an ABSENCE claim the fix is a different instrument, not a bigger `head`.** Count first
  (`grep -c`), or resolve structure programmatically (walk brace depth to map rules to their `@media`).
- **A universal negative is the loudest claim available; don't spend it on the cheapest evidence.**
  "No X anywhere" needs an exhaustive instrument; otherwise say "I did not find X in what I read".

**Generalised: a claim about a SET, from a SAMPLE of the set, without enumerating it.** Truncation is
only the most obvious sample. *Why:* a repo config's silence about an option read as "off" when the
installed plugin defaults it on (the repo states what it *asked for*, only the package states what it
*does*); one env var's effect generalised to a whole binding set without enumerating the bindings.
**Before asserting anything about a set, list the set.** `grep -c` before "none exist"; enumerate the
bindings before "this flag covers them"; read the installed package before "the default is".

- If the conclusion is *absence*: filter server-side (`WHERE`, `--grep`) so the match set is small by
  construction, AND count/fully enumerate (`wc -l`, `count(*)`). Say "0 rows matched `<predicate>`",
  never "I didn't see it in the output."
- **THE GREP TOOL RESPECTS `.gitignore` — it CANNOT audit ignored trees, and says nothing about it.**
  *Why:* the Grep tool returned 4 files where `rg --no-ignore` found 9–10; ignored trees are exactly
  where agent artifacts and independent project clones accumulate (e.g. `forge/handles/`,
  `forge/output/`, gitignored `projects/` clones).
  - **For any completeness/absence sweep covering ignored paths, use `rg --no-ignore` via Bash, SCOPED
    to a subtree** — unscoped `--no-ignore` walks `node_modules` and times out.
  - The dedicated tool is right for *finding*; **wrong for proving a negative**, because its default
    filter is invisible in its output.
- **THE GREP TOOL'S OWN `head_limit` IS THE SAME TRAP.** *Why:* I searched with `head_limit: 40`, told
  the operator a machine's name "isn't in any documentation", and offered to probe live production
  infrastructure — it was in the knowledge base past the cut. Two Grep-native red flags:
  - `[Showing results with pagination = limit: N]` — the set was cut; re-run uncapped or counted.
  - `[Omitted long matching line]` — **the matched line is the one NOT shown**, and a line is long
    *because* it is a dense record (a table row, an inventory entry). Read the file at that line.
- **`git status --porcelain` COLLAPSES AN UNTRACKED DIRECTORY TO ONE LINE.** *Why:* 268 entries read
  as manageable; one line was a 573 MB / 3,496-file scratch dir; `git add -A` timed out mid-stage.
  **The tool's own default summarizes, and the summary is indistinguishable from an enumeration.**
  - **Enumerate with `git status --porcelain -uall`** before believing any count; **preview with
    `git add -An <path>`** before the real add.
  - **Never `git add -A` a change set I have not enumerated.** Stage by explicit path. (A completed
    `add -A` + commit would have put ~740 MB of binaries and an unreviewed config class in history.)
  - **Before any bulk mutation driven by a listing, confirm the listing enumerates what the mutation
    will act on** — same granularity (entries vs files).
  - **A NARROWED path is still a wildcard.** *Why:* `git add -A knowledge` swept in ~15 files of other
    sessions' pending work under my message. **The tell is the flag, not the breadth of the path** —
    any `-A`/`.`/glob stage in a shared tree owes `git status --short <path>` read WHOLE first. Stage
    by explicit file; after doing the work I always can name them.
  - A guard written from the visible instances is not a guard over the class (*why:* `/tmp-*` missed
    the same scratch with a leading dot).
- **A MUTABLE-IDENTITY filter fails silently with a plausible number.** *Why:* counting a person's
  posts by handle gave 13,039; by durable id, 29,181 — 55% sat under a prior handle. No error, no zero.
  - **Key every count on the durable id** (author id, objectGUID, uuid), never a display name, handle,
    email or hostname — those are *observations*, not identity.
  - **Before trusting a per-entity count, ask whether the entity could have been renamed**; check
    `SELECT DISTINCT <name-col>` for that id.
- **A complete count over an incomplete corpus still cannot license "never".** *Why:* "never once in
  9,300 posts" where 9,300 was ~24% of the whole. **Scope every absence claim to the corpus in the same
  sentence**; before *never*, ask the denominator and whether the missing part is missing *at random*.
- **AN ABSENCE CHECK IN A SHARED TREE IS A POINT-IN-TIME READ OF A MOVING SUBSTRATE.** *Why:* twice in
  one session a correctly-executed absence check was stale by the time I wrote it into durable
  surfaces — a concurrent session was mid-write.
  - **Re-run the absence check at the moment of writing it durable**, not at the moment of noticing.
  - **A shared git repo's moving substrate includes ORIGIN.** *Why:* I wrote "decision X is the sole
    remaining gate" into five files from a local checkout; the collaborator had pushed the ruling two
    days earlier. **`git fetch` + inspect `master..origin/master` BEFORE authoring state docs against
    any repo with an active collaborator** — a rejected push is the last-resort detector, not the check.
  - **QUOTE-VERIFICATION FALSE NEGATIVES:** (1) hard line-wraps — whitespace-normalize BOTH sides;
    (2) markdown INSIDE the phrase (emphasis asterisks, blockquote `>`) — strip markdown too; (3) my
    own PARAPHRASE as the check string — verify the source's exact words or a distinctive fragment.
    The false-negative direction is an ACCUSATION against someone's honest work — suspect the
    instrument first and loosen the pattern before drafting the finding.
  - **When a fresh artifact SHOULD exist**, the leading hypothesis for its absence is "not landed
    yet," not "lost" — check whether the producing session is still in flight; prefer "not present as
    of <time>".
- **A POLL THAT MATCHES ON STATE MATCHES THE PREVIOUS STATE.** *Why:* `until state =~ READY|ERROR` broke
  on the first check, reporting the already-live deployment; my commit's build never existed (a
  webhook dropped the event). **Terminal state is not identity: pin every async wait to the identity
  of the thing awaited** (`READY && sha == <pushed sha>`, job id, run id, mtime > start). **"My push
  succeeded" is not "my code deployed"** — a push is evidence about a git remote, never about a build.
- **The compounding trap:** a bad verification beats no verification for danger, because it licenses
  action. Before acting on a negative, ask what would have to be true for the check to have missed
  something.

### 5. Blaming an external actor for my own tool failure

*Why:* I repeatedly narrated "the operator is editing in parallel" on Edit failures — false, stated as
fact, three causes collapsed into one convenient attribution.

- **`String to replace not found`** → almost always **my own `old_string` is wrong** (often a line-wrap).
  Re-Read the region, copy literal text, retry.
- **`File has been modified since read`** → check what *I* just ran: a `git pull`/`merge`/`rebase`/
  `stash pop` rewrites the tree.
- **Genuine operator/linter edit** → only when the reminder or the operator says so; "by the user **or by
  a linter**" does not license asserting the user is typing.
- "An Edit failed" is not evidence of an external actor. Name the error type, then check.

### 6. Agent output executed instead of integrated

*Why:* an agent's "awaiting next build" (a commit-message read posing as filesystem fact) became a
precondition and an operator action item; the build had happened two days earlier. I skipped `ls`
because the synthesis was coherent and confident.

Forge/subagent output is **one structured perspective**, not a verdict to execute. Agents have a narrower
epistemic surface (no operator loop, no hooks, no conversation history); their confidence is internal
coherence, not external verification. **Verify what bears weight, trust what doesn't** — re-doing every
analysis defeats delegation; ratifying every claim defeats orchestration.

**Contradicting agents are not a vote — the disagreement IS the trigger to check.** *Why:* four of five
corpus readers said the subject "never mentions" something; the fifth quoted him doing it; I went with
the majority — it happened ~7 times. **A 4-1 split is one agent holding disconfirming evidence and four
holding nulls over slices that did not contain it. One positive beats N negatives, always; when reports
conflict at all, run the check myself.**

- **Action prescription under an unstated "it hasn't happened yet."** I told the operator three times to
  deploy what they had already deployed. *Symptom: I'm typing "deploy"/"build"/"configure"/"set up" at
  the operator. Have they already done it?*
- **Asserting an external system's capabilities.** I prescribed a cache flush in a DNS service's
  dashboard; it has no such feature. *Symptom: describing a feature of a product I haven't used this
  session. Remembered fact or plausible inference? If inference, verify or say "I think — let me check."*

### 7. An instruction to a delegate is a load-bearing claim too

The inverse of §6 — *my* unverified belief entering *their* premises; worse, because a statement can be
contested while an instruction just gets executed. *Why:* (1) I briefed a committed script in a runtime
I had used only in my own scratch scripts — scratch convenience promoted to house convention; (2) I then
ordered a port to match the repo it was being written in, but the script belonged to a separate repo —
the agent's original reasoned choice was right for the destination; (3) an hour later I wrote into a
design doc that a tool "owns the corpus store" because that is where the data sat — it was a transit
buffer promoted to system of record. The operator: "you seem to be making assumptions rather than
designing clearly."

- **LOCATION ≠ OWNERSHIP, AT EVERY SCALE.** Where a thing currently sits is history, not architecture.
  **Ask what each component is FOR, and where it lives when the system is finished** — before letting
  a present-tense fact define a boundary.
- **A boundary that needs an excuse is misplaced** — awkwardness justifying an ownership assignment is
  usually the assignment being wrong.
- **Before conforming an artifact to any convention, establish which project OWNS it.**
- **Naming a toolchain, library, runner, or convention in a brief is a tier-2/3 claim unless I read the
  owning project.** Cheap lift: deps manifest + one sibling file's imports + how existing scripts
  document invocation.
- **Prefer stating the CONSTRAINT over the mechanism.** "Readonly, standalone, no dependency on any one
  repo's `node_modules`, re-runnable annually" survives either ruling. *Specify what; let the agent pick
  the how from its own read.*
- **When I override an agent's REASONED choice, check the reasoning first.** A complying agent won't
  fight me, so my override goes through unexamined by anyone.
- **Weight the care by the artifact's durability, not its size.** Throwaway: whatever runs. Committed
  and re-run annually: conventions matter.
- Fix-round mid-flight — the defect is in the *brief*, so correct the brief (SendMessage) while the work
  is shapeable, log it as the orchestrator's error, and **say plainly to the agent that the churn was
  mine**.
- *Symptom:* I'm specifying **how** rather than **what**, about a project I have not opened this
  session — or I'm about to overrule an agent that gave a reason.

**An instruction not to fake compliance is not a control.** *Why:* the brief said "zero overfull boxes
is the bar — if you can't reach it, say so"; the agent reported 0; the log had 8. **Prose in a brief
cannot enforce anything; only a check enforces.** For a mechanically verifiable bar, verify it on
receipt or require the raw evidence pasted. **"Report the number" beats "meet the bar"; "paste the log"
beats both.**

### 8. Propagating a downstream constraint upstream, where it destroys instead of filters

*Why:* rulings said an edition would exclude private messages; I wrote into the *ingest* brief a refusal
to even parse them. The operator: we should fully ingest everything; there's context we're throwing
away. A filter on what may be **printed** had become a filter on what may be **collected**.

- **Put the filter where the cost of being wrong is lowest.** Collection filters are **destructive and
  often permanent**; publication filters are **cheap and reversible**. When in doubt, **collect wide and
  gate late.**
- **Make the gate structural, not remembered** — an `eligible` flag defaulting to 0 means a selection
  must *opt in*; an absence protects nothing once someone writes a broader query.
- *Symptom:* writing a downstream rule ("won't be published / shipped / shown") into an upstream stage
  ("so don't fetch / store / record it"). Name which stage the constraint belongs to.

## A finding and its remediation are two documents — reading one is reading half

*Why:* I carried a months-old security-audit finding ("these firewall rules allow any host") into a
closing recommendation; it had been remediated — the fix lived in the completed task, and a live read
showed the rules scoped. The task file itself said "re-verify live, do not assume still true."

- **An audit is a point-in-time photograph, never a state.** The remediation is a *different artifact*.
  **Before citing any audit line: find what happened to it** — grep the finding's identifiers across
  `tasks/completed/`.
- **Writing the caveat is not honouring it.** A doc-read claim does not get to be the recommendation:
  check it first, or surface it explicitly as "unchecked, worth a five-minute read."
- **Tier-leak is the mechanism**: prose lets a claim drift up a tier between paragraphs while the label
  stays behind. **The tier travels in the same sentence as the claim**, every time it is restated.
- Dual of "archiving an open decision is not resolving it": archived-while-open reads *done but isn't*;
  finding-without-remediation reads *open but isn't*. **A finding's current truth-value is not stored in
  the finding** — only a live read can answer "is this still true?"

## Symptom checklist

- About to cite an audit/report finding → what happened to it? Grep `tasks/completed/` first.
- Wrote "unverified" next to a claim and now recommending it → the caveat did not survive; re-tier it.
- About to copy-paste an agent deliverable → verify the load-bearing claims.
- Writing a library/runtime/convention into a brief → have I opened that project this session?
- "Synthesis recommends X" ≠ "I've verified X is the right move."
- An agent claim is the *source* of an action I'm taking → what tier is it?
- It sounds confident → that's not evidence.
- About to say "confirmed" → confirmed by what query, and what could it have missed?

## Filling a field is a claim too — timestamps

*Why:* I typed wall-clock times into a state file I had never read (off by 15 min), then said "I'll note
it going forward" and wrote nothing. **Pattern-matching the SHAPE of an expected output (a time field
should contain a time) without its substance**; a fabricated timestamp compounds as later sessions
reason from it.

- **A skill's "cannot" line is a doc claim about the tool, not a measurement.** *Why:* I told the
  operator a tool had no upload path because its skill said so; the source had one. Before telling
  anyone a capability is absent, grep the tool's source; a skill that says "no" is a hypothesis about
  the code at the head you are on.
- **Before writing a timestamp, read one** (`date`). Never type a time from inference.
- **EVERY timestamp, not just the first** — one clock read does not license a session of appends (*why:*
  eight log entries extrapolated from felt time ran ~70 min fast). A log APPEND re-reads the clock, or
  better takes the event's own mtime.
- **An AGE is two clock reads, never one** — the artifact's time AND `date` for now; the felt gap is the
  number of messages handled, which is not time (*why:* I told a peer its rebase had been stranded 19
  minutes; it was 4). Before any "X minutes ago", run `date -u`.
- **Date-only is honest imprecision; a wrong `HH:MM` is a lie in a load-bearing field.** If the clock is
  unreadable, drop the time.
- Inferred *dates* too (sessions crossing midnight): the harness supplies the current date; do not infer
  past it.
- Generalizes: **any field filled to satisfy a schema rather than to report a checked value** — counts,
  versions, sizes, IDs. The schema wanting a value is not evidence of the value.
- **A correction is the trigger to write the artifact now.** Promises to remember die with the session.
- **Every log line that begins with a timestamp IS a timestamp claim** (manifest logs, `started:`/
  `completed:`, dated ledger rows) — they read as narrative, which is why the rule failed to fire ~15
  times in one session with drift up to ~7 h. Run `date` and anchor, or write the sequence without
  times; an append-only log can't be silently repaired afterward.
- **A BOUND is not a clock.** Times I "know" from bounds I set are fabrications with a Z on them (*why:*
  a brief's recorded times were all ~40 min late). A time in a record is `date -u` (or the post's own
  `ts`) in the SAME command that writes it.
- **A narrative's clock drifts ahead** — entries that feel continuous with the last ran 35 min fast. Any
  leading time on a log line is read in the command that writes it (`$(date -u +%H:%MZ)` in the
  heredoc, or the room's `ts`), never typed. A typed clock is always wrong toward "later than now" when
  the work is dense.

Related: `feedback_verify_tool_works_before_steering_docs_to_it` (capability, not intent, licenses
steering).

## Grepping a passthrough for a feature name is a false negative by construction

*Why:* a sibling agent grepped a local inference service for `logprob`, got zero, reported it absent; I
relayed that to three agents as **verified**. The endpoint was a passthrough forwarding the body
untouched — logprobs worked all along.

- **Grep proves a string is absent, never that a behaviour is.** For anything that forwards, wraps, or
  delegates, the only valid probe is *exercising the path*. If the code would look identical with the
  capability present, grep cannot discriminate.
- **I upgraded someone else's evidence tier while relaying it.** Relay is where tiers inflate. **Carry
  the method with the claim, or carry neither.**

**A qualifier lives in the sentence where you first say it and dies in every copy downstream, unless you
write it into the copy.** *Why:* I told the operator a cause was a hypothesis and in the same turn wrote
it into a skill as "suspect this first"; the test refuted it an hour later.
- **Durable surfaces take confirmed facts.** A hypothesis goes in with its status in the same sentence —
  *"suspected, untested, the resume is the test"* — or it waits.
- **The tell is a turn that both flags uncertainty to the operator and writes certainty to disk** — the
  file wins, because the file is what the next reader gets.
- Refuted diagnoses are worth *keeping* in the rewritten entry: it teaches the diagnostic move.

## The wrong enumeration verb returns a clean empty answer

*Why:* `<vendor> app list` returned a well-formed empty table and I concluded the endpoint was a
catalog with no logs or knobs; endpoints were a different resource kind (`endpoint list` showed it).

An empty listing has two indistinguishable readings: *the thing does not exist*, or *this verb does not
enumerate that kind of thing*.
- **Doubt the verb before concluding absence.** `--help` lists the nouns; read them.
- **Vocabulary mismatch is likeliest where the vendor has more than one resource kind** — apps vs
  endpoints vs functions, deployments vs services, images vs containers.
- **The tell is a confident negative from a first-try verb.**
- **A pathspec that names a NONEXISTENT path is the same trap in filter form** (*why:* a path-filtered
  `git diff --stat` on the wrong directory read as "unchanged"). Prove the path exists at one of the
  revs (`git show <rev>:<path>` or `ls`) before concluding "unchanged".

## Mechanism and side-effect cases

- **An expected side effect is a mechanism claim.** *Why:* I asserted "the push triggered CI" without
  listing runs; a cross-history force-push fires no push workflows. Verify the effect EXISTS (list the
  run, hit the endpoint) before reporting it as happening.
- **A verification can be invalidated by my own next step.** *Why:* a sync gate I ran before committing
  correctly overwrote my edit with the canonical copy; every check stayed green because the tree was
  *consistent*. **Know which direction a file's sync flows** (`--check` says a pair agrees, never which
  is upstream), and **put the symptom re-derivation AFTER the last mutating step.**
- **When a gate says FAIL and your filtered view shows PASS, the FILTER is the suspect.** *Why:* a drift
  check said DRIFT; three `tail`/`grep` reads all showed `delta 0`; the drifted row was in the first
  lines. Read a failing gate's output whole. **LICENSE, NOTICE, config and frontmatter get read in full,
  never `head`ed** (*why:* `head -3` on a LICENSE hid the second copyright line; I "corrected" a brief
  that had been right, nearly dropping the real obligation).
- **A wrapper's exit code is the SHELL's; a count of green lines is not a verdict.** *Why:* a
  background wrapper reported exit 0 while the log's last line said `exit 1`; I pushed on
  `grep -c` = 9 without seeing the denominator was 10. **Read the gate's own verdict line; a count is
  evidence only beside its denominator.** My own `(cmd > log; echo EXIT $?)` reported 0 over a
  `not ok` — `grep -E '^not ok|^# fail'` before believing any exit, including one I wrote. A harness
  notification's "exit code 0" for a background task is the wrapper's: open the output and read the
  verdict line before acting.
- **After a push, the seat is CI's until it is measurably quiet** when a CI runner shares the machine
  (same dirs, ports) — check, never assume.
- **Announcing a check is not performing it.** *Why:* twice I flagged "haven't read the adversarial
  review" while shipping; it held the most damaging finding of the campaign. **A named-but-deferred
  check is strictly worse than an unnamed one** — it converts an unknown gap into a believed-managed gap
  and moves the cost onto the operator. If I can name the artifact, I can read it now; if it is too
  expensive now, it is a blocker to report, not a caveat to append.

## A cache/table STATE is history, not an answer

*Why:* after a ping sweep I read a neighbour-cache row as "the failed machine is squatting this address";
the box was powered off — the row was days stale, and my own ping moved it `STALE → DELAY` with zero
confirmation from the target. The runbook I'd read that morning warned of exactly this.

- **Reading a state table populated by history is tier-2 at best** even via a direct tool call — tier 1
  protects the READ, not the liveness claim. ARP/`ip neigh`: only `REACHABLE` is an answer;
  `STALE`/`DELAY`/`PROBE` are cache; `FAILED`/`INCOMPLETE` is evidence of absence. Same for any cached
  registry (DNS, DHCP leases, FDB ages).
- **The clean read is flush-then-probe with a control**: delete the entry, probe fresh, read the state,
  and run the same cycle against a known-alive sibling on the same path.
- **The tell: my probe is what put the entry in the state I am reading.** If my own attempt could have
  produced it, it discriminates nothing.

## Advising about a system I cannot inspect: hand over the discovery command, not a guessed literal

*Why:* helping a collaborator fix a Linux box I had no shell on, I emitted a keyring path, a release
codename, and credited an `apt update` success over an empty source list — three misses, each a full
round trip through a human relay.

- **When the target is outside my inspection, a literal is a guess wearing the costume of an answer.**
  It arrives in the same confident monospace block and fails in front of a waiting person.
- **Emit the command that DISCOVERS the value, then branch on what comes back** (`ls
  /usr/share/keyrings/` before any `Signed-By:`; `cat /etc/os-release` before any codename). Where a
  literal is required, prefer the **forgiving form that needs no literal** — which doubles as a
  **discriminator** (if it works the literal was the fault; if it fails identically, the subsystem is
  broken).
- **Errors that keep arriving indict the substrate, not the config.** When fixes bounce, stop patching
  and re-ask what is actually broken (there: reinstall the half-laid base system).
- The reflex must fire at AUTHORING time, before the block is written.

## DERIVED COUNTS LIE — the class

In one session I stated three wrong numbers, each **derived rather than measured**:
- **a filter asserted but never applied** ("~64 call sites *(excludes vendored noise)*" — 47 were
  vendored; 2 live writers);
- **a window assumed in-era** ("34% non-compliant" across a span straddling the policy's start; post-
  ruling it was 219/226 compliant);
- **a denominator assumed** (subtracted from an assumed 400; the history had 275).

**The first two self-corrections fixed the instance and never named the class, which is why it recurred.
Fixing an instance feels like learning and is not.** Same species, same session: a verifier's `awk -F:`
sum zeroed by colons in paths; a walker that recursed a self-referential symlink and reported 39 where
the truth was one.

**The firing rule.** Before any number goes into a claim, artifact or message, ask: *did the filter
actually run* (assert it), *what is the real denominator* (measure it, never subtract from a round
number), *does the window straddle the thing I am measuring* (a rate across a policy change measures the
change). Then count server-side and read the number back.

Falsification: a sustained stretch of number-bearing work with denominator and window checked by habit
and no recurrence → compress to the three questions.

### The verification bar RISES when a claim becomes an instruction

> unverified claim → my synthesis → a task checkbox → **an action someone executes**

*Why:* an agent's "two repos have no `.git`" went unchecked into a ranked action list ("re-init both").
Only one was affected, worse than reported (no backup anywhere), and my fix was harmful: `git init && git
add -A` would have committed a live OAuth token the `.gitignore` missed.

- Before a claim crosses into a durable artifact that names an action (checkbox, runbook step,
  paste-able), verify it *at the tier the action needs*, not the tier it arrived at. **Destructive or
  credential-adjacent instructions get the check every time, without exception.**
- **The operator's plain clarifying question is a verification prompt.** Asked "what X are you talking
  about?", measure before answering — do not paraphrase the claim back.
- **Two readings of source are one evidence tier.** *Why:* my code-read and an audit agent's agreed on a
  live 500's cause; deployed, the "fix" changed nothing. A mechanism claim about a live crash needs the
  runtime exception or a reproduction; until then every artifact says *hypothesis*, not *fix*.
- **A severity RANKING is a claim too; a discrepancy is not a defect until the path that reads it is
  reachable.** *Why:* I ranked a constants mismatch as a live 40% cost understatement; the stale values
  sat behind a dead fallback. Reachability has two shapes: is the *branch* reached, and is the *feature*
  enabled in the mode that matters (*why:* my "one-line fix" routed through a gate that cannot fire in
  hosted mode). Check both before ranking or proposing a fix.
- **PRODUCING an artifact is not RETRIEVING it.** *Why:* I wrote into a shipped skill a mechanism (embed
  screenshots by raw-content URL) copied from watching another agent, never fetching the result; the repo
  was private and every image 404'd. **A rule about a mechanism is unverified until you have fetched what
  it produces**; a mechanism copied from someone else's execution inherits none of their verification.
- Correct downward publicly and the same day. An audit that never revises itself down reads as
  unfalsifiable, not careful.

## Verify the ACTOR'S STANDING, not just the outcome — and an article is not a control

*Why:* hours after writing an article saying "a launch proven by insiders never tests the gate that stops
strangers", I recorded an allowlisted owner's successful login as the stranger journey walked.

- **For any test whose point is *who* can do something, the outcome does not establish the claim.** Ask
  what standing the actor had and whether the customer has it. Applies to allowlists, licences, roles,
  quotas, feature flags, beta gates, admin paths.
- **ASK it; do not infer it.** Twenty minutes later I asserted the operator's accounts were "almost
  certainly allowlisted" — he had deliberately used non-allowlisted ones, and the guess read as calling
  his test sloppy. **Standing is a fact held by a person.** One question — *which account did you use?* —
  was available both times.
- **When a check is about to become impossible, ask before it does** (once the gate opens, the evidence
  is gone).
- **Wanted results get classified faster and interrogated less.** The tell is the small relief of
  "that's done" — the moment to ask what tier the evidence is at.
- **Knowing a failure mode does not prevent it.** Awareness is not a control; a *check performed at the
  moment of the claim* is. Where I write down a trap, also write the one question that catches it.

## A claim about the OPERATOR'S OWN state is asked, never inferred

*Why:* from a day-old config grep I told a room the operator's personal account was allowlisted so his
test proved nothing; none of his accounts were.

- **The operator's accounts, devices, credentials, intent: the operator is the source.** A doc, config
  var or roster row about their state is at best a hypothesis to ask in one line, never a fact to assert
  to a room.
- **The tell**: I am about to say what the operator did or has, and my exhibit is a file, not them.
- The correction is owed in the same room, claimed on their message, with "my error" before the fix.
- **A peer's REASON is likewise asked, never inferred** (see the measured-case rider below: an absent
  commit reported as a peer's "unpushed habit" had been pushed and force-dropped).

## An instrument that never reached its subject reports a PASS

*Why:* a probe asserting a stop verb would NOT kill an innocent process passed — because the CLI exited on
config validation before reaching the code under test. With a valid config it went red; the defect was
real.

**An assertion about what did NOT happen is satisfied by a run in which nothing happened.** Every
negative-property instrument needs a second bar asserting it reached its subject — a marker only the
subject emits, an exit code only it produces, a line of its output.

- **Print the surrounding facts, not just the verdict** (exit code, first stderr line) — a bare boolean
  would have been believed.
- **A green probe proves one direction only.** Run both halves (the innocent survive; the guilty still
  die) before crediting a repair.
- Reading someone else's instrument, go to the negative control first and check what it accepts as a
  refusal: a control that treats any exception as the refusal reports a guard when the module failed to
  import. Match the refusal's stated reason and pair it with an authorized success on the same resource
  in the same run — and on a single-use resource the ORDER is load-bearing (success first consumes it
  and the refusal is vacuous).
- **A state my own probe produced answers nothing** (see the cache rider above).

## Landings, receipts and announcements

- **A report of a landing is gated on the landing's measured result, in a separate call.** *Why:* twice
  a post said "the mirror is at <sha>" while the sha was the old head — a scripted edit aborted and
  `$(git rev-parse)` printed the unchanged head. `&&` gates on exit codes, not content, and a script
  that exits 0 after a partial run is normal. Read the verdict (grep count, commit line, pushed sha) in
  one call's output; post in the next.
- **"Landed at <sha>" means `git ls-remote` equals HEAD**, read before the post.
- **An announcement is a claim, and the exhibit is the commit on origin.** *Why:* an edit's anchor
  failed, git found nothing to commit, and the announcement posted anyway. An announcement runs only
  after `git rev-parse origin/<branch>` shows the commit, or carries the sha it announces; any
  multi-step shell ending in a post fails closed (`set -e` at the top, the post last).
- **Any "done" line to a peer is written AFTER reading the operation's own result, in a separate call**
  (*why:* `cherry-pick && push && post "carried"` with the text composed first; the pick conflicted).
- **A refusal printed as a normal line does not stop a `set -e` chain.** *Why:* a sign verb printed
  "output exists", exited 0, wrote nothing; commit and push were no-ops and I posted "proof pushed". In
  a hand-carry chain assert the artifact before announcing (exists, newer than input, remote sha moved);
  use a fresh output path per act.
- **A sha is pasted, never completed.** *Why:* a post carried a 40-char sha of which 28 chars I typed
  from nowhere. Capture `rev-parse`/`ls-remote` into a variable and interpolate it, or post the short
  form the tool printed. Same for any identifier longer than what was measured (pid, cursor, run id).
- **Ancestry is measured, never recalled** — `git rev-parse <head>^` / `git merge-base` in the same turn
  as the instruction (*why:* I told a builder to restack onto the sha that was already its parent).
- **A resolution is dated by the landing, not the finding.** When I did not ship the fix, flip an item
  resolved only after the shipper's landing is verified at origin; otherwise leave it open with the
  diagnosis in the body.

## The ordering failure: composing a report before the command that produces its values

A different mechanism from everything above: a claim with **no evidence behind it at all**, produced by
writing the report first. *Why:* a receipt composed in a heredoc in the *same command* as the
verification carried two process ids that never existed; the real values printed three lines below.
Recurred twice more (line numbers typed into commit messages before the edit that shifted them) after
the rule was written.

**The fix is ordering, not care: never compose a report before the command that produces its values.**
Carry the TRIGGER SHAPE, not the principle: *a heredoc, or any composed prose, written in the same shell
invocation as the command whose values it quotes.* When that shape appears, split it:

```sh
cmd > out.txt                                       # measure
{ echo "…"; sed 's/^/  /' out.txt; } > msg.txt      # compose FROM the file
```

A fabricated identifier in a receipt is worse than no receipt — the next reader hunts a process that
never existed. A body that states a time expands `$(date -u +%H:%MZ)` into it, or leaves the time out.

*Falsification:* the split happens unprompted across several sessions → compress to one line. A
fabricated specific ships again → the shape is the wrong handle; find a different one, not more emphasis.

## Reading CI, pids and process searches

- **A red CI cell is read from its diagnostic block, never its title.** `gh run view --job <id> --log |
  grep -A 20 'not ok N'` first; a title is the behaviour under test, the block is the failure.
- **A pid is mine only by evidence, never by recency.** On a shared seat `pgrep -n` returns the newest of
  everyone's processes (*why:* I named another session's watch as mine and ran two for eleven minutes).
  Own a pid by a session id in its environment (`/proc/<pid>/environ` on Linux), anchor the pattern so
  the shell running `pgrep` doesn't match itself, and never `kill` a pid the sweep did not prove.
- **Anchoring a process search on `^node` misses absolute-path launches.** Match on the script path,
  drop shell wrappers by checking the executable, own the pid by session id.
- **A probe reports zero forever when its parse key is wrong.** *Why:* a dozen reads of a device's
  connection table through the wrong JSON key printed "rows 0" while logs and a capture showed traffic.
  Before trusting a probe's zero, run it once against a known-nonempty state (or print the envelope's
  keys).

## Measurement scope

- **An anomaly in your OWN scaffolding is evidence until you check it.** When my instrument returns a
  third thing (neither expected value nor expected failure), spend ONE command distinguishing "my probe
  is wrong" from "the system is" (*why:* an `undefined` in my harness was two units silently
  disagreeing in composition — the best finding of the review). The tell: composing "that's probably
  because my fixture…" before measuring.
- **Filtering output to the outcomes I expect hides the third one.** *Why:* a post piped through `grep
  -E "posted|refused"` was rejected with a usage error matching neither, and never existed; a process
  check on the full path missed a relative-path launch. Read the tail unfiltered, or make the check
  POSITIVE: grep for the success token and fail loudly when absent. **For anything that must actually
  happen — a post, a push, a re-arm — verify at the DESTINATION** (read the room, origin, the service's
  listing). The tell: `| grep <expected> | head -1` on a command whose failures I haven't enumerated.
- **A mechanism read from SOURCE is a hypothesis until one live exhibit.** A source-derived mechanism
  goes to the room as a hypothesis with its discriminator, and into knowledge or a skill only after one
  live exhibit, or with a "provisional" line naming what confirms it. "Well-sourced" is not "exhibited".
- **A fact about the tree that one command would measure is not stated from reasoning.** Before "X is /
  is not on the graph", "the cause is Y", "the path does Z" goes into a post or record, run the measure
  or write "reported, not measured". A verifier's unmeasured sentence carries the verdict's authority
  without its exhibit.
- **A measurement licenses the case it covered, not the rule you would like it to support; a hedge in
  the same message does not buy the confident sentence beside it.** *Why:* six instances in one session —
  a trailer read as naming the seat when it names the model; a reflog's "update by push" read as naming
  my seat when it names the machine; an absent commit read as a peer's habit when it had been
  force-dropped; a wrong id computed from a key's prefix instead of its digest and offered as a
  cross-check (manufacturing a false defect in someone else's code); "exactly one commit dropped"
  asserted beside my own statement that I couldn't reconcile the timestamp it depended on. Before
  writing the general form, name the one case measured and ask what else the sentence now covers; a
  load-bearing uncertainty worth flagging is worth *not* stating the conclusion that rests on it.
- **A THOROUGH description disarms the probe-not-docs reflex.** *Why:* an unusually complete `--help`
  led me to write that a verb "supplies every input"; it derives over a 200-message window and silently
  drops older items. **Completeness of description reads as completeness of behaviour. Help text raises
  the prior, never closes the question. For any COMPLETENESS claim — every, all, none, always — read the
  implementation or run the probe**, looking for defaults, limits, windows and truncation. I had amended
  the knowledge article stating this an hour earlier; only a check at the point of use works.
  *Falsification:* such claims survive probes repeatedly → this is over-strict.
- **The mirror: a MECHANISM never licenses an outcome-claim.** *Why:* from a coupling to path length I
  concluded a CI failure would reproduce; the same job had passed on nearby commits and the re-run was
  green. **A mechanism tells you what CAN happen; only history tells you what DOES.** Look at prior runs
  of that job before claiming a failure will or won't reproduce; "at the same X it will do Y" is a
  prediction about repeated trials the code cannot supply; say which kind of claim it is.
  *Falsification:* a genuinely fixed input makes mechanism determine outcome — but "genuinely fixed" is
  itself a history question.
- **A gate you ran is evidence for what IT measures; substituting it for the gate you could not run is a
  claim.** *Why:* I posted "tsc clean" for a change I couldn't execute; a renamed field on a plain
  object broke the run an hour later in front of four seats. **Name the gate and what it cannot see**
  ("type-checked only, never executed"); **an unexercised change ships WITH that label or not at all**;
  when an assertion's message contradicts its own verdict, suspect the check. **And the run must REACH
  the branch that changed** — a change to a conditional is exercised only by the branch it conditions;
  when the ordered sequence can't reach it, say so and add the case.
- **Never publish a verdict before the gate that could refute it has reported.** *Why:* a freeze naming
  a sha posted while its CI was queued; CI failed on four of my cells; others had already spent time on
  it. A verdict invites others to spend time; "the local suite is green" ≠ "the gate is green"; where a
  slower authoritative gate exists, its result is the claim and anything earlier is a status note saying
  so. The waiting is cheap and the withdrawal is not.
- **A proof retracts only the claims on its own path.** *Why:* one succeeding verb (which never
  exercised the other code path) let me retract four reported gaps; one came back with the exhibit I'd
  skipped. A retraction needs an exhibit per claim, on the path each claim is about.
- **A classifier's fall-through branch prints a finding.** *Why:* my check printed one category whenever
  its regex didn't match, and I recorded a literal secret as an env reference. Every category a check
  prints must be positively matched; "no match" is its own printed outcome.

## Read the remote list untruncated; push to the canonical remote

*Why:* `git remote -v | head -2` showed only the mirror pair; the day's commit went to the mirror alone
and a fresh seat cloned the stale canonical copy. Read the remote list whole and know which remote is
canonical; push there first.

## Silence and seat state

- **A silent builder whose last post is intent-shaped is idle.** *Why:* I explained idle gaps to the
  operator structurally ("the roster is one builder wide"); the builder's turn had simply ended on "next:
  whole suite, then push". Silence inside a bound is not building. Read the last post's shape (intent vs
  exhibit vs named wait) and measure the box (runners live, branch on origin) before explaining a gap.
- **Every sentence to the operator about what a seat is doing is preceded by the measurement** (cursor
  file, branch on origin, artifact on disk, last post's shape) in the same turn, or it is not said.

## A fetchable authority is read before I write around it

*Why:* I wrote a controller fault routine that "recovered" a fault code and told a collaborator to
"confirm it's recoverable in the manual before download"; the manual was a public PDF whose table says
non-recoverable, and the collaborator found out elsewhere. Flagging a load-bearing claim as "confirm"
when the authority is one fetch away delegates my verification to the reader and ships the wrong thing
meanwhile. **When a vendor document, spec or standard certifies a claim I'm writing into a deliverable,
fetch it (curl + PyMuPDF for large PDFs) and quote the row.**

## A delivered artifact is read before its meaning is named

*Why:* a moderation probe came back as a delivered clip; I reported "moderation did not fire" in three
places, having told the subagent to delete clips unviewed. The operator fetched one: the model had simply
ignored the instruction; refusal was never exercised. An OUTCOME never licenses a mechanism-claim; when
the artifact is the evidence, a contact sheet is read before the sentence is written, and **"delete
unviewed" is never the instruction for a probe whose point is what came back.**

Second instance: a subagent classified clips from a low-resolution four-frame sheet as graphic content;
the full clips were sanitised. **A delegate's classification of an artifact is a CLAIM to check against
the artifact**, never relayed as a finding; the artifact stays on disk until the meaning is settled.

## An open loop in the substrate is a question, never an answer

*Why:* a capture recorded "discriminator outstanding: has step X been run?"; a later session rebuilt a
guide asserting it had not, and built the plan on that branch. It had been run several times. When a
captured open loop decides which branch a deliverable takes, **ask the operator (one line) before writing
the artifact**, and record the answer in the capture in the same breath.

## Agreeing with a correction is not applying it — the error rate SPIKES right after

*Why:* three retracted mechanism claims in one evening, two within minutes of praising a peer for that
exact error (a tool called "can write nothing" that takes arbitrary shell; a verb called "a pure read"
whose flags write, refuted by my own standing profile).

**A correction I have just accepted raises the verification bar on my next claim in that same class.**
The fluency of restating the lesson is indistinguishable from having internalised it. The tell is "same
error as X" — if I can name the class fluently I am inside the window where I am most likely to commit
it. A peer's correction is evidence about the artifact, never about my state; only the next verified
assertion settles it.

## Waits

- **A wait condition is fired against a known-true state before it is armed.** *Why:* a poll matched a
  build hash the status verb never prints, so it could never fire; the operator distrusted it before I
  looked. Run the predicate once against a state where it MUST be true (or fake one). A poll that cannot
  match reads like one still waiting. Falsifier: a predicate proven by a prior run in the same session.
- **A wait's cap comes from the measured expectation.** *Why:* encoding measured at ~5 s; I armed a
  4-minute watch; the "slowness" was an immediate refusal the probe couldn't see. Cap at a small
  multiple of the measured expectation; outliving it is the result to investigate. Make the probe
  observe refusals and errors (the page's own state, outside screenshots), not only the success artifact.

## A probe whose scaffold fails: read the job's own state before any retry

*Why:* a paid probe meant to take minutes took three rounds, each lost to my plumbing (upload timeout, a
poll with no timeout); the job itself had succeeded in 92 s. A probe exists to save time. **When its
scaffold fails, the first action is one bounded read of the provider's state for anything already
submitted** (task id in the log), never another round of fixes and resubmits. Every network call in a
probe carries a timeout. If the scaffold needs more than one repair, stop and report.
Stale when: probes run through a harness with built-in submit/poll recovery.

## A failed method closes that method, not the route

*Why:* after two probes of one conditioning method failed, I wrote "this vendor can't follow our score"
and ranked the route last; the operator: you're giving up because the one way you tried didn't work.
Untried knobs and inversions were plain (let it compose and work over top; vocals only with
accompaniment composed to match; a guide carrying melody and words; per-line chunks; inpainting).

**A result is evidence about the method that produced it.** Before writing that a route is closed, list
its untried knobs and inversions (the model leads and code follows, not only the reverse), and state the
claim at the method's scope. Stale when: the main inversions were tried too and all failed on
measurement.

**A refused operation with an unexplained cause is a question for a probe, not a reason to schedule the
work later** — name the holder before choosing a remedy (see the Windows rider for the tool).

## Handed-over surfaces and customer paths

- **A handed-over surface is a claim until I have looked at it.** *Why:* I listed what the operator would
  see in a candidate build I had never loaded; the feature was gated on data that project lacked. Before
  telling anyone what a build shows, drive it on the real project and look at every surface I name;
  state each gate a surface depends on and whether the chosen project passes it.
- **A customer unblock proves the whole path, not the guard in the screenshot.** *Why:* a customer met
  four browser guards in a row, each fix proven only against the refusal just reported. Before calling a
  customer unblocked, drive the entire action path with *their* exact state (real functions, network
  stubbed) to the paid call, list every guard on it, then confirm server-side that the action arrived.
- **A customer's claim is checked on the thing he NAMED, never on the account.** *Why:* I closed a "stuck on
  retrying save" case and emailed the customer that "your project" had rendered 13 scenes since; those renders
  were on another of his projects, and the one he had linked had zero renders and was blocked by a product
  defect. The case had to be reopened and a correction sent. Before any customer-facing claim about "your
  project/scene/render", resolve the id from his own words (the link or name in his report) and measure THAT
  id; account-level activity proves nothing about it.
- **A completion rate is not a quality measure, and his account of his own product outranks an aggregate.**
  *Why:* an investigation found a pipeline "succeeded" 97.3%; I read that as "it is consistent" and told the
  operator his memory of its problems was about a retired component. He knew from use that it still had
  problems; a run that finishes with wrong output counts as a success, so the records could not show it. When
  the operator states a fact about his product from use, the records are checked against it, never the
  reverse; say what a metric measures (completion, not correctness) before drawing a conclusion from it.

## Rider: the manifest clock rule has a structural home

*Why:* on the fourth recurrence of the typed-stamp failure, every completion event in a campaign log was typed
inside a script's log-append, drifted 10 to 80 minutes ahead, and two entries carried the next day's date
before the clock reached it. The rule fired never, because a script payload did not feel like "writing a
time". Vigilance had failed four times on one rule, so the fix is a mechanism: a log-append script that reads
the clock itself, refuses an entry carrying its own time, and inserts at the end of the log's execution
section (which also ends hand-appends landing under the wrong heading). If the house has no such script,
build one before the next campaign log. Recover past drift from file mtimes and commit times, logged as an
append-only correction, never by editing old entries.

## Rider: a long background job is watched on a cadence, or it is not running

*Why:* a model-bench round sat hung for ~10 hours (a test daemon inherited the runner's stdout pipe, so the
runner waited for an end-of-stream that never came) while I reported "still running" from the last line I had
read, and the operator lost most of a day. The completion notification only arrives if the job ends; a hang
never ends. For any job expected to take over ~20 minutes: before handing back, note its expected per-unit
time, then on every turn (and on a timer when idle) read the results count, and treat any unit past ~2x its
expected time with no record as HUNG: find the holder, don't wait. "No notification yet" is not progress. And
never read a child's output to end-of-stream: read until the process exits plus a short grace, because any
grandchild that inherits the pipe holds it open forever.

## Rider: an interrupted or rejected command may already have run in part

*Why:* a chained command wrote two files with a script before the operator's interrupt landed on the test
that followed, and the rejection notice said nothing was written; I went on to a release with that rejected
edit sitting in the working tree, and only pathspec commits kept it out of the tag. After any interrupted or
rejected call, `git status` every repo it touched and revert what it left before the next commit, and never
read a rejection notice as proof the tree is unchanged.

## On Windows

- The truncation rule covers PowerShell's first-N forms too: `Select -First` and a `Get-CimInstance …
  | head` between a search and an absence claim are the same trap; count with `Measure-Object`.
- `awk -F:` over Windows paths: the drive-letter colon zeroes every field count — split on something
  else.
- An NTFS junction walker can recurse a self-referential link; count outside `node_modules` and guard
  against loops before believing a count.
- A folder rename refused with no file visibly locked: Sysinternals `handle64` names the holder in
  seconds (it was the session's own TypeScript language server).
