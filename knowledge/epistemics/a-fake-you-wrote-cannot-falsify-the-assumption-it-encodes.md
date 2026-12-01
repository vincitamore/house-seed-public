---
type: knowledge
created: 2026-09-06
updated: 2026-09-07
tags:
  - epistemics
  - verification
  - testing
  - protocols
  - integration
---

# A fake you wrote cannot falsify the assumption it encodes

When you write both the code that speaks a protocol and the fake it is tested against, the
two share an author and therefore share his assumptions. Every test passes. The suite is not
measuring the protocol; it is measuring the agreement between two expressions of one belief,
which is a tautology with a progress bar.

The failure is invisible in exactly the way that matters: coverage is real, the assertions
are meaningful, the seam **is** exercised. What is missing is any independent statement of
what the other side actually says. A green suite therefore licenses no claim whatever about
the real counterpart.

## The exhibit (2026-09-06, agora N2 Codex collector)

I wrote a collector that speaks a provider's app-server protocol, and a fake app-server to
test it against. Fourteen focused tests, all green, plus a clean typecheck. The handshake was
wrong in three independent ways:

- the arguments were `app-server`, not `app-server --stdio`;
- an `initialized` notification is required after the initialize reply and before any
  request, and the code sent none, so the real server would simply have waited;
- `initialize` params carry a `clientInfo` block the code did not send.

Each of those would have failed the first live read. None could fail offline, because the
fake waited for exactly the frames the collector sent. What caught it was a **measured probe
of the real server**, which the work order had named as evidence to inspect before writing —
and inspecting it was the only step that could have caught this class at all.

## The sharper form: a double that cannot express the failure

The version above is a fake that *agrees* with the code. The worse version is a fake that is
missing the shape the failure needs, so the failure cannot be written at all. No test is absent
in any visible way; the case simply has nowhere to live, and the code is silently exempted from
handling a whole class of error.

Second exhibit, same collector, later the same night. The double handed the child process a
plain object with a `write` method, where a real child's `stdin` is a **stream**. A stream
emits `error` asynchronously; a plain object cannot emit anything. So "an owned stream fails
mid-write" was not an untested case — it was an *unwritable* one, and the collector's missing
handler was invisible for as long as the double stood in for reality. Unhandled, that error
terminated the calling process and printed a raw stack.

The tell that it had been hiding something was quantitative: making the double realistic turned
**seventeen** passing tests red at once. A change to a test double that reddens most of the
suite is not a broken double; it is the measure of what the old one was never exercising.

- **Model the double on the real object's TYPE, not on the methods your code happens to call.**
  A child's stdin is a stream, a response is a stream, a socket emits errors. Stub the shape,
  then implement the parts you need.
- **When a double is corrected and the suite goes red, read the count as evidence** about the
  old double's coverage, and say so in the report rather than quietly fixing forward.

## Why it survives ordinary care

- **It looks like the well-tested case.** Density of assertions around a seam reads as rigour,
  and here the density is precisely what hides the gap.
- **The fake is written second, from the code.** The natural authoring order — write the
  client, then a stub that makes it pass — guarantees the stub inherits the client's model.
- **Mutation testing does not reach it.** Cut a line in the collector and the fake's
  expectations go red as designed; the suite is internally sound. The defect is in the shared
  premise, which no mutant perturbs.
- **The error surfaces far away.** A missing notification presents as a hang or a timeout at
  first contact, which reads as an environment problem rather than a protocol error.

## The practice

- **Derive a fake from an external artifact, never from your own client.** A published schema,
  a recorded transcript, a captured session — something with an author who was not you.
- **Treat one live contact as a gate, not a bonus.** Offline suites verify the mapping;
  exactly one real exchange verifies the framing, and nothing else can. Budget for it before
  freezing anything.
- **When a work order names a probe or a schema as evidence, inspect it before writing** —
  not after, when the code already encodes a guess and the probe becomes a formality you read
  for confirmation.
- **State the limit in the report.** "Fourteen green" claims the mapping. It does not claim
  the protocol, and saying so is the difference between an exhibit and an overclaim.
- **When a defect is fixed, carry its SHAPE to every unit sharing the seam** — not its patch, its
  shape. This is the instrument for the blindness above: if the double cannot express the failure,
  no amount of coverage on that file will find it, so the search has to come from outside the file.
  Measured, 2026-09-07: a host-side unit was fixed for passing an empty runtime object where a
  state root was required. Taking that shape to the *remote* half found the identical defect in a
  different class, on a suite that was green before and after — because there too the child was
  faked, and a fake never reaches the resolver that needed the field. The sibling's own tests could
  not have found it at any coverage level.

  The trigger is a fixed defect, and the question is *which other code hands something across this
  same boundary?* A seam crossed twice is fixed twice or it is fixed once and forgotten in the
  other place, and the forgotten one is the half nobody is looking at.

  **On a channel, the two ends are not equal: fix the emitter first.** The sender bounds what the
  receiver can ever observe, so a receiver widened to accept values the sender never emits is a fix
  that cannot be exercised — and, worse, its cell will pass, because a receiver-side test
  *constructs its own input* and therefore proves the receiver handles a value the wire will never
  carry. Green, and meaningless in production.

  Measured, 2026-09-07: one narrowing appeared three times in a single unit — a decoder, a
  validator, and the host's emitter. The first two were found and widened; the third replaced any
  code outside one prefix with a generic substitute, so the widened receivers had nothing new to
  receive. **Walk the path in the direction the data flows, and start where it is produced.**

  **The same asymmetry decides where to run the mutant.** A property that only manifests across a
  boundary has its guard on the FAR side, so mutating the producer and running the producer's own
  suite proves nothing — and returns green, which reads as "unguarded" and is a false finding
  waiting to be posted. Measured the same day: reverting the emitter fix left its own service suite
  at 15 pass, 0 fail; the cell that catches it lives in the *member wire* suite, where the emitted
  value is observed, and reds there immediately. **Run the mutant where the effect is visible, not
  where the code lives.**

## Neighbours

[[knowledge/epistemics/a-green-harness-claims-only-what-it-exercises]] is the coverage form:
untouched paths claim nothing. This is the sharper case, where the path **is** touched and
still claims nothing, because both ends of it are yours.

[[knowledge/epistemics/a-check-routed-through-your-own-model-validates-the-model-not-the-target]]
is the same circularity with a model in the loop instead of a fixture.

 is its sibling in
wiring: there the seam is uncovered because a default absorbs the cut; here because the fake
agrees with the caller.

## The external check need not be real data — your own notes count

**2026-09-07, and the sharpest exhibit of this so far.** An adapter mapped a provider's token
counters and subtracted the cached and cache-creation pools from `input_tokens` to derive an
uncached figure. Its fixture used `input_tokens: 40` against a cache of `10` — numbers that are
only coherent if input already *contains* the cache. Code and test agreed, the suite was green,
and two independent reviewers accepted the unit.

Against real traffic the derived component was **invalid on 700 of 700 records**, because the
provider reports the three pools disjoint: a real turn looks like `input_tokens: 2` beside
`cache_write: 90577`. The subtraction was removing what had never been added.

The part worth carrying: **the correct semantics were already written down in this house**, in a
note predating the adapter, stating the identity outright — `total_input = cache_read +
cache_creation + input_tokens`, and `input_tokens` is what follows the last cache breakpoint. The
knowledge existed; it was never consulted. So the failure was not missing information and not
carelessness at the keyboard. It was that the author's model went unchallenged, and the fixture —
written by the same author, in the same sitting — could only confirm it.

**One mind cannot write both the implementation and the test that would falsify it.** The
separation has to come from outside that mind, and the cheapest outside sources are, in order:
the format's own documentation, your team's existing notes on it, and real data. The first two
cost a grep. Reach for them *before* writing the fixture, because once the fixture exists it
supplies the comforting green that stops anyone looking.
