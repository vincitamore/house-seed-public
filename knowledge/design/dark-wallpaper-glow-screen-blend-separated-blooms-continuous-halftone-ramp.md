---
type: knowledge
created: 2026-08-25
updated: 2026-08-25
tags: [design, wallpaper, pillow, rendering, braille, halftone, house]
---

# Dark-field glow: screen-blend separated blooms; dense halftone needs a continuous ramp

Learned rebuilding the house wallpaper renderer.

1. **Alpha-compositing two warm tints over a dark field makes mud.** Gold over
   rose via `Image.composite` produced a brown ellipse. Light adds; use
   `ImageChops.screen` through each mask, and keep the two blooms spatially
   separated (gold behind the crown, rose behind the heart) so they never
   overlap at full strength.
2. **A "halo" that is an opaque blurred copy of the mark is a smear.** Blur the
   RGBA mark, then screen it at ~30% alpha with a tight radius (~1.5× dot
   pitch). It reads as luminance, not a second blurry logo. Anything showing
   *through the dot gaps* of a dense mark becomes a hot core — tune bloom and
   halo down until the interior is quiet.
3. **8-bit gradients band on a near-black field.** Add ±5 film grain
   (`Image.effect_noise`, centred at 128 and added) before the blooms.
4. **A quantized band file that looks fine at 7 rows stair-steps at 22.** When
   the braille grid is dense, keep the band file only as a zone map
   (crown vs heart) and interpolate the colour per dot row within the zone.
5. **Render dots at native pitch, then LANCZOS down** — never upscale a small
   mark; the `dot/gap/radius` parameters exist so the mark is drawn at the size
   it will be shown.

Related: · (the dot/gap pitch arithmetic for the same braille marks in raster).
