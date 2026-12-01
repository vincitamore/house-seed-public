---
type: knowledge
created: 2026-05-20
updated: 2026-05-20
tags: [architecture, patterns, context-engineering, orientation, single-source, hooks, sovereignty]
---

# Inline the Normative, Defer the Referential

> A surface you *act from* should be loaded; a surface you *look up* should be pointed to. The cut between "load it" and "link it" is not size or recency — it is **normative vs. referential**.

## The pattern

When designing what arrives in an agent's context at orientation (session-start hooks, system prompts, preambles), the scarce resource is attention, so the reflex is to keep everything terse and behind pointers ("read on demand"). That reflex is right for *referential* content — topology diagrams, tech-stack tables, status counts, anything you consult *when a specific task makes it relevant*. It is **wrong for normative content** — the value system, the principles, the lens through which every judgment fires. A pointer defers a lens. A deferred lens is a lens that often doesn't fire, because following the pointer is conditional on the agent already suspecting it's relevant — and the whole point of a normative substrate is that you can't know in advance which judgment needs it.

**Test for promotion to inline:** *Is this content something I reason from on every decision, or something I retrieve for particular decisions?* The former is normative → inline. The latter is referential → pointer. Most of a project map is referential; its principle lattice is normative. Splitting a single document along this seam (inline one section, link the rest) is sharper than promoting or demoting the whole file.

## The companion discipline: derived surfaces extract at runtime

Inlining normative content into a *generated* surface (a hook's output, a compiled prompt) creates a temptation to hardcode a copy. Don't. A hardcoded copy is a dual-store with no write-invariant — it drifts silently the moment the canonical source is edited. The inlined surface must **extract from the single source at runtime** (regex the section, read the file), so editing the canonical document propagates automatically. This is Σ→1 (one source) and ⊕ (the surface tracks the source, not a frozen echo of it) applied to context engineering.

## Keep the preconditions honest

Editing a generated surface usually touches integrity machinery — checksum manifests, validation hooks. Promotion is not done until those are reconciled in the same change (recompute the hash, update the manifest, record the decision in the doctrine doc). Leaving a stale checksum turns a clean change into a silent broken precondition that the next integrity scan flags as tampering. See [[knowledge/architecture/patterns/fail-loud-preconditions-federation-surfaces]] for the general shape.

## Worked instance

2026-05-20: the opus `session-start-orient` hook was changed to inline the **principle lattice verbatim** from `context/project-map.md` (preamble through "Lattice growth discipline"), while the rest of the project map stayed behind its pointer. Rationale: the lattice is the normative substrate; topology/stacks/maturity are referential. The hook extracts the `## Principle Lattice` section at runtime (single-source preserved), `context/hook-manifest.json`'s sha256 was recomputed, and `CLAUDE.md`'s orientation-surface discipline recorded the `(a)`/`(b)` promotion test. Cost: ~1KB → ~13KB orientation block — a deliberate trade, spending context budget so the lens loads rather than waits.

## Correction: the hook-stdout path hits a hard 10K cap — use a memory import

2026-05-20 (same day, later): the runtime-extraction-into-hook mechanism above **silently failed**. SessionStart hook output is hard-capped at **10,000 characters** in Claude Code — and the cap applies uniformly to plain stdout, the JSON `additionalContext` field, and `systemMessage`; it is **not configurable** by env var or setting. The lattice is ~13KB, so the hook's emission was truncated to a ~2KB preview with the remainder spilled to a `tool-results/*-stdout.txt` file. The full lattice never entered context — the exact failure the "inline the normative" pattern exists to prevent. A deferred-behind-a-file-pointer lens, reintroduced by the very mechanism meant to load it.

**Resolution — load normative substrate via CLAUDE.md memory import, not hook output.** CLAUDE.md (and the memory files it `@`-imports) are loaded in full at launch with **no** equivalent cap. The fix: the lattice now lives in its own canonical file `context/principle-lattice.md`, imported into CLAUDE.md with an `@context/principle-lattice.md` line (path resolves relative to the importing file; imports recurse up to 5 hops; project-internal imports raise no approval dialog). The hook emits only dynamic counts (well under 10K). Single-source is still honored — one canonical copy, imported not duplicated.

**Generalized rule:** *static* normative substrate that must load in full belongs in the **memory/CLAUDE.md import** path, not in hook output. Reserve hook output for *dynamic* content (counts, current branch, pending items) and keep each hook's total emission under 10K. If a hook wants to surface large static content, it should emit a small pointer and let a memory import carry the payload. (Note: this supersedes the "derived surfaces extract at runtime" companion above *for content that exceeds the cap* — runtime extraction into a hook is correct only while the result stays under 10K.)

**Sequencing caveat (process, not platform):** the canonical lattice copy in `context/project-map.md` was **not** removed when the standalone file was created — other agents (e.g. `instruments/athanor/src/recipe/self-orient.ts`, which reads the `## Principle Lattice` section of project-map.md as evaluation criteria) still read it there. Migrating a single-source home requires adjusting consumers *before* deleting the old location; doing the deletion first is a drastic change to shared substrate that should be surfaced to the operator, not taken unilaterally. The standalone file + import is *my* (the session agent's) orientation surface; project-map remains canonical for the other consumers until they are migrated deliberately.

## Tensions / when not to apply

- **Budget ceilings are real.** Inlining a large normative surface every session is a standing cost. Apply only to content that is genuinely normative *and* genuinely consulted broadly; a "normative" doc that is actually a checklist for one task type is referential in disguise.
- **Orientation-surface caps still bind.** Inlining is not a loophole around a five-surface cap; it's pushed, not read, so it doesn't consume a *file* slot, but it does consume attention. Record the decision against the same discipline that governs file surfaces (see `CLAUDE.md` → "On orientation surface discipline").

## Related

- [[knowledge/architecture/sovereignty/authored-substrate-inscribes-the-authoring-agent-profile]] — the orientation surface is where the authoring model's profile is most visible
- [[knowledge/architecture/patterns/fail-loud-preconditions-federation-surfaces]] — the precondition-honesty companion
- Project-map principle lattice: Σ→1 (single source), ⊕ (self-sovereignty / surface tracks source), ∮ (visibility)
