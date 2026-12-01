---
type: knowledge
created: 2026-05-08
updated: 2026-05-08
tags: [subagents, delegation, audits, verification, fidelity, precision]
---

# Subagent fidelity decays without source access

When delegating an audit to a subagent (`explorer`, `general-purpose`, etc.), the **shape and structure** of its findings are usually reliable; the **precise data** — exact CSS class strings, complete variant lists, line-numbered citations, mappings tables — is unreliable when the source it would consult is incomplete, deleted, or not in the agent's reading window. The agent will fall back to documentation, comments, and import surfaces, then **reconstruct** what it couldn't read directly. Reconstructions are often plausible, sometimes correct, and never to be trusted as canonical.

## The 2026-05-08 Taildown case

Both `materia/projects/taildown/` and the freshly-copied `opus/projects/taildown/` had `packages/compiler/` and `packages/shared/` source **deleted from the working tree** (uncommitted deletions in materia, propagated by `cp -r`). The explorer agent did its audit before the source was restored. It produced a competent ~1100-line document that was right about:

- The 19-plugin parser pipeline existing.
- The general shape of inline attributes, glass effects, and animations.
- The 14-behavior tree-shaken JS model.
- The CLI surface and output modes.
- Most of the high-level component categorization.

It was wrong about:

- The exact contents of `SHORTHAND_MAPPINGS` (it placed `primary`/`secondary`/`accent` there; they're in a separate `semantic-colors.ts` resolver).
- Grid shorthands being responsive (they're flat — `grid-3` → `grid grid-cols-3`).
- Glass shorthands emitting Tailwind backdrop-blur utilities (they emit Taildown-internal classes, with bespoke gradient-bordered CSS in `themes/glassmorphism.ts`).
- Callout having 13 type variants (source defines 7).
- The parser including `remarkDirective` (it doesn't — the in-house parser fully replaced it; `CLAUDE.md` is stale).
- Card defaulting to `elevated` (it defaults to `subtle-glass`).
- 32 components total (registry has 34: 32 imports plus `grid` and `container` defined inline).
- Attributes at start-of-line being treated as plain text (the parser explicitly supports leading-`{...}` as a fallback).

These errors are not the agent's fault. The agent flagged unverified items conscientiously. The errors are systemic to the genre: an audit that can't read the canonical artifact reconstructs it; reconstructions diverge from reality at exactly the points where reality is most surprising.

## The pattern

When delegating an audit, especially to a non-Opus model:

1. **Verify the agent can actually read the canonical sources.** If it reports "source not present," that's a precondition failure, not a result. Restore the source first, then re-run.
2. **Trust shape; verify data.** The agent's structural claims (this folder exists, this pipeline runs in this order, these categories of feature ship) are usually right. Tables of exact values, line numbers, complete enumerations — verify before propagating.
3. **The user's instruction "do you own audit before writing the skill" is a load-bearing discipline.** It is a deliberate hedge against this very failure mode. Honor it. Do the direct verification pass even if the agent's audit looks complete.
4. **Write the corrections explicitly.** A skill or downstream artifact built on an unverified audit will encode its errors. The first section of the verified audit should enumerate concrete claim-by-claim differences. Future readers (model and human) need to know which one is canonical.
5. **Preserve the original.** The explorer's work is still useful — it grounds the structural claims. Rename it, don't delete it. The verified audit references it for transparency.

## When to skip the verification

If the audit's downstream use doesn't depend on precision — orientation, scoping, decision-making at the path-selection level — then the explorer's output is sufficient. The Vitrum integration plan's *path recommendation* (Path 4) didn't need source-verified Taildown internals; it needed correct shape (Vitrum has react-markdown, Taildown has component fences, the aesthetics conflict). The verification matters only for the *precise* outputs: skill documentation, a schema, an exact line-number citation.

## The deeper signal

If a session is producing artifacts that will be read or relied on by future-you (a skill, a knowledge entry, a spec), the precision standard is high and verification belongs in the loop. If the artifact is a one-shot decision document the operator will read once and act on, the precision standard is lower and the explorer's structural correctness is enough.

The user-facing rule, in their own words on this session: *"explorer agents often miss things or make assumptions that bite us later as we have seen."*

## Related

- §0 — concrete corrections list
- — preserved original
- [[knowledge/architecture/sovereignty/authored-substrate-inscribes-the-authoring-agent-profile]] — adjacent: what models inscribe of themselves into the artifacts they produce
- [[knowledge/practices/instrument-contaminates-evidence-during-tool-mediated-investigation]] — different failure mode (the investigating tool's own footprint gets misread as a finding) but the same family: investigation tooling has a behavioral signature you must model before trusting what it reports
