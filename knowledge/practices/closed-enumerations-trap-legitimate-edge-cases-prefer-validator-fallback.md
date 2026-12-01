---
type: knowledge
created: '2026-05-21'
updated: '2026-05-21'
tags:
  - tooling
  - cli-design
  - prompt-engineering
  - argparse
  - sprite-pipeline
  - validation
title: Closed enumerations trap legitimate edge cases — prefer validator + fallback
---

# Closed enumerations trap legitimate edge cases — prefer validator + fallback

## Pattern

Tooling that hardcodes a "valid values" enumeration — `argparse choices=[...]`, fixed prompt clauses, fixed template branches — treats the *common* case as the *whole* case. When a legitimate edge case appears, the operator can't pass it through the validated path and is forced into a route-around: `--template raw`, manually constructed prompts, custom one-off scripts. The workaround generates the very anti-pattern the acceptance criteria explicitly forbid ("no kind requires `--template raw` for default workflows").

The shape is: closed-set validation up front, with no provision for "valid but not enumerated."

## How it surfaced (2026-05-21 sprite-pipeline shore-up)

Two instances landed in the same session, same root cause:

1. **argparse `--target-tile` was `choices=["8x8", "16x16", "16x32", "32x32", "32x64", "64x64", "96x96", "128x128"]`.** When generating a nine-slice source where each baked cell needed to be 8x8, the natural source size for 3-cells-wide-at-16-source-px-per-cell was 48×48. Argparse rejected `--target-tile 48x48`. The model-facing prompt templates already had `.get(target, fallback)` fallbacks for any size — but the CLI parser blocked the call before it got to the template. Workaround was `--template raw`.

2. **`ui_icon_prompt`'s opening clause hardcoded "axis-aligned (no rotation), shape only -- NOT a character, NOT a figure."** When the icon was a cursor (legitimately diagonal), the model interpreted "axis-aligned" as a hard constraint and produced a weird square-blob "body" + arrow composite. Diagonal icons are a normal category — cursors, chevrons, slashes, lightning bolts — not an edge case.

Both fixes had the same shape: replace closed-set with predicate + fallback.

```python
# Before — closed set
g.add_argument("--target-tile", choices=["8x8", "16x16", ...], default="32x32")

# After — validator with parse rule + fallback in downstream template
g.add_argument("--target-tile", type=_validate_target_tile, default="32x32")
# template:
chunkiness_clause = {"8x8": ..., "16x16": ...}.get(target, fallback_clause)
```

```python
# Before — hardcoded clause
"A UI icon, axis-aligned (no rotation), shape only -- NOT a character"

# After — clause conditional on user input
"A UI icon, shape only -- NOT a character. The shape's orientation
 (axis-aligned, diagonal, rotated) matches what the FEATURES clause
 describes; cursors and chevrons are diagonal, menu arrows and buttons
 are axis-aligned."
```

## When closed sets are correct

Closed enumerations aren't wrong by default. They're correct when:

- The set is **structurally bounded** by the system (`--resolution {1k, 2k}` is bounded by the API; the model literally rejects other values).
- The set is **single-axis safety-critical** (a video `--mode {t2v|i2v|r2v}` is bounded by the API's mode handling).
- The cost of an unenumerated value is **silent corruption** (cannot fall back safely).

They're wrong when:

- The downstream code already has a fallback (`.get(key, fallback)`) but the upstream parser refuses to let unknown keys through. The closed set is redundant with the fallback AND blocks legitimate uses.
- The enumeration was authored before all valid uses were known and now treats "I didn't think of it" as "it's invalid."
- The operator can articulate WHY their value should work and the system has no principled reason to reject it.

## The fix shape

For each closed enumeration, ask:

1. **Does the system actually break on unenumerated values?** If yes, keep the closed set (and emit a clear error citing the constraint). If no, this is a candidate for opening.
2. **Is there a downstream fallback already?** If yes, the closed set is redundant — switch to validator.
3. **What's the failure mode when the wrong value passes?** If it's structurally caught downstream (parse error, runtime check), validator+fallback is fine.

For prompt-template clauses, the equivalent question: **does the clause apply to the common case or every case?** If it's the common case (axis-aligned icons), make it conditional on FEATURES; don't hardcode it.

## Why this matters

A tool that rejects legitimate use cases trains its operators to route around it. Once enough operators route around the tool, the tool's invariants no longer hold (every `--template raw` invocation is invariant-free) and the tool's value approaches zero. The structural fix is cheaper than the social fix.

This is the same shape as the principle (║): when the tool resists a valid use, strengthen the tool — don't route around. Closed enumerations that block valid uses ARE the route-around generator.

## Sibling pattern

The deeper pattern is **"defaults that exclude valid edge cases"**: any default that treats absence-of-information as "must be common case" rather than "leave the rule open" generates the same trap. Hardcoded prompt clauses, restrictive type signatures, closed-world ontologies, fixed schema enums — all have the same failure mode.

## Cross-links

- [[live-test-every-wired-api-surface-untested-code-in-agent-forward-tooling-is-silently-broken]] — the validation-discipline this practice supports
- [[hard-scaffold-generative-prompts-when-fidelity-matters-sparse-prompts-surrender-the-output-to-the-model-s-defaults]] — the scaffolding doctrine; this practice constrains how to scaffold without over-constraining
- `projects/pascal-revival/gba/assets/sprite.py` — the harness this lesson refactored
- `projects/pascal-revival/gba/assets/sprite_lib/xai.py` — the templates the lesson tightened
- `tasks/shore-up-asset-pipeline-tooling-gaps-and-iterate-prompt-engineering.md` — the work that surfaced both instances
