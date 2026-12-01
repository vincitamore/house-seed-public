---
type: knowledge
created: '2026-05-20'
updated: '2026-05-20'
tags:
  - prompt-engineering
  - generative-models
  - art-pipeline
  - discipline
  - xai
  - imagine
title: >-
  Hard-scaffold generative prompts when fidelity matters — sparse prompts
  surrender the output to the model's defaults
---
# Hard-scaffold generative prompts when fidelity matters — sparse prompts surrender the output to the model's defaults

# Hard-scaffold generative prompts when fidelity matters — sparse prompts surrender the output to the model's defaults

## The principle

When you need a generative model (image, video, code, text) to produce a
specific result -- not "something in the family of what you described" but
*exactly this thing* -- the prompt MUST enumerate every constraint that matters
and explicitly forbid the failure modes you've seen. Sparse prompts surrender
the under-specified dimensions to the model's training-data centroid, which is
almost never what you wanted.

The cost of scaffolding is verbosity. The cost of NOT scaffolding is "every
generation gives you a different thing that bears no resemblance to the last
one and you end up with a bunch of disconnected junk" (operator phrasing,
accurate).

## How this surfaced (2026-05-20, )

For an ASCII Wars asset pipeline, three versions of the same prompt produced
three completely different KAERN Daemon characters:

**v1 (sparse, ~80 chars):**
`"KAERN Daemon, kernel-process daemon imp, with a glowing delta symbol on its chest, BSD-style imp horns, holding a thin glyph-blade"`
→ Walk video produced a **red-skinned warrior with goat horns** wearing
mixed red/blue armor. Identity collapsed.

**v2 (with reference image + medium prompt, ~250 chars):**
Same prompt + reference image from a canonical still gen.
→ Identity preserved (steel-blue armor, horns, delta chest) but the model
animated by **lifting one leg up and down** -- no actual walk cycle.

**v3 (hard-scaffolded, ~1500 chars across 7 named sections):**
Enumerated visible features (every part, "and no others"), enumerated palette
with hex codes, enumerated silhouette shape, target tile size, frame-by-frame
walk mechanics (4 poses: contact-pass-contact-pass), enumerated weapon-with-arm
sync, enumerated head bob, enumerated anti-patterns ("do NOT animate only one
limb"), rendering constraints ("no motion blur, no tweening, no anti-aliasing"),
background constraints ("flat, no shading, no horizon"), exclusions.
→ Identity preserved AND real walk cycle with both legs alternating, sword
swinging with right arm, blocky stocky proportions matching the canonical.

The cost in prompt-tokens was ~6x. The cost in API ticks was identical. The
result quality went from "unrelated character with broken motion" to
"on-spec animated sprite usable in the game."

## The scaffolding sections (general template)

For any high-fidelity generation, the prompt should structure as:

1. **Subject identity** -- one sentence: what is this, in what style, at what
   target output size.
2. **Visible features (enumerate)** -- list every component the output must
   show. Prefix with "render exactly these and no others" so the model can't
   silently add details.
3. **Silhouette / structural hint** -- the iconic shape at the target scale.
   Especially load-bearing when downscaling for tile use.
4. **Palette (enumerate with hex)** -- the exact colors allowed. Number of
   colors total. "Every pixel is one of these flat values, no gradients."
5. **Rendering style constraints** -- be specific about what TO do AND what
   NOT to do. "Hard 1-pixel outline" AND "no anti-aliasing" AND "no smooth
   shading" AND "no highlights" AND "no gradients."
6. **Motion mechanics (for video)** -- enumerate poses or stages. Don't say
   "walk cycle"; say "pose A: right foot forward... pose B: legs together...
   pose C: left foot forward... pose D: legs together." The model needs the
   structure to mimic.
7. **Background / framing** -- enumerate what's there, what's NOT there
   (ground plane, horizon, shadow, border, text).
8. **Anti-pattern list** -- the failure modes you've seen in prior runs,
   negated. "Do NOT animate only one limb." "Do NOT translate the character
   across the frame." "Do NOT add pink anywhere on the subject."

For ref-anchored gen, ALSO enumerate "the character from the reference image:
[describe what the reference SHOWS]." The model's text branch dominates the
reference even when the ref is accepted -- the ref alone won't lock identity
without the text restating what's in it.

## Lock the right axis: scaffold WHAT'S CONSTANT separately from WHAT VARIES

A second-order failure mode emerges once you're scaffolding diligently:
over-locking suppresses the variation you actually need. Discovered on the
v3→v4→v5 walk-video iterations of the same KAERN Daemon canonical.

**v3** had hard-scaffolded identity (features, palette, silhouette, walk
mechanics) AND produced a real walk cycle, BUT the model silently introduced
flesh-tone face/hands inside the helmet visor. The model's "human warrior in
armor" prior asserted itself in the under-specified anatomy dimension.

**v4** added an explicit "ANATOMY LOCK" section ("anatomy matches the
reference EXACTLY") and "PALETTE LOCK" ("character uses ONLY these colors").
The flesh tones diminished -- but motion collapsed to a static T-pose battle
stance across ALL frames. The model interpreted "match the reference EXACTLY"
+ "do NOT alter the character design" as a global stillness lock, including
pose.

**v5** separated the two axes explicitly:

> APPEARANCE LOCK (what stays IDENTICAL to the reference across every frame):
> the character's species/anatomy, colors and palette, outline, silhouette
> proportions, helmet, chest emblem, weapon design, equipment. These DO NOT
> change.
>
> POSE VARIES (what CHANGES every frame): leg position, arm position, foot
> lift, sword angle, body lean. The character is WALKING -- limbs must
> visibly cycle through stride positions. A static front-facing stance with
> arms out is WRONG.

Same locks (palette, anatomy), but the prompt is now explicit about WHICH
axis is locked and which is required to vary. The model produced a real
walk cycle AGAIN, with identity preserved AND no flesh-tone bleed inside
the helmet.

**The principle:** when you lock the model, lock the axes that matter
(identity, palette, style) and explicitly RELEASE the axes that must vary
(pose, frame-to-frame motion, expression). "Match the reference EXACTLY" is
too coarse a lock -- the model can't tell which dimensions you meant.

Apply this to any generative task where output must vary along some axes
while staying invariant along others: code generation (lock API contract,
release implementation), document generation (lock structure, release
content), music generation (lock key/tempo, release melody), etc.

## Adjacent patterns

- **The anti-pattern list grows over time.** Every failure mode you observe
  becomes a new "do NOT" clause. Don't try to anticipate; iterate.
- **Generative models obey enumeration better than direction.** "Two horns,
  large head, square chest plate" works; "imp-like with horned features and
  some armor" doesn't. Enumeration leaves no room for interpretation.
- **Same rule for code generation, document generation, etc.** The lesson is
  about prompt construction, not about pixel art. The image/video case just
  makes the failure modes vivid.
- **Verify with a coherence montage.** When iterating prompts, always
  side-by-side the canonical against the new output to see what survived and
  what drifted. The harness's `sprite montage` is the operational form.

## Cross-links

- [[live-test-every-wired-api-surface-untested-code-in-agent-forward-tooling-is-silently-broken]]
  -- complementary discipline: live-test the wire, then live-test the prompt.

  -- the specific case in the xAI video endpoint that motivated this note.
- `projects/pascal-revival/gba/assets/sprite_lib/xai.py` -- the prompt
  templates (`sprite_prompt`, `walk_video_prompt`) implement this discipline
  with named sections and a strict argument schema.

