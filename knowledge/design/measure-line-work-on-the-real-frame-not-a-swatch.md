---
type: knowledge
created: 2026-09-25
updated: 2026-09-25
tags: [art, engraving, measurement, image-metrics, standards, evidence, officina]
---

# Measure line work on the real frame, not a swatch

A print-quality metric computed on a synthetic swatch says nothing about the pictures the swatch was drawn to stand for. Measure frames of the shipped work, at one normalized long side, before any number becomes a gate or an argument.

## The exhibit

The expressive-craft design pipeline scored a house "engraving idiom" at 1.19 bits of tonal entropy against 5.9–7.7 for master prints (Dürer, Rembrandt, Goya), and rejected the idiom as a house default on that number. The number went into two intermediate designs, the final synthesis and a status report to the operator.

The 1.19 came from `agent_idiom_swell.png`: one ellipse of crisp separated hatch lines on white. It was not a frame of the film. Run through the same function (`measure_array` in `forge/output/expressive-craft-toolkit/reference/measure_prints.py`), frames of the shipped 1080p music video measure:

| Frame | Entropy (bits) | Midtone | Global R | HF anisotropy |
|---|---|---|---|---|
| swatch (744 px crop) | 1.19 | 0.000 | 0.63 | 7.5 |
| film, t = 55.5 s | 6.74 | 0.349 | 0.24 | 6.5 |
| film, t = 100 s | 6.77 | 0.371 | 0.31 | 8.6 |
| masters (band) | 5.9–7.7 | | < 0.30 figured | < 5 |

Measured twice, independently: by the Grok critical reviewer, and by the orchestrator on a frame the reviewer did not use. The film sits **inside** the master entropy band. It fails on **anisotropy** (too much of its high-frequency energy runs in one direction), and it fails to the eye as flat colour with sparse hatching. The metric and the eye describe different failures, and the design had used a number that described neither.

## Two traps, one cause

1. **The swatch is not the picture.** A test patch isolates one variable by removing everything else: paper, flat fills, anti-aliasing, the other objects in the frame. Every one of those contributes mid-greys, so the patch's tonal statistics are those of a patch.
2. **Resampling moves line work and not tone.** Lanczos-resampling to a 1024 long side moved the masters' entropy by hundredths (Melencolia 7.72 → 7.66) and the swatch's from 1.19 → 4.94, inventing a midtone of 0.095; a naive parallel hatch went 0.94 → 5.33. The measurement script never normalized size (it only thumbnails above 1400 px), so the bands were measured at 589–1400 px, with no plate between 900 and 1199. On separated thin lines, entropy measures the sampling grid as much as the drawing.

The cause: entropy is a tonal statistic, and crisp line work has almost no tone until something (scale, blur, a codec, the rest of the frame) makes some.

## The rule

- **Measure the artifact that ships**, a frame of the film or a page of the print, not a patch made to stand for it. Use lossless stills where possible; an h264 frame carries the codec.
- **Normalize to one long side** on both sides of any comparison, and publish the long side with the band.
- **Do not gate line work on entropy.** Orientation coherence (R) and high-frequency anisotropy carry the flag for "one hatch angle over everything"; entropy does not.
- **A number cited against a style needs its object named**: swatch, crop, frame or plate, and the size it was measured at. A figure passed on without its object is how a patch statistic becomes a verdict on a film.

Related: (one probe, one claim); the design itself: §1–2.3.
