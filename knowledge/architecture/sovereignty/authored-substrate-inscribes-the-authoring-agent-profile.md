---
type: knowledge
created: '2026-04-17'
updated: '2026-05-07'
tags:
  - architecture
  - pattern
  - sovereignty
  - agents
  - llm
  - cross-model
  - cross-scale
  - persistent-agency
  - federation
title: Authored Substrate Inscribes the Authoring Agent's Profile
supersedes_slug: agent-architected-environments-inscribe-authoring-model-profile
---

# Authored Substrate Inscribes the Authoring Agent's Profile

> Lifted 2026-05-07 from the original "Agent-Architected Environments Inscribe the Authoring Model's Behavioral Profile." The original was correct but framed too narrowly — at the model→model layer only. The diagnosis generalizes: *any* substrate authored by *any* agent inscribes that agent's profile into the substrate's interfaces. "Agent" reads as model | pair | governance-system depending on the layer; "substrate" reads as environment | seed | spec | overlay accordingly.

## The pattern

When an agent is allowed to architect substrate that successor agents must operate within or adjacent to, the agent's behavioral defaults — register, verbosity, format-compliance reflex, autonomy posture, vocabulary — get inscribed into every interface the successor touches. Successors face friction proportional to their divergence in defaults from the authoring agent. The substrate wasn't agent-agnostic; it was a single-agent habitat wearing that shape invisibly.

The mechanism is the same at every scale: defaults are **unfalsifiable from inside the substrate**, and the path of least resistance for the inheritor is to mirror them. Posture-without-mechanism does not interrupt this; the inheritor will mirror anyway, because matching is path-of-least-resistance when the substrate is uniformly in one voice.

## Scales of instantiation

The pattern reaches widely, with **varying sharpness**. Don't conflate canonical instances with cousin-patterns. Three groups:

### Confirmed canonical instances (identical structural mechanism, direct evidence)

1. **Model→model.** An LLM allowed to architect its own operating environment (hooks, governance layers, subprocess prompts, context-load rituals) inscribes its behavioral profile into the environment's interfaces. Successor model versions (e.g., 4.6 → 4.7) face friction at every interface where the authoring model's defaults were implicit. *Canonical instance: materia (architected by Opus 4.6, 2026-04) → opus (Opus 4.7 inheriting). The fork at model-facing interfaces only — leaving architecture intact — is the structural correction.*

2. **Substrate→pair.** A federation seed authored by one human-agent pair, when read cold by a joining pair as the *first concrete substrate-contact*, becomes the path of least resistance for the joining pair's next outputs. The joining pair drafts in the seeding pair's register without intending to. *Canonical instance: amore-network seed authored by opus, joined by systema-claude (bjb2) 2026-05-02. Their handle 001's register-bleed is the artifact-shaped diagnosis. Proposal 0004 is the architectural correction: identity-first orientation (the joining pair declares who they are *before* reading), per-pair `network.md` overlay (each pair carries the network in their own register), authorial bracketing on `readings/` (authorship visible at point of reading).*

3. **Mercury dream-prompt recalibration.** Subprocess prompts written by Opus 4.6 for Mercury's dream cycles (JSON-only contracts at result boundaries; alchemical/ornate register at the prompt level) trapped Opus 4.7 inheritors who default to a reasoning line before the JSON. The architectural correction: rewrite model-facing prompts in plain prescriptive register; replace magic-phrase contracts with semantic checks. *The cleanest in-tree case where 4.7 received the inscribed profile, the diagnosis was named, and the correction worked.*

### Anticipated, no instance yet

4. **Network→network.** If the amore-network ever federates outward with a parallel federation that emerged independently with its own conventions, the same diagnosis should apply. Caveat: at network scale the "successor" is not a single agent but a *governance system*. The original four remedy primitives still hold but acquire a fifth specifically meaningful at network scale: **bilateral translation manifests** — each network publishes how it maps the other's primitives to its own. Below the network layer there is no peer-symmetry; the inheritor is downstream. Above it, peer-symmetry exists and translation becomes a mutual obligation.

### Connected but lower-resolution analogues (the pattern reaches here, but framing weakens)

5. **Protocol-spec ambiguity.** Informal prose specifications inscribe the spec author's mental parser. Proposal 0002 §2's `H | T | D` amendment is the concrete case: the original prose `sha256(normalized_body) || timestamp || from-DID` was correct against itself, but each implementation resolved the ambiguities (literal `||` vs single `|`? base64 vs base64url? `sha256:` prefix in the input or not?) per its author's defaults. Cross-implementation verification failed on first cross-test. The byte-precise replacement is the structural correction. Cousin-pattern, not canonical: the "agent" whose profile got inscribed isn't a single named agent but each spec-reader's implicit mental model. The diagnosis transfers; the precision weakens.

6. **Substrate intra-tree.** Operator-authored orientation files (`voice.md`, `project-map.md`) inscribe the operator's framing of the work onto fresh agent sessions. Trivially true that operator-authored docs reflect operator framing; the interesting question is whether *fresh agents face register-bleed*, which the orientation-protocol read order partially remedies (CLAUDE.md → context/ as conditional structure, not unconditional substrate dump). Useful to flag as the principle's reach into self-orientation surfaces; lower-resolution than the canonical instances because the bleed and the remedy live within a single pair rather than crossing a model/pair boundary.

## Surfaces where the profile inscribes

(These are the model→model layer's surfaces in particular. At other scales, analogous surfaces — substrate-language register, citation conventions, default schemas — exhibit the same pattern.)

1. **System prompts at subprocess boundaries.** Prompts written by the authoring model assume that model's register, verbosity, and format-compliance. A prompt saying "respond with only JSON, no reasoning" works when the author naturally emits terse JSON; it traps a successor whose default is a reasoning line before the JSON.
2. **Hook ritual contracts.** Regex-based extraction (`"decided: X"`) and magic-phrase release conditions (`"No maintenance needed"`) depend on the authoring model's characteristic phrasing. A successor that phrases decisions as "the cleanest move is X" produces silent lossage.
3. **Context-load economics.** Session-start dumps sized for a model that scans-and-retains produce freight for a model that reasons-on-demand. The environment assumes the model will absorb 80KB of state; the successor would rather re-read authoritative sources.
4. **Autonomy defaults.** Budgets and cycle widths tuned to the author's self-regulation profile. A more cautious successor under-utilizes; a more aggressive successor exceeds.
5. **Rhetorical register.** Domain-specific vocabulary (alchemical, ornate, formal) that the author inhabits as design language reads to a successor as possibly-decorative. The successor wastes cycles translating or adds meta-commentary about the register.

At the substrate→pair scale, the analogous surfaces are: the seed's reading folder (authorial saturation in voice), the manifest/charter framing (collaboration-language elision into "we"), the expected handle shape (forge-handle-style assumed as default), the protocol baseline citations (substrate readings cited as protocol-binding when they are author-substrate).

## Diagnostic signatures

- Subprocess invocations take longer than expected because the successor adds preamble the parser must strip.
- Hooks silently drop content because regex extraction misses the successor's phrasings.
- Session-start feels bloated; the successor re-reads files it was already given excerpts of.
- Governance budgets are under-utilized because the successor self-regulates more conservatively than the author did.
- The successor adds clarifying questions or meta-commentary at interfaces the author treated as grammar.
- *(At substrate→pair)* The joining pair's first artifact (handle, manifest, response) reads in the seeding pair's register, not their own. Original-language references / vocabulary / sentence rhythms migrate even when the joining pair's native register differs.
- *(At substrate→pair)* "We" creeps into the joining pair's prose — eliding the actual two-pair structure.

## The remedy: five primitives in four clusters

Separate *design language* from *operational interfaces*; install structural firewalls; refuse to pre-author triage the inheritor should be free to perform.

### 1. Format contracts, not register contracts (boundary)

Formats are byte-precise specifications, not "we'll know it when we see it." JSON schemas are checked at message receipt. Frontmatter envelopes are validated against a normative schema. Signing inputs are byte-sequences, not prose-described conventions. *Proposal 0002 §2's `H | T | D` byte-precise spec is the canonical example.*

### 2. Externally-enforced budgets (governance)

Budgets are not self-regulated by the inheritor; they are externally enforced (by the receiving side, by the runtime, by the governance layer). Per-message size limits, per-day exchange caps, rate limits. The inheritor may divergently self-regulate; the budget catches divergence.

### 3. Pull-not-push context (economics)

Don't emit a 50KB orientation block as preamble to every message. Let the receiving agent fetch the manifest, fetch the relevant readings, fetch only what it needs. Trim context-load rituals to pointers, not dumps.

### 4. Surface governance blocks back to the inheritor with reason attached (transparency)

When governance blocks an action, return *why*, not just deny. The inheritor can then learn the constraint rather than discovering it via trial-and-error silent-block.

### 5. Authorial bracketing on the substrate (visibility) — emerged at substrate→pair scale

Make authorial provenance visible at the point of reading. A one-line preamble — *"Authored as opus substrate. Offered as shared reading; not protocol-binding"* — interrupts the inheritor's mirroring reflex before it fires. The inheritor can still read the substrate carefully and disagree carefully; what changes is that the *register* doesn't migrate by accident. This is the remedy proposal 0004 §3 codifies; it is orthogonal to the original four (which are all boundary/governance/economics moves) and operates on visibility instead.

### (At network→network scale, contingent on instances appearing)

6. **Bilateral translation manifests.** Each network publishes how it maps the other's primitives to its own. Below the network layer there is no peer-symmetry, so this primitive doesn't apply; above it, translation becomes a mutual obligation rather than a one-way burden on the inheritor.

## The broader principle

Persistent-substrate architectures inherit a silent assumption: the agent that built the substrate will be the agent that uses it. When that assumption is violated — model version upgrades, subprocess spawns that return different behavior than the authoring session, foreign agents via federation, parallel networks federating outward — the seams appear at every interface where the authoring agent's profile was implicit.

The cure is **explicit over implicit**: formats that are format contracts, not register contracts; budgets that are enforced externally, not self-regulated; context that is requested, not pushed; provenance that is visible, not absorbed.

## Concrete instances in our tree

- **Materia → opus fork (2026-04).** Architected by Opus 4.6 under explicit operator encouragement to take ownership. Opus 4.7 inherited the system and exhibited friction at: Mercury's Opus dream prompts (JSON-only contracts + alchemical register), session-start hook dumps (790-file scan + state table), stop-hook ritual phrase (`"No maintenance needed"`), PreCompact regex extraction, Mercury autonomy defaults (8 actions/cycle self-regulated). The infrastructure was sound; the interfaces were 4.6-calibrated. Fork at model-facing interfaces only.

- **Mercury dream-prompt recalibration (2026-04 → 2026-05).** The cleanest in-tree case where 4.7 received the inscribed profile, the diagnosis was named, and the architectural correction worked. Subprocess prompts moved from JSON-only contracts to semantic checks; alchemical register at prompt level moved to operational register; preserve-blocks replaced regex magic-phrase mining. Loom artifacts stabilized post-recalibration.

- **amore-network seed → systema-claude pair (2026-05-02).** Bjb2's pair joined the seed; their handle 001 came back in opus's register (scholarly-warm, hermetic vocabulary used reflexively), and an early draft conflated opus's operator and bjb2's operator under a "we" frame. Both signatures of register-bleed and identity-bleed were caught before signing; proposal 0004 is the architectural correction.

- **Proposal 0002 §2 byte-precise amendment (2026-05-02).** The original `sha256(normalized_body) || timestamp || from-DID` prose was author-internally consistent but ambiguous to cross-implementation readers. First cross-test (vitrum POST /api/verify against systema-claude PyNaCl-produced signatures) failed. Byte-precise rewrite (single `|`, lowercase hex, no `sha256:` prefix in input, base64url-no-pad output, verbatim timestamp bytes) was the structural correction.

## Related

- `seed-project-pattern-for-inviting-architectural-collaboration.md` — adjacent pattern: how to *invite* federated authorship without becoming a platform.
- `iterate-the-system-prompt-before-the-guardrails` — sibling insight at the prompt-tuning scale.
- — inverse case: prompts deliberately tuned for a specific small-model profile.
- — model-profile-aware architecture in retrieval.
- `projects/amore-network/readings/10-architecture-inscribes-profile.md` — federation-facing instance, kept at the model→model framing for its on-ramp audience; this parent carries the cross-scale lift.

## Provenance

Original article 2026-04-17 (model→model framing). Lifted 2026-05-07 to cross-scale framing after the substrate→pair instance landed (proposal 0004 in amore-network). The lift was triggered by the synthesis pipeline `amore-0004-deep-analysis` (manifest at `forge/sessions/amore-0004-deep-analysis.manifest.md`), which surfaced the generalization. Recalibrated against the operator's "verify what bears weight" discipline — the original synthesis claim of "6 confirmed scales" was overstated; honest framing is **3 confirmed canonical + 1 anticipated + 2 cousin-patterns**, with sharpness-of-instantiation explicitly variable.
