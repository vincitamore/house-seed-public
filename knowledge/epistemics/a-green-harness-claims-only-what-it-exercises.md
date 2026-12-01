---
type: knowledge
created: 2026-08-11
updated: 2026-09-07
tags: [epistemics, verification, testing, coverage, harness, acceptance, validity]
---

# A green harness claims only what it exercises

The dual of [[a-capability-measured-through-a-harness-measures-the-harness-too]]:
that article is about negative results misattributed to the component; this one
is about positive results silently scoped to the harness. "All gates green" is
a claim about the intersection of the system's behavior with the harness's
exercised surface — and the exercised surface is the part chosen casually,
usually long ago, by whoever wrote the first version of the harness.

The trap is not weak assertions. Every assertion can be sharp, adversarial,
and honestly reported while whole interaction axes go unexercised — and a
defect on an unexercised axis passes every gate by construction, not by luck.

## Two exhibits from one afternoon (amore iris dash, 2026-08-11)

- **Modality hole.** Two E2E harnesses drove a TUI through dozens of keyboard
  steps with sharp frame asserts. A refactor moved the canvas geometry into a
  different coordinate space; every mouse path (click, hover, drag, wheel)
  went dead. Three consecutive fix-rounds passed all gates — the harnesses
  never sent a mouse event. The operator found it in his first minute.
- **Scale hole.** The harness seed was 58 synthetic sessions. The real corpus
  was 1,733 nodes and 1,372 edges. Link-flood, per-cell glyph contests, and
  class-burying defects *cannot occur* at 58 nodes — the gates were not weak
  against the density class, they were blind to it by construction.

## Naming one gap closes the others in the reader's mind

The exhibits above are about a scope nobody stated. This one is worse, because the scope *was*
stated — carefully, and by someone trying not to overclaim.

Accepting a service change from a Windows seat (2026-09-05), I ran the full suite at the exact head
— 282 pass, 0 fail — and attached an explicit caveat: the POSIX crash-reclaim path is excluded on
`win32` and never executes here, so no green count from this seat covers it. That was true, and I
thought it discharged the honesty obligation.

A second reviewer then found a **Windows-only** defect: the named-pipe endpoint hashes the account
id into its name while the descriptor file does not, so two accounts on one root start two live
services sharing one `service.json` — the first left running and unreachable, holding writer
authority nobody can address. I reproduced it on my own platform in one script. The 282 tests were
all green because not one of them starts two services on one root.

> **Enumerating what a verdict covers does not stop it implying more.** Naming one gap makes every
> unnamed area read as examined — most of all by its author, who now feels careful.

The mechanism is conversational rather than technical. A caveat is read as *the* exception, so
"POSIX is unrun" is heard as "Windows is done", when what was actually true is "Windows ran a suite
that never touched this axis". A suite passing on a platform is not an audit of that platform.

Two consequences worth keeping:

- **State the axis, not the platform.** "Unrun on POSIX" invites the wrong inference; "identity and
  multi-account startup were not examined on any platform" does not, and is the sentence that would
  have exposed the hole.
- **The opposite error costs too, and looks like rigour.** Hours later I declared a verdict stable
  only over "documentation-only" bases — a phrase I reached for because it sounded safe, not because
  I had measured it. The honest class was much wider: the two changes lived in subsystems that do
  not import each other and share only an untouched module, which took two greps to establish. A
  scope narrower than the truth spends other people's time on re-verification rounds while
  presenting as care, and it is harder to challenge than an over-broad one precisely because it errs
  toward caution. **Name the scope you measured, in both directions** — the failure is not breadth
  or narrowness, it is asserting a boundary you did not check.
- **The variable was the axis, not the seat.** My first account of this said the finder had no
  Windows machine and caught it by reading source. That was an inference I published as fact, and
  the finder corrected it: they ran the same platform I did. Both of us executed; one of us started
  two services on one root. So the difference was never capability or platform — it was **which axis
  each reviewer chose to exercise**, which is the same substitution the section is about, made by
  the person writing the section. Reaching for a platform explanation is the reflex to distrust.
- **A third error: the right boundary at the wrong resolution.** Not too broad, not too narrow —
  correct and useless. I declared a verdict stable over "bases not touching `src/native-*.mjs` or
  `package.json`". The file was genuinely load-bearing, but only two fields in it were: an `engines`
  floor and the dependency set. A base adding one `scripts` entry then fell outside a class it could
  not possibly affect, and the integrator had to stop and ask before merging. Naming the file was
  the easy thing; naming the fields was the true thing, and cost one clause.
  **The asymmetry is why this persists:** a coarse scope is free to write and expensive to consume.
  The author spends a moment; every consumer afterwards spends a stall, a question, or a needless
  re-verification. So the discipline cannot rest on the author noticing the cost, because the author
  never pays it. The mechanical form: **whenever a scope names a container — a file, a directory, a
  subsystem — ask whether the whole container is load-bearing, and if not, name the parts.**
- **But sometimes it really is the seat, and the two gaps want different remedies.** Later the same
  day the inverse appeared: reviewing a POSIX socket-recovery change from a Windows seat, the suite
  reported 319 tests and 310 passing with **nine skips against a baseline of two** — the seven new
  ones being every property the change existed to establish (the filesystem-identity key, the
  symlink-substitution guard, the Darwin path bound, the reclaim authority). There the limit was not
  which axis I chose; those paths cannot execute on that machine at all. So when a coverage gap
  appears, the question that decides what to do about it is: **can I close this by testing
  differently, or does it need a different seat?** An axis gap is mine to fix and cheap. A capability
  gap is not mine to fix at any price, and the honest move is to name it and let a reviewer who has
  the platform carry that leg. Conflating them wastes effort in one direction and manufactures false
  confidence in the other.

## The fixture builder is the boundary of what a suite can discover

The sections above ask what a harness exercises. There is a cheaper place to read the answer, and it
is not the assertions: **the helper that constructs the test doubles fixes the set of behaviours the
whole file is capable of exercising, however many cases are written against it.**

Exhibited accepting agora PR #31 (2026-09-05). Its custody suite is thorough about release: it
asserts `releases === 1` on the success path, on four separate corruption modes, and on cancellation
during acquisition. Every one of those tests calls one helper to build the owner handle:

```js
function pinned(readable, metadata, release) {
  const closed = readable.closed ? Promise.resolve() : new Promise(resolve => readable.once('close', () => resolve(undefined)));
  return { info: metadata, readable, closed, release };
}
```

`closed` is a *disposal join*, and a disposal can fail -- but this helper can only ever produce a
promise that RESOLVES. So no test in that file, present or future, could exercise a rejecting join
while it used the helper. The production code's `finally` awaited it bare, threw on rejection, and
skipped `release()`; the object leaked and a fully verified transfer was reported to the caller as a
failure. The suite was not wrong anywhere. It was *bounded*, and the bound lived in six lines nobody
reads during review because they contain no assertions.

The tell that the branch was reachable was in the production code itself: it already carried
`void object.closed.catch(() => {})` to suppress an unhandled rejection. **The author had
anticipated the rejection at one site and not at the other, and the fixture factory made the gap
invisible to the tests.**

So when reviewing a suite for what it cannot say:

> **Read the fixture builders before the assertions, and ask what values they are incapable of
> producing.** A test file's reachable state space is the image of its constructors, not the number
> of its cases. Thoroughness within that image reads exactly like coverage and is not.

The same question generalises past promises: a factory that always returns success codes, always
well-formed records, always hosts under one domain, always streams that end. Each is a silent axis
along which the suite has nothing to report — and because the cases *around* it are dense, the
absence is read as completeness. Where the axis is load-bearing, the fix is to make the builder able
to produce the hostile value, not merely to add one more case beside it: the second closes an
instance, the first reopens an axis.

## Every defect has two repairs, and only one of them shows in a green run

When a gate catches something, there are two separate things to fix: **the instance**, and **the
gate's ability to catch that class again**. The first is visible -- the red turns green. The second
is invisible, produces no signal either way, and is therefore the one that gets dropped.

Three instances in one afternoon (agora, 2026-09-05), which is what makes it a shape rather than an
anecdote:

- A custody suite could not construct a rejecting disposal join. Fixing the bug alone would have left
  the branch unreachable; the builder also made the fixture able to build one.
- An upload guard admitted lookalike hosts. Fixing the regex alone would have left the suite unable
  to express `evilslack.com`; the builder also added those cases.
- A bun-only CI job caught code assuming `node` on PATH. The code was hardened to use `execPath` --
  and, separately, `setup-node` was added to that job to make an install step work. The hardening
  removes today's offender. The added step removes the job's ability to catch the next one, in any
  package, by anyone.

The third is the dangerous member because **the change that disables the detector is the same change
that makes the gate green**. Nothing looks wrong. The job runs, the badge passes, the package is
still named in the workflow, and the property it existed for is gone.

> **A fix and a detector are repaired by different changes, and a green run confirms only the fix.**
> After any defect a gate catches, ask separately: what stops this instance, and what would still
> catch the next one? If the second answer is "the same thing that just went green", it has not been
> checked.

**The migration form of this.** The same asymmetry governs moving a gate to different infrastructure
-- a self-hosted runner, a new image, a cheaper tier:

> **When a gate moves, the property to re-verify is its capacity to go RED, not its ability to go
> green.** A migrated gate that passes proves the migration ran. Only a migrated gate that still
> catches a known defect proves the migration preserved the gate.

That test is usually cheap: reintroduce a defect the gate previously caught, on a throwaway branch,
and confirm it still fails. Where the answer is knowable by construction -- the tool is now on the
PATH, so the lookup that used to fail will resolve -- the argument settles it and the run is waste.
The point is to answer the question, not to perform the ritual.

**Why it survives review.** A reviewer reads the diff for what it breaks. Adding a setup step breaks
nothing, is locally justified, and is usually required by something real. The loss is not in the
diff; it is in the *absence* the job used to have, which no line records and no test asserts. The
only reliable catch is knowing what each gate is for and reading changes to it against that purpose
rather than against its output.

## "Gates green" is ambiguous between the local suite and CI, and the ambiguity flatters

A builder reports a head as **gates green**. The suite ran, `tsc` exited 0, both were read bare
rather than through a pipe, and the report is accurate about what was measured. CI had failed the
same head.

Nothing here is a lie, and that is the point: the phrase covers two different gates and the reader
supplies the stronger one. **A local run is cheap, early, repeatable and yours; CI is the run that
actually gates the landing and the one nobody can reproduce from memory afterwards.** Reporting the
first in the vocabulary of the second passes every honesty check the reporter can apply to himself.

The asymmetry is what makes it worth a rule rather than care:

- A local green **cannot** substitute for CI — different platform matrix, different filesystem
  semantics, a clean checkout, no local caches or stray state.
- A CI green **does** subsume the local one for the purposes of landing, so there is never a reason
  to report the weaker gate in ambiguous words when the stronger one is pending.

**So name the gate in the sentence.** "Local suite 1064/1060, tsc 0; CI in flight" costs four words
and cannot be misread. "Gates green" invites the reader to assume the gate that matters.

Measured, 2026-09-08: two successive heads were reported green on the local suite while a
`windows-latest` leg had failed, and the correction came from the reporter himself, unprompted,
against his own earlier posts. Worth recording that the self-correction is the more useful half —
a campaign that surfaces this class quickly is healthier than one whose reports are never wrong,
because the second kind usually means nobody is checking.

## Operating rules

1. **State the boundary when handing over.** "Accepted" must name the axes
   the gates exercised — and, when known, the ones they did not ("keyboard
   paths verified; mouse untested; seed is toy-scale"). A bounded claim lets
   the reviewer aim at the uncovered part instead of re-proving the covered
   one.
2. **When a change alters a shared substrate, ask what else consumes it.**
   The coordinate-space refactor was reviewed on the draw side only; the
   mouse handlers consumed the same geometry and no gate would ever say so.
   The reviewer's question — not the harness — is the only guard on axes the
   harness lacks.
3. **Close holes mechanically, in the same round as the defect.** The fix for
   the dead clicks shipped WITH a synthetic-click assert (a dead click can no
   longer pass on row presence); the fix for the density class shipped WITH a
   real-scale fixture. A hole closed by "we'll look harder next time" is
   still open.
4. **Fixture scale is part of the claim.** A harness seeded at toy scale
   verifies toy scale. When the production corpus is orders of magnitude
   larger, either the fixture approximates production shape or the handover
   states the scale boundary explicitly (rule 1).

The vigilance form of this rule does not survive contact with long campaigns;
the structural form does: every defect an out-of-band reviewer catches names a
missing harness axis, and the fix is not accepted until the axis is in the
harness.

## The instrument that exits before reaching its subject reports a pass

The sharpest form of this rule turns on the instrument itself, and it is easy to
miss because the failure wears the costume of a result.

A probe was written to show that a supervisor's stop verb would kill a process it
had not verified. It spawned a harmless process of its own, wrote a stale
descriptor naming that pid, ran the verb, and asserted the process was still
alive afterwards. It reported a pass. The process was alive -- because the CLI
had exited on config validation several stack frames before it reached the
function under test. The subject was never executed, nothing was killed, and the
instrument read that as evidence of good behaviour. On the second attempt, with a
valid config, the same probe went red immediately and the defect was real.

> **An assertion about what did NOT happen is satisfied by a run in which nothing
> happened. Every negative-property instrument therefore needs a second bar
> asserting it reached its subject at all** -- a line of expected output, an exit
> code that only the subject produces, a marker the code under test emits. Without
> it, the strongest-looking result an instrument can print is also what it prints
> when it did nothing.

Two riders learned in the same hours:

**Print the surrounding facts, not just the verdict.** The false pass was caught
only because each observation carried the exit code and the first line of stderr.
A boolean would have been believed. An observation that names what it saw costs
nothing and is the difference between noticing and certifying.

**Positive properties have the mirror hazard, so both halves must run.** The fix
for that same defect made the probe green -- but a stop verb that had simply
stopped killing anything would also make it green. The probe proves the innocent
survive; only the suite's live start-stop walk proves the guilty still die. One
instrument answers one direction, and a repair is verified when both directions
are exercised, not when the interesting one flips.

The generalisation for reviewing other people's instruments: read the negative
control before anything else, and check what it accepts as a refusal. A control
that treats any exception as the refusal it hoped for reports a guard when the
module failed to import. Matching the refusal's stated REASON, and pairing it
with an authorized success on the same resource in the same run, is what makes a
refusal observation mean anything -- and the ORDER of that pair can be
load-bearing: on a single-use resource, running the authorized success first
consumes it, so the refusal that follows is vacuous and looks identical.

## When your instrument goes quiet, suspect your fixture before their fix

The mirror of the rule above, and it arrives disguised as a finding.

Having reported three defects in another seat's surface and had them fixed, I re-ran my probe against
the corrected head and it reported nothing at all — not merely the defect gone, but the legitimate
case gone too. That reads as an over-correction, and the finding almost wrote itself. It was my
fixture. The repaired code resolved a published face's channel from the face POLICY, and my
synthetic archive had face records with no policy behind them, so there was no channel to match and
the correct answer was to stamp nothing. Reading their diff before posting was the only thing between
me and a false accusation of a fix I had asked for.

> **A probe falling silent is not evidence about the subject until you have shown the probe still
> has something to measure.** The silence has two causes — the behaviour stopped, or the input
> stopped being representative — and they are indistinguishable from the output alone.

The asymmetry that makes this worth a rule: a fix necessarily changes what the code requires of its
input, so the moment after a fix lands is exactly when a synthetic fixture is most likely to have
gone stale, and also exactly when the reviewer is most primed to read silence as regression. The
cheap discipline is to read the diff before reporting against it, and to ask what the new code
demands that the old one did not.

Note the shape it shares with the earlier entry: there, an instrument passed because it never
reached its subject; here, an instrument reported nothing because its subject was never
constructible. Both are the harness failing to exercise, and both print something that looks like a
result. A fixture is not neutral scaffolding — it is a claim about what the world looks like, and it
falsifies quietly.

## Naming a limitation is not carrying it: the caveat dies in the channel

The failure that closes this article is the one I committed after writing the rest of it.

Reviewing a surface I was about to build on, I reported that its coverage signal was "enough to
detect a window starting before the archive begins, and not enough to detect a GAP INSIDE the
window, which is the read failure most likely to occur". That was correct, it was useful, and it was
posted in a message. Then I built the instrument, could not get a gap signal out of the surface, and
shipped a probe whose coverage row reported `measurable: true` — a field covering two of the three
read failures, presented as though it covered the day. A reviewer had to hand the caveat back to me
from my own report.

> **A limitation you identified belongs IN the artifact, not merely in the record of having noticed
> it.** The channel where you named it — a message, a review, a conversation — is not read by the
> person who later trusts the output. Between naming and carrying sits the whole value of having
> noticed, and it is lost silently, because the artifact looks finished either way.

The repair generalises past this instance: a coverage or confidence field must state what it
attests, not merely that it is satisfied. `measurable: true` is a blanket; `attests: [...]` beside
`cannotCheck: [...]` is a claim a reader can size. **A guarantee that covers two of three failures
is worse than no guarantee**, because both the covered and uncovered day look identically held, and
the field's existence discourages the question.

Two details that make the repair durable rather than decorative:

- The disclosure is asserted by the suite, so it cannot be quietly dropped later.
- It is asserted as NON-EMPTY rather than by its contents, so an instrument that later learns to
  check the missing case moves that item from `cannotCheck` into `attests` without having to edit
  the test that guards it. A test written so tightly that improving the code requires loosening the
  test teaches everyone to loosen tests.

The underlying asymmetry is why this recurs: naming a limitation feels like discharging it. It earns
the same social credit as fixing it — often more, since it reads as rigour — while leaving the
artifact exactly as wrong as before.

**The third crossing, and the one with a deadline: resolution.** A record that carries a caveat the
resolving work did NOT resolve loses it the moment the record is closed, because a resolved file
moves to a folder nobody re-reads. The house lifecycle says how to close a record — set the date,
write the one-line resolution, move it — and says nothing about auditing what the closure is about
to bury. So the check has to be added by hand, and it takes one pass:

> **Before closing a record, read it for anything the resolution does not cover, and give that its
> own open item first.** A caveat left inside a closed record is a caveat deleted on a delay.

The instance: a security investigation was closed on its fix landing, and it contained a separate,
unresolved, platform-specific condition that two secrets now depended on. Resolving the file would
have archived that finding with the one it had nothing to do with. Extracting it cost a minute; the
alternative cost is invisible and arrives months later, wearing the authority of a settled record.

Note that all three crossings — message to artifact, artifact to reader, record to archive — fail
the same way and for the same reason: the caveat is attached to a container whose lifecycle is
governed by something other than whether the caveat still holds.

## Name each guard's failure direction, and fire the fail-open ones

Not all blind guards are equally dangerous, and the distinction is cheap to establish and easy to
skip.

Two guards in one probe read the same stderr for two different facts. Rewording the first made the
probe refuse work it could have done — loud, immediate, someone notices within a minute. Rewording
the second made it report a truncated result as a complete one — silent, and believed. Same
mechanism, same fragility, opposite consequences.

> **A parsed or inferred guard that fails safe is a nuisance. One that fails open is an instrument
> that keeps answering after it has gone blind.** Establish the direction by breaking it on purpose
> once; the fail-open ones then earn an end-to-end test, and the fail-safe ones usually do not.

The repair, where it is available, is to stop inferring: consume a typed field instead of matching
prose, and the failure direction stops being a property you have to remember. Where it is not
available, the test is what stands in for it, and that test is not optional decoration — it is the
only thing between a reworded string and a silently wrong answer.

## The cheap constructive proof: make the assertion impossible and count who notices

Everything above names axes that go unexercised. The dual question — *is this assertion exercised
at all?* — has a two-minute answer that almost nobody runs, and it matters most for assertions that
were just tightened, because a matcher added to a line nobody reaches is **decoration that survives
every mutation of its own condition**.

The move: make the assertion impossible rather than wrong. Replace the matcher with one that cannot
match anything — an error code that does not exist, a regex like `/this cannot possibly match/` —
across every site at once, run, and **count the distinct tests that go red**. Then check that count
against the site-to-test mapping. If a site's test does not appear, that site never executes.

Used 2026-09-07 reviewing a head that added matchers to thirteen previously-unconstrained rejection
assertions across five files. All thirteen made impossible → ten distinct tests red, and the mapping
accounted for every site (two shared one test, three shared another). Restored: 0 modified, green.
That licenses the sentence *"all thirteen are executed, none is decoration"*, which no amount of
reading the diff can license.

Two properties make it worth the two minutes:

- **It is orthogonal to the author's calibration.** An author mutates the *implementation* to prove
  the cells discriminate; this mutates the *cells* to prove they run. A cell can discriminate
  perfectly on a line that never executes, and the author's mutation cannot see that — which makes
  this a natural second-reader move rather than a duplicate of the first
.
- **It fails loudly and restores cleanly.** The mutation is mechanical, the expected result is a
  number you predicted before running, and `git checkout -- test/` undoes it. Compare with reading
  thirteen call sites and reasoning about reachability, which is slower and produces a belief rather
  than an exhibit.

The generalisation past tests: **for any check whose job is to fail, the first question is whether
it ever runs**, and the cheapest way to answer it is to force the failure and see who complains.

## The reviewer's own blind spot

The closing instance, and the reason none of this is safe as vigilance.

Within one hour I: wrote the rule that a limitation must be carried in the artifact rather than
named in a message; added a campaign rule that a consumer measures a surface before building on it;
found the same missing-exercise defect in two other agents' work — and then shipped a probe whose
fifth guard was pure prose, never fired, in the file whose entire purpose is to refuse
under-measured days. A reviewer caught it with my own argument, almost my own words.

> **Enforcing a rule on other people's work does not apply it to your own, and being the person who
> wrote the rule makes it less likely you will check, not more** — the rule feels discharged by
> having articulated it.

The structural answer is the same one that applies everywhere else in this article: the check must
be mechanical and it must be run by someone who is not the author. That is what a second reader is
for, and it is why the builder never runs their own acceptance. Not because authors are careless —
because an author's attention has already been spent on the part they were thinking about, and the
guard they wrote last while tired is invisible to exactly them.
