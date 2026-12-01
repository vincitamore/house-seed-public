---
type: knowledge
created: 2026-10-05
updated: 2026-10-07
tags: [officina, pencil, drawing, photograph, construction, charter, sovereignty, method]
---

# Drawing from a photograph: by construction, not transfer

The method the officina pencil drawer reached on 2026-10-05, working on `2026-inheritance` (an old hand and a newborn's
fist, p1 to p14). It follows the operator's charter
the reference is consulted, the drawing is constructed, and the artist's choices are the drawer's own.

## What failed, in order (each is a lesson in `projects/officina/lessons.tsv`)

- **Chasing the photo's tone** (p1): 98 % of the stroke length was fill driven by the per-pixel difference from a
  target. The result read as a filtered photo; a blurred photo scores better on any likeness measure.
- **Filling the reader's tonal shapes with decided values** (p2-p4, L069): shapes cut from the photo's tones stay
  blobs, whatever value they are given. Deciding the value is not enough when the shape was never decided.
- **Taking the reader's proposals on trust** (p6, L070): proposed accents landed as specks; a ground shadow sat in the
  corners (p13, L073).
- **A wrong authored outline** (p14, L074): the old hand's first outline swallowed a wedge of blanket, so every layer built on it read as a blocky slab. Trace an outline on a 1:1 gridded crop and check it over the photo before building on it; re-check candidate ids after re-reading a plan (they move).
- **Rendering instead of drawing** (p6-p18, L076): the old hand was an inflated 3D volume lit by computation and filled with about 10^5 stipple marks. A CG render in pencil texture; the operator called it atrocious. Every pass tuned the renderer (keys, ridges, grain) and deepened the basin. The baby, built from chosen lines with a light touch, read as a hand throughout.
- **One line for several forms** (p24): the three curled fingers under one bottom contour read as a hand with its fingers cut off. Each form gets its own end.
- **Joining two traces by guesswork** (p29, L077): the pinky's underside and the side of the hand, traced apart and bridged, made a lobe the photo does not have. Where one edge turns into another, trace the turn as one curve. Two hatches that only meet leave a hairline of paper (tapered stroke ends), so one runs past the other.
- **Drawing a form as a line** (L071): veins drawn as lines read as hairs. A vein is a ridge with a lit side and a
  shadow side.

## The ruling (2026-10-07): geometry measured, judgment drawn

. Sight-placed geometry (p19-p31) read "like a
middle schooler drew it": ten points per contour, each a few pixels off, so every shape was generic. Accurate shape is
not photocopying (academies copy shape exactly: Bargue, sight-size); the artist is in selection, line quality, value
design and handling. So:

- **Geometry is measured.** `pencil/measure_forms.py` snaps the drawer's rough lines to the photo's edge, valley or
  ridge (dynamic programming with a smoothness cost) and writes them to a data file the batch reads. Where the tools
  fail, the operator's or drawer's mark is `fixed` geometry: a form lit by bounce light against a light ground (its
  edge is faint), a form beside its own cast shadow (the shadow is taken as form; clip it with an `OUTSIDE` polygon).
- **Tone is a keyed squint study.** The tool measures the form's values blurred about 2 mm on a 1 mm grid. The drawer
  maps them through a key curve (soft posterize into planes, lights paper, darkest about 0.34) and hatches one
  continuous field, with a crossing layer in the deepest shadow. Hard-edged bands left it washed out (p32-p33), and an
  uncompressed key crushed it to a smudge (p34).
- **Veins are tonal:** a lift on the ridge and a darker flank, inside the value field. A paper channel cut through the
  hatching reads as white scratches.
- **Detail is chosen by a stated rule** from the reader's measured crease candidates (in focus, inside the form, off
  its contours, not on out-of-focus parts).
- `pencil verify --ref-swap` stays byte-identical: no photo pixel becomes a mark.

## What reached the best result (p53, 2026-10-07)

Hatching was the recurring failure (p43-p50): one hatch layer reads as a flat silhouette, posterized planes as a
poster, cross-hatching as a mechanical mesh and a halftone, and per-form hatching as a diagram or scratches. What read:

1. **Forms first.** Each form (each finger, the thumb, the back) gets its own axis; the hand is partitioned among them,
   and each is modelled as its own volume (lit side, core on the far side, reflected light at the edge). One tone field
   over a whole hand dissolves its fingers (L081).
2. **Values from the measured squint, through the drawer's key** (about 80 %), blended with the per-form roundness
   (about 20 %).
3. **Laid in short, soft, graded marks** (`ctx.c.field`, three layers across each form's axis, the third only in the
   darks), the manner the baby was drawn in and the operator found convincing. Both hands in one manner.
4. **Crevices as the darkest accents, lights lifted by eraser**, light measured contours.
5. **Every fade continuous in both coordinates**: a branch in a fade draws a hard edge (L082).

## What works (earlier, still standing)

1. **The reader measures and proposes; it never decides.** `officina pencil plan` writes measurements (keys,
   proportions, light) and candidates (contours with edge classes, shadow and cast shapes, accents), each with an id.
2. **Draw it the way masters draw a hand** (Ingres, Degas): a few contours, stated on the shadow side and let go
   toward the light; paper for the lights; parallel hatching only in the shadow shapes. The contours, crevices, veins
   and shadow shapes are traced by sight on gridded, contrast-stretched crops (2x where a joint swells), drawn as
   curves (centripetal Catmull-Rom), never polylines, and checked over the photo before
   anything is built on them (the piece's `reference/old-hand.mjs`). Each finger gets its own end, and each crevice
   between fingers is stated.
3. **Hatching is decided, not rendered.** `ctx.m.hatch` lays parallel wrist strokes in a shape the drawer drew, at one
   angle for the whole hand (the right hand's "/"), with pressure from the drawer's value field. The hatching thins out at
   the shape's edges, except along a named contour. It breaks where a lit ridge stays paper: a vein is a paper ridge
   with a soft line on its shadow side. Use a blunt upright point (2B worn by earlier work, no sharpening). In this
   sim a sharp point engraves, and a tilted hold lays grit and vertical striations.
4. **The value key is the drawer's,** lighter than the camera's where the drawing needs air. Texture (old skin's
   creases) is laid by statistics, a few short marks per square centimetre, never read from the photo.
5. **Lines are chosen one by one,** from the candidates, while looking at an overlay of their ids on a crop. Each
   line's weight is decided by which side of its form it bounds: stated on the shadow side, let go on the lit side.
6. **Small decisive marks are placed by sight:** nails, fingertip ends, the crevice at the meeting as a graded line.
   A fist reads by its tips.
7. **Every batch states its intent and decides its elements** (`intent`, `decide(plan)`, `ctx.as`). Mistakes are
   corrected with an eraser, or answered with a fresh sheet. `officina pencil verify --ref-swap` proves that no photo
   pixel reached a mark.

## Open (as of p53)

- The old hand is a plain drawing, lighter than the photo's weight; its age (loose skin, the knuckles' wrinkles) is
  only suggested.
- The baby keeps its earlier construction (inflated volume with chosen lines); it reads, but it is drawn in a
  different hand from the old one.

**The same photograph, both methods, measured (2026-10-07, ).** One agent drew one generated photograph of a beached dinghy twice. By construction (`2026-beached-dinghy` p5) it made clean decided lines and the wrong shape: the dark transom was missing and the interior was one mass. In reference mode (`2026-beached-dinghy-ref` r4) it got the masses right (the transom, the full range, the cast shadow joined) and made no drawing: a mottled, blurred photocopy that beat p5 on the judges in 8 of 10 regions, because the judges reward photo likeness. The same agent's reference-mode owl had succeeded because that reference was itself a pencil drawing. **Copying a drawing's values yields a drawing; copying a photograph's values yields a smudge.** The value structure has to come from the photograph, and the marks from decisions; the open step is a method that does both at once.

Tools: `projects/officina/pencil/macros.mjs` (hatch, line), `drawplan.mjs`; `construct.mjs` (inflate, field, shape) is kept for the baby and for studies;
`pencil/construct.py` and `see_photo.py` (the reader). The piece's working notes are in
`projects/officina-atelier/pieces/2026-inheritance/NOTES.md`. Campaign:.
