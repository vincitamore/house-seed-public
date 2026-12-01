---
type: knowledge
created: 2026-08-20
updated: 2026-08-27
tags: [epistemics, verification, harness, beamng, silent-failure, gates, ∮, ⊢]
---

# A success-shaped failure needs its probe before first use

**The claim.** When you drive an engine or API that *reports success optimistically*, the
failures that cost the most share one signature: **the call returns success, the artifact
exists, and the effect is absent.** A gate that checks the call or the artifact passes; only a
probe aimed at the *effect* discriminates. So the discipline is not "add a check when it
breaks" but: **for every new surface, name how it fails while returning success, and write the
discriminating probe before the first use.**

**Why it is a rule and not a habit.** The BeamNG campaign produced eleven independent instances
before anyone named the class (the `beamng-experience-forge` harness synthesis, 2026-08-20):

| Surface | The success-shaped failure |
|---|---|
| a missing texture | material "loads", renders **orange** with NO-TEXTURE lettering — passed as a styling choice for hours |
| a PBR overlay road material | registers cleanly, no log error, renders **fully invisible** for six iterations (overlay with no opaque base beneath) |
| `ScenarioFlashMessage` (centre-screen banner) | the call succeeds, **nothing renders** — the HUD app is absent from the layout |
| `freeroam_specialTriggers` commands | `load()`+`pcall()` — a syntax/runtime error is **silent** |
| a flowgraph with an unknown node | degrades to a ghost node, **the graph loads anyway** |
| an MSYS-mangled VFS path | the game builds a **plausible garbage bounding box** instead of erroring |
| a direct terrain edit | `editor.saveLevel` **silently skips** it (no dirty flag) — a whole sculpt session reverted |
| a live-placed static | exists, renders, has **no vehicle collision** until the level reloads |
| a push with unrendered voice lines | the level ships with a **mute announcer** |
| `spawn.safeTeleport` rotation | reasoned from source it "should" flip 180° — it doesn't; every chaos truck was re-seated **backwards** |
| an fps reading under a frame cap | reads exactly the cap whether idle or saturated — **zero headroom information** |
| a drivability gate driven by a time-stamped path follower (scriptai) | the truck descends cleanly but cannot keep the follower's schedule through hairpins; the clock runs out mid-run and the gate reports **"stalled at 86%"** — the instrument's own mechanism manufactured the failure it measured. The real AI under a speed limit (`driveUsingPath`) replaced it, and a vanilla car as a second driver discriminated road from vehicle |
| a shipped prefab "floodlight_portable" | places cleanly, the row is valid, the catalog says 0 objects — it is **32 masts spread over a kilometre** (a world-baked dump); four rows put 128 floodlights in the sky. The name-regex "world-baked" heuristic was the success-shaped gate; the real gate reads the footprint from the zip (`tools/prefab-inspect.py`) |

Each was found late, by the operator's eyes or a play-test, after a green gate. Each was then
closed by a one-off instrument (render probes, collision canaries, a duration drift check, a
cap-aware perf gate, a HUD-presence block). Those are not five instruments; they are one
discipline with five instances.

**Two sharpenings from the 2026-08-27 traffic/doors campaign.**

*First: when a system keeps two representations of one fact, the CHEAP probe reads the one that
updates eagerly — so it is not merely weak, it is **biased toward confirming**.* Moving a BeamNG
`TSStatic` updates the query/raycast collision world and leaves the vehicle physics world behind.
Every cheap check therefore says the move worked: the down-ray hits the new position, the old
position returns terrain, `worldBox` updates. A crate dropped from above falls straight through.
The generalisation: **eagerness of update correlates with the change you just made**, so whichever
representation is cheapest to query is the one most likely to flatter you. Ask which subsystem
your probe is actually interrogating, and whether the one that matters is a different one.

*Second: correct AIM is not enough — a probe aimed at the effect can still return an ambiguous
number, and only a CONTROL disambiguates it.* The drop probe above was aimed correctly at physics
and returned `454.96`. That number is meaningless alone: it is consistent with resting on the
object *and* with resting on the terrain below it, because the pivot offset is unknown. The
control — the identical drop with the object moved away — returned `454.96` **exactly**, which is
what converted a suggestive reading into proof of pass-through. The same session's *positive*
result needed the same treatment: a crate deflecting 8.4 m off a relocated prop only meant
"collision present" once the control at the same spot travelled 0.1 m. And an earlier run of that
very test was **inconclusive because the subject was wrong** — a `gate 4M` is mostly opening, so
the crate fell through the gap rather than the structure. So: **aim at the effect, pick a subject
whose geometry cannot confound the reading, and always run the null.** A probe without a control
is a number, not a measurement.

**The procedure.**
1. Before shipping a verb/row/material/call, ask: *if this silently didn't work, what would I
   see?* If the honest answer is "the same thing as success" → you have found a success-shaped
   failure.
2. Name the one observable that differs (a pixel, a rest height, a returned length, a rendered
   banner in a screenshot, a heading vector after a teleport) and write the probe against it.
3. Put the probe in the gate stack at the tier where the effect lives (host / state / render /
   physics / eyes) — not where the call lives.
4. The absence of an error is never evidence; the absence of *call sites* is never evidence of
   the absence of *capability* (the "only one door plays a file" claim fell to a consumer
   that called `FS:fileExists` on a value it then passed to the "event-only" API).

**Lattice.** ∮ engineering ("un-instrumented state is structurally unreliable") and epistemic
("belief is licensed by exhibit, not by the holder's confidence"); ⊢ methodological ("when
evidence shifts, reverse"). The vice it guards: crediting a green gate for what it never
measured — [[a-green-gate-proves-what-it-measures-not-what-it-claims]].

**Related.** 
(the same shape one layer up — a generated gate cannot catch a wrong source);
 (the seven tiers these probes slot into)
.
