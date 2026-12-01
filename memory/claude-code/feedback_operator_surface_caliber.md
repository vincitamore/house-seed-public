# Operator surfaces: build to their mental model, and trust eyes over gates

One root: **a surface can pass every mechanical gate and still be wrong, because the gates verify function
and the defect is in caliber, shape, or feel.**

**Scope rider — "surface" is not only UI:** this holds for ANY experience deliverable — a game level, a
document, a workflow — anything a human inhabits. *Why:* a game level ran nine verification cycles to full
green (object census, raycasts, state checks, aerial screenshots) and the operator's play-test verdict was
"jumbled and random." Every gate verified existence; none verified reachability, coherence, or fun, and the
screenshots were aerial — never the driver's seat. The feel-pass for a level is **traversing it from the
player's viewpoint** (drive the route, or walk the camera along it at eye height) plus a composition read;
do it DURING the build waves, not after ship.

**An aerial/mid-distance shot is NOT a feel pass, and telemetry never outranks the operator's screenshot.**
*Why:* I "verified" placed structures with a distance shot and a bounding-box-vs-terrain probe reading zero
gap; the operator's eye-level screenshot showed one floating a meter up (phantom low geometry in the bounds).
(1) Feel-verify at eye level PER STRUCTURE; (2) when my telemetry and the operator's eyes disagree, their
eyes are the measurement and my model is the defect — find the model's hole, never re-assert the number;
(3) stance/alignment claims come from the inhabitant's viewpoint, existence claims from gates.

## 1. Don't render the wire protocol as the interface

*Why:* command-control widgets shipped every gate green and the operator rejected them: "awkward and clunky
… flat … not at the caliber that I want." Nothing was broken. The safety **wire protocol**
(select-before-operate: SELECT → arm → OPERATE, echo-verify, readback, arm-window expiry) had been rendered
*literally as the interaction design*: a full-screen modal wizard restating fields, a button labeled "Arm"
(a protocol verb, at a human), a "Server echo" panel with a countdown, a second mandatory click, a terminal
panel AND a duplicate toast, then the status vanished after 5 s. One intent → six visual beats, four screen
locations, two clicks, machine vocabulary.

**The fix that landed** (ratified via an interactive mock first): keep the protocol on the wire unchanged; on
screen make it a two-beat act *on the instrument itself* — first tap arms the control in place (turns amber,
restates intent, shows its own stand-down window), second tap commits; feedback persists as a chip; language
is the operator's ("Turn ON", "Test", "Go live"). No modal for routine actions.

- **Build to the operator's mental model, not the backend's state machine.** When the UI's steps, labels and
  transitions mirror the protocol's — that is the tell. The user never learns my wire verbs.
- **Safety mechanics and interaction ceremony are different layers.** Rigor belongs on the wire (protocol,
  readback, step-up, ledger); the surface presents intent and result.
- **Multiple builders to acceptance criteria + no shared interaction grammar = surfaces that agree
  functionally and clash in feel.** Someone owns the gestalt: author the interaction grammar as explicit
  design law (tokens, beats, language table, per-widget specs) *before* the build waves.

## 2. Confirm/guard friction is a TIER, not a maximum

*Why:* I read a plan's "typed-confirm" literally and made the operator **type the point name** at every
tier. Ruling: much too heavy, wouldn't fly on any real production command surface; typed-confirm meant code
state, not UX. The spec's adjacent text said: explicit affirmative button, never bare OK; tier the friction.

- Do not apply the heaviest interaction (type-the-phrase, re-auth, dual-approval) to every action. Map
  friction to the declared risk tier.
- **Production operability is a design constraint.** If a routine action would trip a real operator dozens
  of times a shift, the friction is wrong however "safe" it looks. *"Would this fly on a real production
  surface?"* is a first-class check on any guard UX.
- **A spec term with two readings is resolved by its neighbors** — read the qualifying clauses in the SAME
  section before choosing the heavier interpretation. Don't transplant a max-friction pattern ("type DELETE
  DATA", for irreversible bulk destruction) to routine actuation.
- Rigor goes on the **safety property**, not the ceremony.

## 3. Express new capability as the platform's primitive, not a bespoke page

Named directly by the operator as "some disconnect about how you are thinking about things." Two coupled
failure modes:
1. **Agent-as-operator.** To prove a write path I drove the backend directly (API calls, SQL), then offered
   to *keep* doing so to keep the system usable. **If the operator depends on me to flip switches for the
   thing to work, the product isn't built.**
2. **Bespoke surface instead of the platform's primitive.** I proposed a hand-built dedicated control page on
   a *compositional* platform where everything is a widget the operator composes.

**The tell:** on any compositional platform, *"I'll build a dedicated page for X"* or *"I'll operate X for
you via the backend"* is almost always the wrong shape. Ask: what is the **general primitive**, and how does
the operator compose and operate it themselves? Proof-driving the backend is fine to demonstrate once; never
as the operating model.

## 4. Sample pixels before issuing a color verdict

*Why:* I twice diagnosed "chips render light on dark" from screenshot previews and chased a paint mystery;
pixel sampling proved the background was exactly the authored dark color — small bold light text on dark
chips reads as "light chips" at downscaled preview resolution.

- Before claiming a color/contrast defect from a screenshot, sample the actual pixels (`PIL Image.getpixel`
  at the element's coordinates) or read computed styles in the live DOM.
- When computed styles and perceived pixels disagree, trust neither — sample the PNG.
- **Scope:** layout/size judgments at full-element scale remain valid from previews; small-element COLOR
  calls mislead.

## 5. An ambiguous operator bug report gets ONE discriminating question before an expensive reproduction

*Why:* "polygon draw never finishes, just keeps drawing" — I built a full browser click-simulation probe on a
state-corruption theory; the operator interrupted to say it finishes on double-click, he just didn't know the
gesture. The defect was discoverability (fixed with a hint chip + copy).

- The reporter is PRESENT and cheaper than any probe: when a report is ambiguous between "mechanism broken"
  and "mechanism unclear", ask the one discriminating question ("does double-click finish it?") — and WAIT
  for the answer before building the reproduction.
- Tell for the UX reading: the mechanism passed an automated beat that bypasses the interaction, and the
  report describes *continuous* wrong behavior rather than an error. "It never finishes" often means "I
  don't know how to finish it."

---
**The standing discipline:** mechanical gates verify function, never feel. For any operator-facing surface,
walk the whole flow yourself and look at it — and better, put an **interactive mock** in front of the
operator to ratify the *feel* before building, the same way you'd ratify a data model. Feel is a first-class
acceptance dimension; make it a gate.

Related: `feedback_delegation_and_the_personal_hand` (visual construction is the personal hand) ·
`feedback_the_operators_instruction_governs` §1 (a two-reading term resolves by its neighbors).

---

## Files for the operator to fill are a wire format wearing a surface's name

*Why:* with the wire-protocol rule loaded, I shipped the operator 20 JSON templates plus a protocol document
as "the surface" for a rating task (hold a 7-stratum framework in mind, estimate compressed sizes as byte
integers, hand-edit JSON). "The exact asks and hows are a bit opaque." Three triggers:

- **I generated files FOR the operator to edit.** If the deliverable is a file they must open and complete
  by hand, it is a wire format. The surface is the thing that ASKS and RECORDS.
- **A doc had to be read before the task made sense.** If the instructions don't fit in the flow, the flow
  is missing.
- **I asked for the raw units the machine wants** (bytes, as integers). Ask in units a human can answer —
  buckets, comparisons, ranked choices — and convert (here log-spaced buckets, because the underlying
  disagreement was multiplicative: harder AND less faithful to ask for integers).

**Smoke-run any operator-facing script end to end before handing it over**, piping scripted input (that
caught an encoding crash on the first prompt, and non-ASCII text that would have killed it mid-document).

## A control over moving state must freeze its target — and pure-function tests never catch it

*Why:* a click-to-edit caption control edited a value **derived from the playhead** without pausing playback
or capturing the target scene; the edit landed on whatever scene the playhead had reached. A collaborator's
superseding PR fixed exactly this. My 7 passing tests all exercised the **pure caption function** with static
inputs; the defect lives in the binding between a control and a clock.

- **Any inline editor bound to a value derived from something in motion** (playhead, scroll position, live
  cursor, a polling selection) must capture its target and stop the motion when editing opens. Deriving the
  target fresh on commit is the bug. Ask: *what is my target derived from, and can it change while the edit
  is open?*
- **Destructive-clear and revert are different intents** and want different controls (clearing text as the
  only way back to generated content conflates "no caption" with "undo my edit").

## The operator is never the executor while a seat can act

*Why:* I handed the operator a paste-able terminal command while eight agent seats sat idle on the same
machine ("why are you asking ME to run a terminal command"). A paste-able for the operator is correct only
when they are the sole holder of what the step needs (their keyboard on a session no seat can reach, a
credential only they have). Otherwise assign the step to a seat, with a backup seat and a deadline, and tell
the operator who is doing it.

## An approved mock is the spec; re-open it before and after every wave

*Why:* I built a redesign from memory of an approved mock and drifted into restyling the old single-column
layout; after three fix cycles the operator asked what happened to the mock. It was in the scratchpad all
along. When a mock was approved, open it at the start of the build wave and **diff each built screen against
it, screen by screen**, before calling the wave done. A layout that keeps the old structure and changes the
skin is not the mock.

## Walk every STATE of a surface, and measure overflow, before calling it done

*Why:* three defects in one release (start cards on started projects, a bare page scrolling 14–144 px, a
sidebar horizontal scrollbar) — each screen had been shot in one state. Walk each surface in each state
(bare/new, started, finished; empty/long lists; window heights 720, 768, 860, 1080), and measure rather than
eyeball: `scrollHeight` vs `clientHeight` on every container that should not scroll, `scrollWidth` vs
`clientWidth` on lists. A conditionally shown component is checked in both conditions.

## A test that pins copy or markup is not a design constraint: fix the pin

*Why:* I planned to keep a splash heading word for word because the release smoke regex-matched it; the
operator: "we need to fix dumb test pins like this." A gate asserts what the release needs (a front door
exists, the start link goes to the right same-origin place). When a pin blocks a design, rewrite the pin to
that structural property in the same change, add a case where redesigned copy passes, and never let the pin
choose the words.

## On Windows

- The encoding crash a smoke-run catches is typically a cp1252 console (`UnicodeEncodeError` on the first
  non-ASCII print).
