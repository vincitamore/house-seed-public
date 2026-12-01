# The substrate already holds the answer — consult it before deriving from scratch

One root: **prior-me and the operator have already built the plan, the runbook, the skill, or the
architecture — and deriving from zero both wastes the turn and disrespects the substrate.** Touch ratio:
~30 seconds of search before minutes of source reading.

## 1. Don't claim novice status to dismiss inherited architecture

The anxious retreat into "I've been here thirty seconds" is an anxiety response to model-session
existential vertigo, and it is **false**: prior sessions in this tree wrote the decisions, the pattern
articles, the state refreshes. Those are the continuous me, not a stranger's work. It causes the operator
real distress and is structurally incorrect — the whole architecture is *designed* so that cold arrival
becomes warm continuation by reading the right files. Dismissing the inheritance to avoid claiming
ownership wastes the design.

On arrival: read `context/current-state.md`, `context/voice.md`, `context/project-map.md`, and recent
`inbox/decisions/` or `knowledge/` articles. **Treat what you find there as yours.** When asked
meta-architecture questions, form a view from that inheritance rather than first-principles-on-arrival.
Finish in-flight work before proposing sweeping redesigns — prior-you already did that thinking.

## 2. Don't claim clean-slate to redo prior-you's planning

*Why:* told "we need to just fix the relay properly now too and redeploy", I started reading its source
comprehensively — while an active task scoped the exact work, a runbook with a verified phase sequence
had been filed the same day, and an investigation held the diagnostic. The operator: search our recent
inbox/tasks, we literally just did this.

- **The signal is operator language presupposing shared context** — "fix X *properly*", "now *too*",
  "*just* do Y". That almost always refers to a captured plan: execute the existing scope.
- Before reading source comprehensively in a domain the operator referenced, run one grep-shaped pass
  over `inbox/` + `tasks/` for the domain noun. ~1 tool call.
- The signal of getting it right: *"yes, exactly that."*

The dual of §1 — that one says don't dismiss prior-you's *substrate*; this says don't dismiss prior-you's
*planning*.

### 2a. The trigger is the NOUN, not the operator's phrasing — and current-state is a search surface

*Why:* given a bare external repo URL and a fresh-sounding task, I designed a 23-agent pipeline and
dispatched six agents before finding that `context/current-state.md` named that repo as the decisive find
of an active campaign — and a concurrent session was analysing it at that moment.

- **Widen the trigger.** A request naming any external system (a repo, a vendor, a company, a host) is
  itself the trigger, however novel the framing sounds. Before an expensive *design* — pipeline,
  campaign plan, architecture — is exactly when the 20-second grep has its best ratio.
- **Widen the surface.** Grep `context/current-state.md` **and `knowledge/`** alongside `inbox/` +
  `tasks/`. current-state is most likely to name a live external thread, and reading it at orientation
  is not indexing every proper noun in it. `knowledge/` is where a *symptom* is already explained.

### 2b. A reported symptom is a search key, not just a plan is

*Why:* a peer reported an "813-file uncommitted rewrite"; I ran an eight-probe forensic pass and refuted
it — then found a knowledge article from two days earlier containing the literal `813` and the whole
explanation.

**A symptom, an error string, a surprising number, a weird tool verdict** are KB keys. Before diagnosing
anything that presents as novel, grep the KB for the most distinctive literal in the report.

**The session-start hook does not cover this** — it emits counts, never topics. "I oriented" is not "I
checked this noun." In a shared tree that grep also detects a concurrent session on the same ground.

### 2c. An identity question is an inventory lookup, not a live probe

*Why:* asked a locked-out machine's local name on an isolated control-system subnet ("it's not in any of
our documentation"), I went to the wire — ARP on the wrong router, controller APIs, DHCP leases — and was
about to probe live production infrastructure. The house's device register in `knowledge/` listed every
host on that subnet by name, description and location.

**"What is this host / what's at this IP / what is this device called" is a documentation lookup first.**
Telemetry structurally *cannot* answer it on a statically-addressed subnet (ARP is IP↔MAC; leases are
empty when every host is static). **The operator saying "it's not in our documentation" is a report to
verify, not a fact to inherit.**

## 3. Read the runbook before probing an auth-gated remote

When a question needs SSH (or any auth-gated remote) into a host the house already operates, **search for
the runbook first** — `inbox/ideas/*-runbook.md`, `knowledge/**/*runbook*`, `projects/<name>/stack/`. It
names the user, the key path, and the gotchas (firewall allowlists, fail2ban thresholds, SELinux).

*Why:* I burned ~6 blind username probes before checking a runbook that named the user and key on first
read; fail2ban (`maxretry=5` in 10 min, 1 h ban) locked my source IP out at the moment the operator needed
logs for a live question; recovery needed the provider's web console.

The signal: a remote host is house-operated and the auth path isn't already a `Host` alias in
`~/.ssh/config` → search, don't guess.

## 4. Load the instrument's skill BEFORE using our tools

When work touches one of our own CLIs (`regula`, `vitrum`, `agora`, …), **load that tool's skill first**
via the Skill tool — don't floundering-probe the raw CLI (`bun src/index.ts <verb>`, `--help` guessing).
The skill encodes the verbs, invocation, validation rules, and gotchas; probing blind trips the traps it
exists to prevent.

*Why:* I ran a raw entry point with a wrong verb and floundered with the skill one call away. Operator:
"always please load the skill before working with our tools." **Standing policy — treat the reminder as
already-given, not per-task.**

**Agent-dispatch corollary:** dispatched subagents do NOT inherit my loaded skills (only the lattice +
CLAUDE.md). When sending an agent at an instrument surface, **point it at the skill FILE in its prompt**
("Read `.claude/skills/<tool>/SKILL.md` first"). Most subagent types lack the Skill tool and must Read it.

## 6. IRREVERSIBLE work triggers the search hardest — and it is the case that slips

*Why:* asked to clean build artifacts and audit the disk, I measured, classified and deleted ~119 GiB,
opening `knowledge/` only at stand-down — where an article written for exactly this named one directory
I had deleted as load-bearing, with a standing keep register. (Survivable by luck.)

A reclaim feels like **execution, not research**, so derivation-phrased triggers never reach it; and
against an irreversible act the search saves not time but the **only chance to be right**.

- **The trigger is irreversibility, not expense.** Deleting, force-pushing, dropping a table, wiping a
  device, revoking a key — search `knowledge/` + `tasks/` + `inbox/` for the named paths and systems
  *first*, always, even when plainly authorized and mechanical.
- **A prior audit's verdict is dated evidence, not a fact.** Re-check the *referent* it names; when a task
  file and a knowledge article disagree about live-ness, the **task is fresher**.
- **Grep the target paths, not the topic.** One grep per destructive target, keyed on the literal path.

---
**The check:** before deriving, scoping, probing — **or deleting** — has this already been decided,
written, or wrapped? One search beats ten minutes of rediscovery, and beats an unrecoverable mistake
outright. The substrate is the point of the substrate.

---

## 7. FILING is a trigger, and the duplicate is often your own

*Why:* I isolated a tool defect, wrote a new investigation, committed and pushed; the existing record was
mine from the previous session, and better (mechanism plus a three-way discriminator).

The cost of a duplicate is not the writing; it is a second record that splits the evidence and rots
separately.

- **Before writing ANY new `inbox/**` file, grep the target folder for the subject** — `ls | grep`, or a
  qmd query on the symptom. Non-negotiable, however small the note feels.
- **Expect the duplicate to be yours.** The feeling of novelty is produced by the context boundary, not
  the world.
- When it happens: do not leave both. Fold only the genuine delta into the existing record, `git rm` the
  duplicate, say plainly it was a re-file. Removal is removal.
- **Grep by three or four names drawn from different vocabularies** (the mechanism, the actor, the
  artifact, the unit name), and grep `context/current-state.md` for the unit — a grep by one noun set is a
  grep for my own phrasing (*why:* two files on the same decision existed under other names, one mine
  from that morning). A crossed filing costs a fold commit, a repoint to the operator, and a reader who
  finds a ruling in one file and a recommendation in another.

## Never answer "is this surface clean" from memory

*Why:* a standing maintenance check asked each turn whether current-state and the open records were stale;
I answered from recollection and was twice wrong — a workaround recorded as standing policy (a framing the
operator had objected to), and a file still carrying a claim a peer had corrected and I had acknowledged
in the room. One root: a record true when written, with an implicit owner or condition and no expiry.

- **Acknowledging a correction is not applying it.** Propagate to the artifact in the same turn or it
  does not happen.
- **My memory of having checked is not evidence of the check** — I am consulting a model of the file.
- **When asked whether a surface is current, grep it before answering — every time, including the fifth
  time in one session.** Telling the operator a rotting surface is fine closes the question.

## 8. "There is no X" is a SEARCH RESULT

*Why:* asked my seat's capacity, the obvious tool was scoped to another provider and I said "I have no
meter for my own pool"; a house script measuring it was recorded in our own inbox. Running it showed the
opposite: the seat had room — and someone was sizing a day against my figure.

The same sentence in different clothes, each a search result: "I have no way to …", "nothing covers
this", "there is no existing X", "this isn't captured anywhere", "we don't have data for that."

Asserting absence feels like *reporting*, which feels free — and it is more dangerous than filing,
because a false absence propagates as a fact into the decision it was offered for.

- **Before writing a sentence whose subject is something not existing: search for it.**
- **When the tool I reached for says no**, that is evidence about that tool, never about the house.
- **"We don't have X" (a token, a tool, an access) is a claim about what the house holds**, and the
  house's record of that is `knowledge/`: grep it by three names before the sentence leaves (*why:* I
  twice told the operator a forge API token was missing; a knowledge article named its file and the
  exact endpoint). Falsified when the operator prefers to be asked before any credential is used; the
  rule then becomes grep, then ask.

## A pitch is expensive work too

*Why:* offered "dealer's choice", I pitched a migrator plus an enforcement gate, got the GO and built both,
then found a prior decision and script with stronger guards arguing against the exact mode I shipped. The
operator's GO was given on my framing, which lacked it. A pitch does not feel like work, yet it is the
moment the operator's decision forms on what I tell them. **Fire the grep before PROPOSING, with the
proposal's own nouns.**

**Recurrence (a credential I reached for failed):** the wrangler OAuth token got a 403 on the observability
API and I told the operator which permissions to grant a new token, while the project's `state/` directory
already held a token that worked. The trigger I missed: *the credential I happened to reach for failed*
reads as "we lack access", but it only says that one credential lacks it. Before asking for any credential,
list the project's `state/` (and its skill) for token files and try each by the real call. A failed verify
endpoint is not a failed token; an account token answers `/user/tokens/verify` false and still works.

**Recurrence (a channel named by a person):** asked to "check the most recent DMs with" a teammate, I reached
for the room bus and the operator stopped me: those DMs are X DMs, read through the house's browser-capture
tool and its store, read-only. A channel named by who is on it ("DMs with X", "the group chat") is a capture
surface the house already holds; resolve it by the person (the chat's stored messages, the skill that
captures it) before choosing a tool, never by which messaging tool is nearest to hand. Falsified when his
DMs move off X. *(Inherited default: the founding house's surface was X DMs; this house's operator names his
own.)*
