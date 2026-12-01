---
type: knowledge
created: 2026-05-11
updated: 2026-05-11
tags: [architecture, sovereignty, federation, amore-stack, sigillum, extraction, canonical, reconciliation]
---

# Dual-canonical reconciliation discipline for extracted federation substrate

> When opus's `instruments/sigillum/` and the extracted `amore-stack/crates/sigillum/` BOTH receive direct edits — opus when a federation slice drives a change, amore-stack when its workspace is the natural place for the change — neither is unambiguously canonical. This is the dual-canonical posture chosen 2026-05-11. It is a deliberate trade: it accepts the cost of reconciling drift in exchange for not forcing every federation-driven edit through a cross-repo dance. The discipline below makes the trade workable; without it, the next sync picks a direction by accident and silently overwrites the trailing tree.

## Context: the extraction polarity inverted

The 2026-05-04 federation extraction (`tasks/completed/extract-federation-stack-to-amore-stack-repo.md`) moved sigillum, pelicanus, and tessera out of `opus/instruments/` into `amore-stack/crates/`. The original intent was straightforward: amore-stack becomes canonical for public federation work; opus keeps a working copy for in-tree federation slices; sync flows opus → amore-stack via subtree splits or direct edits in amore-stack.

By 2026-05-11 a dream cycle observed that canonical sigillum was AHEAD of opus working-tree by ~52 lines. Extraction polarity had inverted: amore-stack was leading on substrate changes (the natural place for public-API edits, structured-error refactors, etc.); opus was trailing.

Operator chose **Option C: dual-canonical with reconciliation discipline** over (A) declaring amore-stack canonical and forcing all edits there, or (B) reasserting opus-canonical with periodic backports. The reasoning: federation slices in opus often need substrate edits that are inseparable from the slice work; routing every such edit through amore-stack first would couple slice tempo to public-API review cadence. Conversely, public-facing structural work in amore-stack often benefits from a clean PR cycle that opus's monolithic working-tree can't provide.

## The discipline

Three rules. All three are mandatory; relaxing any one degrades the discipline into "pick the most recent timestamp," which is silent overwrite by another name.

### Rule 1 — Explicit canonical-bias annotation per change

Every commit that touches `instruments/sigillum/` (opus) or `crates/sigillum/` (amore-stack) must declare which side is canonical FOR THIS CHANGE in the commit message:

```
Canonical: opus      # change originates in opus; amore-stack will follow
Canonical: amore-stack  # change originates in amore-stack; opus will follow
Canonical: both      # change is identical content needed in both; mirror-merge expected
```

This is the same pattern as `Co-Authored-By:` — metadata in the commit footer that downstream sync tools can grep. Without this annotation, a future sync run cannot tell intent.

### Rule 2 — Reconcile within 7 days of either-side commit

Drift beyond a calendar week is unsafe — the cognitive cost of mentally diffing two trees grows nonlinearly, and the chance of a third commit landing on one side mid-reconciliation increases. The reconciliation procedure is asymmetric:

- **opus-canonical commit** → run `scripts/sync-sigillum-to-amore-stack.sh` (or its successor) within 7 days; verifies tree-equality of `instruments/sigillum/` and `amore-stack/crates/sigillum/` post-sync.
- **amore-stack-canonical commit** → run `scripts/sync-amore-stack-to-sigillum.sh` (or its successor) within 7 days; same verification.
- **Canonical: both** → commit the same hunk on both sides in the same session; verify tree-equality immediately.

If 7 days pass without reconciliation, file `inbox/investigations/sigillum-dual-canonical-drift-<date>.md` and treat as a structural breach to resolve before further substrate edits.

### Rule 3 — No silent edits to the trailing side during reconciliation

When reconciling drift, do NOT take the opportunity to "fix while you're in there" — that creates a third commit with mixed provenance (some opus-canonical, some amore-stack-canonical, some discovered-during-merge). Reconciliation is mechanical sync ONLY; any additional changes go through a separate commit cycle with its own canonical annotation.

This rule prevents the "drift hide" failure mode: someone notices a substrate gap during reconciliation, fixes it inline, and the fix has no canonical attribution. The next sync inverts polarity again because the trailing side now has the only copy of the fix.

## What this is NOT

- **Not a path to free-for-all.** Dual-canonical does not mean "both sides can change anything anytime." It means BOTH sides are CANDIDATE canonical for SOME changes — Rule 1's annotation specifies which.
- **Not a permanent posture.** The expectation is that once amore-stack stabilizes (v0.2 or beyond), the natural pull will be toward amore-stack-canonical and opus-trailing. Dual-canonical is the right discipline for the transition window where both surfaces are still iterating on substrate.
- **Not a substitute for a sync tool.** The discipline assumes `scripts/sync-sigillum-*.sh` (or equivalent) exists or will be written; without an automatable reconciliation step, the 7-day rule degrades to "operator remembers." If the sync tool doesn't exist yet, write it before the next substrate change ships.

## Audit query

To find current drift between opus and amore-stack sigillum:

```bash
diff -r instruments/sigillum/ ../amore-stack/crates/sigillum/ | head -40
```

If the diff is non-empty, check the most recent commit in each tree touching the divergent files; the `Canonical:` annotation on each tells you which side leads. If neither has the annotation, the drift predates this discipline and the operator-arbitrated reconciliation is needed.

## Why this matters more than the trade implies

The pattern generalizes beyond sigillum. Pelicanus and tessera have the same shape — extracted to amore-stack but still resident in opus. The same dual-canonical posture will surface for them as soon as either tree iterates. Writing this discipline once (and naming the rule set so commits can cite it) is cheaper than re-deriving it three times.

The deeper principle: **extraction does not automatically inscribe canonical direction**. The shape of "where edits naturally happen" is determined by the work, not by the extraction event. Treating extraction as automatic canonical-handoff is the cognitive trap that produced the 52-line drift. Naming the dual-canonical posture explicitly is what makes the trade visible — and therefore safe to make.

## Related

- `tasks/completed/extract-federation-stack-to-amore-stack-repo.md` — the extraction event (Phases 0/1/2/6 shipped 2026-05-04).
- — the failure mode this discipline prevents.
- [[canonical-specs-and-projection-documents-need-explicit-graduation-discipline]] — the analogous pattern for specs (not code).
- `tasks/pelicanus-tessera-identity-reconciliation.md` — sibling cleanup work in the same extraction perimeter.
- `forge/sessions/dream-2026-05-09T07-28-03-dream-digest.manifest.md` — origin of the sigillum-drift observation (Tier 1 decision).
