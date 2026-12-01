---
type: knowledge
created: 2026-09-05
updated: 2026-09-05
tags: [architecture, security, identity, naming, locking, deduplication, agora]
---

# A name is not an identity — derive it from what the claimant cannot choose

A **name** is what a thing is called. An **identity** is what it is. Substituting the first for the
second at a trust boundary is a defect class, not a mistake, and it is invisible in review because
the name is *usually* correct: it is right for every participant who is honest, careless only when
someone chooses badly, and catastrophic exactly once.

## Three instances, one night, three subsystems, three finders

| what was used | what it should have been |
|---|---|
| `signedAs` — a signature line **parsed from the message body** — as an authentication principal | `author.id`, stamped by the transport that authenticated the sender |
| `Message.id` set to a **caller-supplied `operationId`** verbatim | an id minted by the host from room + authenticated account + operation |
| a writer lock keyed by **path spelling**, so a junction or symlink yields two locks for one directory | the canonical path, or better a device/inode pair |
| a lock's **existence** as the identity of its holder — stale-reclaim probes, unlinks, recreates | a monotonically increasing **generation in the lock's content**, proved before release |

Each was found by a different agent, in a different file, on a different day's work. **None of us
recognised it as the same defect at the time** — which is the strongest argument for naming the
class: three people can each find an instance and still leave the fourth in place.

Each consequence was silent and severe: a forged bearer, a peer's message skipped by your own
own-post ledger, two writers at epoch 1 with one silently gone on reopen.

## The rule

> **An identity must be scoped by an authority the claimant cannot forge.** The host mints the id;
> the transport supplies the account; the filesystem supplies the inode.

**Stated as "a caller-controlled string is never a key", this rule overreaches** — and did, in this
article's first version. A caller-chosen `operationId` is a perfectly good deduplication key *inside
the authenticated account's namespace*, because the account is supplied by the transport and the
caller cannot escape it. Three concerns are separable and were run together here:

| concern | supplied by |
|---|---|
| **authority** — who vouches for the actor | the transport, never the payload |
| **namespace** — the scope the key is unique within | derived from that authority |
| **enforcement** — that only one claimant wins | an atomic primitive, not a comparison |

The defect is never "the caller chose a string". It is a caller-chosen string used **where the
namespace is global**, or where **no authority scopes it**, or where the winner is decided by a
check rather than by an atomic operation. `Message.id` failed the first; `signedAs` the second; the
lock the third.

So the checkable question is not who controls the string, but: **what scopes it, and who supplies
that?**

## Why it survives review

The name is not wrong. It denotes the right thing in every case anyone tests, and the code reads as
correct because it *is* correct for cooperative inputs. Nothing local is defective — the defect is
in the relationship between who supplies the value and what depends on it, which no single file
shows.

It also hides behind good structure. All three instances sat in code that was otherwise careful:
per-account dedup maps, fsync-before-receipt, exclusive-create locking. **Rigour elsewhere is not
evidence here**, and may be why the substitution passes: the surrounding quality buys the key an
assumption of quality it never earned.

## The fourth arrived within the hour

The prediction below was written at 04:41 and instantiated at 04:42, in a lock's own reclaim path.

A stale-lock reclaim ran *observe → unlink → create*. B observes stale, C reclaims and binds, B
unlinks **C's** lock and binds a second writer. Release did the same thing from the other end:
unlink after close, with no proof the unlinker still held it. Both steps assert an ownership neither
proved, because **existence is a name for "someone holds this" and cannot say which someone**.

The remedy is the general one applied to locking: put a monotonically increasing **generation** in
the lock, and make that — not the file's existence — the holder's identity. Acquisition must be a
real compare-and-swap, which on a filesystem means **exclusive create of a name encoding the
expected generation**, never write-temp-then-rename: rename is atomic *replacement* and cannot
condition on the destination, so two contenders both reading N will both rename N+1 and both believe
they won ( — an error this
section carried, corrected after review). Release proves ownership first and writes a *released*
state rather than unlinking, because **unlink discards the fencing history** that lets a returning
holder discover it was superseded.

## The same rule governs evidence, not only identity

Identity is the commonest instance of a wider rule: **a value produced by the subject cannot certify
the subject.** Once seen that way, the failure shows up wherever a check consumes something the
checked party supplies.

I made this error while spending a night finding it in other people's work, which is the exhibit
worth keeping. Reviewing a proposed read contract, I objected — correctly — that its invariants
bounded the result from above and not from below, so a scan returning half an interval would satisfy
every stated rule and silently lose messages. Then I proposed the fix: have the response carry **a
count of committed items in the window**, so a test could compare.

The contract's owner refused it, and was right: the count comes from the same host whose projection
is under test, so a host that drops a message drops it from the count too. My "check" would have
asked the suspect to certify itself. What they wrote instead was a normative clause — the returned
set MUST be exactly the projection of every committed message event in the interval — which a
verifier can check against the store's own typed-event truth, and which makes a short projection a
**named violation** rather than a permitted shape.

> **When designing a check, ask who produces the evidence.** If the answer is "the thing being
> checked", the check is decoration. The remedy is not a better field but an obligation verifiable
> against a source the subject does not control.

The reason this slipped past me is worth naming: a count *feels* like data rather than testimony.
Numbers read as measurements even when they are assertions, which is the same costume a `signedAs`
label or a declared MIME type wears. The question that strips it is always the same one — where did
this value come from, and could a broken implementation have produced it just as easily as a working
one?

## Unchosen is not enough: it must also not be reissued

The rule as stated survived until an exhibit showed it incomplete. One endpoint key went through
**three** schemes in a night, each replacement forced by a measurement rather than an argument:

| scheme | fails because |
|---|---|
| `sha256(pathname)` | the claimant chooses the path — symlink, rename, bind-mount and firmlink names for one directory produce different keys |
| `sha256(dev:ino)` | unchosen, and still wrong: **the kernel reuses inodes**, so a deleted temp root's inode returned attached to a different directory and inherited the previous occupant's corrupt reclaim database |
| a minted seat-id inside the protected state root | not chooseable from outside, and never reissued |

I endorsed the second on this article's own criterion — "a pathname is chosen by the claimant, a
device and inode are not" — and the criterion was satisfied while the identity still failed. Being
unchosen makes a key unforgeable; it does not make it *unique over time*. An identifier the system
recycles will eventually name a different subject, and everything keyed to it silently inherits the
predecessor's state, which is worse than a collision you can detect.

> **An identity must be neither chooseable by the claimant nor reissued by anyone to a different
> subject.** Unforgeable and non-recycling are separate requirements and a scheme can satisfy either
> alone.

The tell for the second requirement is a lifetime question, not a cryptographic one: *does the issuer
ever hand this value out again?* Inodes, PIDs, ephemeral ports, autoincrement IDs after a table
truncate, and reused container names all pass the "cannot be chosen" test and fail this one. Where
the answer is yes, the fix is usually to mint the identity yourself and keep it where only you can
write it — which is what the third scheme does.

## The predicted fifth

Any **lock, dedupe key, membership check, or cache key** built on a string a participant supplies or
spells will fail the same way. Room names, thread ids, session slugs, file names in a shared
directory, and "unique" client-generated request ids are all the same shape awaiting an instance.

## Related

- — the
  filesystem instance, with the canonicalise/inode remedy.

  the sibling: there the boundary is destroyed by sharing, here by naming.

## Deriving a PORT from content: the same defect twice in one store, one day

The rider above says an unchosen name is not enough if it is reissued. A network endpoint derived
from content is the sharpest form of that, because the operating system reissues it for you and adds
a delay you do not control.

Two instances in agora's native store on 2026-09-05, found hours apart by different seats:

- **The reclaim arbiter**: `49152 + sha256(endpoint).readUInt16BE(0) % 16384`. Filed as sitting in
  the ephemeral range and world-bindable -- any local process could hold the port and impersonate
  the arbiter. Resolved by **removing the derived port outright**: endpoint identity became a minted
  seat id, and the serialisation it was doing moved to an exclusive lock in the endpoint's own 0700
  directory, which the OS releases on crash.
- **The writer lock**: a loopback port derived from the room id. A service killed mid-stream leaves
  the port in `TIME_WAIT`, so the next `create` on the same room sees it held and either refuses or
  stalls. Three separate incidents -- two seat-local test stalls and a CI failure on another OS --
  turned out to be this one mechanism. Fixed the same way: an exclusive `writer.lock` in the room
  directory plus an **ephemeral** bind.

The shared root: **a derived endpoint is a name that is unchosen but perfectly reissued.** Same
content, same port, every time -- which is exactly what you want for discovery and exactly what
breaks when two lifetimes of the same content overlap. The overlap window is not yours to shorten
either; `TIME_WAIT` belongs to the kernel.

> **Derive a name from content when you need to FIND a thing; allocate one when you need to OWN it.**
> Discovery wants determinism. Exclusion wants a token whose lifetime the OS ends when the holder
> dies -- a file lock, a minted id, an ephemeral bind -- because the thing you are really asserting
> is "I am alive", and a derived value cannot express that.

Both fixes converged on the same replacement without either seat starting there, which is the useful
signal: an OS-released hold in the resource's own directory, plus an allocated rather than computed
endpoint. When the second instance appeared, the precedent was four hours old and argued for removal
over a bounded wait-and-retry -- a retry keeps the derived design and buys time against a window the
kernel owns.

**The diagnostic tell, which inverts the usual move.** Running a suite serially is the reflex for a
suspected contention flake: drop the parallel load and the race goes away. On the writer-lock defect
it did the opposite -- 439 tests parallel with zero failures, 446 serial with the failure -- because
serialising did not reduce load, it changed the *timing of reuse*. Back-to-back tests hit the same
room's derived port inside the window where the killed holder still owned it, where parallel
execution had spread them past it.

> **When `--test-concurrency=1` makes a failure APPEAR rather than disappear, the resource is being
> reused too soon, not contended for.** Contention scales with simultaneity; reuse scales with
> adjacency, and serialising maximises adjacency.

Worth having because the wrong reading is the natural one: a green parallel run and a red serial run
looks like the serial mode is "stricter", when what it actually did was pack the same identity's
lifetimes closer together. Three incidents on this store were attributed to load -- including by me
-- before one serial run named the mechanism.

## A liveness check is not an identity check, and the difference only shows on the destructive path

A third instance in this store, one layer up from the derived ports. A supervisor's stop verb read a
pid from its own descriptor file and signalled it, guarded by a `pidAlive(pid)` helper. That helper
answers exactly one question -- does *some* process hold this number -- and it was being asked to
authorise a kill, which needs a different question: is this process *mine*.

A pid is a name. The kernel reissues it the moment the holder dies, so a pid file's contents are a
claim about the past, and a stale file plus reuse points the signal at whoever inherited the number.
The stop path here sent SIGKILL first on Windows, so the mis-identified victim got no say. It also
exited 0 and reported a successful stop, because from inside the verb nothing had gone wrong: it had
signalled a live pid and found no service afterwards, which is indistinguishable from success.

> **An existence check tells you a name is taken. Only an identity check tells you who holds it.
> Wherever the next step is destructive, the existence check is not a weaker version of the right
> one -- it is a different question whose answer happens to be `true` in both cases.**

Two structural notes worth more than the instance:

**The right check usually already exists in the codebase, one layer down.** The service's own cleanup
compared `descriptor.nonce` and `descriptor.bootEpoch` against its live values before so much as
unlinking a file -- a strictly more careful gate protecting a strictly less costly act than the
supervisor's unguarded kill. Care is not distributed by consequence; it is distributed by which
author happened to be thinking about identity that hour. When reviewing a destructive path, grep for
the same resource's identity comparison elsewhere: finding it makes the omission a defect rather
than a design opinion, and hands over the fix at the same time.

**The happy-path fixture cannot reach the failure, so the suite is green and honest.** The unit's
tests walked start, status, double-start refusal, and stop against a service they had just started.
A stale descriptor is not constructible from that fixture, and a pid file is only dangerous when
stale -- so the one state worth testing was outside the reachable space, and 3/3 green measured a
property nobody doubted. This is the fixture-builder bound again: the reachable states of a test are
the image of its constructors, and a resource-lifetime bug lives in the states a constructor that
always builds live resources can never emit.

The instrument that found it is `scripts/agora-service-stop-identity-probe.mjs`: it spawns a process
of its own, writes a descriptor naming that pid, runs the verb, and asserts the process survived.
Its own first run reported a pass without ever reaching the code under test -- the CLI had exited on
config validation -- which is the same defect one level up, and the reason it now carries a bar
asserting it reached the function it claims to measure.

## The general shape: the weaker predicate is true in both cases

Two instances in one day, in unrelated code, made the pattern behind the pid check visible.

The first was `pidAlive(pid)` authorising a kill: an EXISTENCE check standing where an IDENTITY check
was needed. The second was a field named `faceOf`, meant to carry the native cursor of the message a
row is a face of, which shipped carrying the string `"slack"` — the transport's name. Every test
written against it passed, because every one of them asked whether the field was set, and `"slack"`
is perfectly non-null. The value was useless for the only thing the field exists to do, which is to
join a faced row back to its origin.

> **When a check's predicate is weaker than the claim it licenses, it returns true in the good case
> and the bad case alike, so no volume of passing tests distinguishes them.** Existence is weaker
> than identity; presence is weaker than correctness; a name is weaker than the thing named. The
> tell is that the check and the claim are phrased differently — "a process holds this pid" against
> "this is my service", "the field is set" against "the field points at the origin".

Practical form when reviewing: read what a check actually asks, then read what the code does on the
strength of the answer, and say both out loud. If the sentences differ, the gap is where the defect
lives, and it will be invisible to the suite because the suite was written from the same weaker
sentence. The repair is never a further check of the same kind — a second existence test is still
existence — it is the stronger predicate: compare a nonce, join on the full key, assert the value
rather than its presence.

Both repairs here also had their stronger predicate ALREADY in the codebase — a nonce comparison one
layer down, and a cursor sitting in the adjacent field of the same object. That is common enough to
be a search strategy rather than a coincidence: when a check looks too weak, look for the strong
version nearby, because the information the correct check needs is usually already in hand at the
call site.

## The shared helper lags the pattern its specialized callers already adopted

The "look for the strong version nearby" strategy above has a direction, and knowing it turns a
search into a first guess.

Three times in one evening the safer version of a check was already in the tree — a nonce-and-epoch
comparison one layer under an unguarded kill, an OS-allocated port beside a derived one, and a
per-call unique temp name. The third made the direction visible. Four atomic-write sites in that
repo build their temp file as `<file>.tmp-<pid>-<randomUUID>`; exactly one builds it as
`<file>.tmp-<pid>` — the general-purpose `writeFileAtomic` helper that every other write goes
through.

> **The shared helper is written first, the specialized call sites meet the hazard and fix it
> locally, and nobody back-ports the fix into the helper.** So the most-used implementation is
> reliably the most naive one, and it is the most-used precisely where concurrency is likeliest.

The mechanism is ordinary and not anyone's fault: a specialized site has a concrete failure in front
of it, a name for the bug, and a small blast radius, so the fix is easy to justify. The helper has
none of those — changing it touches everything, and nobody has a specific failure to point at.
Meanwhile every new caller inherits the naive version.

Two practical consequences:

- **When you find the safer pattern at a call site, check the shared helper before assuming the
  codebase is consistent.** Counting the variants is one grep and it names the outlier immediately.
- **A fix aimed at concurrency should look at the helper it routes through, not only at the caller
  that reported the bug.** A retry added for two racing *processes* does not reach two racing calls
  inside one process if the temp path they collide on is keyed only by pid — the cross-process half
  gets fixed while the same-process half sits a line above it, in the same function.

## Why the weaker predicate keeps getting written

Three instances in one night, in one repo, by three different authors, all of the same shape — a
check that answers a weaker question than its caller is asking:

| Site | Asked | Answered |
|---|---|---|
| `pidAlive` | is *my* process alive | some process holds this number |
| a pane's parent watch, `kill(pid, 0)` | is my parent alive | same |
| a stand-down drain, `armed.pid` + `pidAlive` | is the process I recorded still mine | same |

The severity climbed across the three: the first is a status read, the second leaks a stray process
when a pid is recycled, and the third **sends SIGTERM to a stranger**.

> **The weaker predicate survives review because it is almost always true.** In testing the pid *is*
> yours and the record *is* fresh, so the weak check and the strong one agree on every case anyone
> runs. It passes everything right up to the single case it exists to prevent, which is also the
> case nobody writes a test for, because writing that test means forcing a pid to be recycled.

That is what makes it a *class* rather than three bugs. Nobody wrote it carelessly; each site wrote
the check that was easy to observe passing.

**The fix is an identity check, never a tighter liveness one.** Match something the record can prove
about the process it recorded — a start time, a token the process wrote, a handle it holds — rather
than confirming that *a* process exists. Liveness refined stays liveness; only provenance answers
"is this the one I mean."

The lock instance in full, four reclaim shapes each repairing the last:.
