---
name: sortes
description: Draw a random lens tuple to decorrelate a review, audit, or ideation pass from the model's default moves. Load BEFORE a repeat review/audit over the same substrate (fan-out reviews, dream-cycle lenses, coverage sweeps) where successive passes keep finding the same things, OR when brainstorming needs to escape the same handful of default angles. The picker (`bin/pick.ts`) draws N lenses from a catalog with an mtime cooldown so draws rotate; each consumer ends with a mandatory `not surfaced:` trail line. SKIP for a single first-pass review (the fixed house dimensions are fine cold) and for one-off lookups. NOT a review harness itself (it feeds one — /code-review, a workflow, an Agent wave); NOT ISDA (that MEASURES density; sortes DIVERTS attention).
allowed-tools: Read, Glob, Grep, Bash, Write, Edit
---

# sortes — decorrelation by external draw

Named for the *sortes* (the casting of lots). A sampler cannot decorrelate its own draws from within — the certifier of variety has to stand outside the thing varying (the ⊕-finite / Gödel-2 shape applied to diversity). `sortes` is that outside stander: a dumb PRNG over a catalog of attention-lenses, so a review/audit/ideation pass is forced into corners the model's default prior would skip.

Mechanism lifted from `latentwill/ideonomy-skill` (MIT); the lens catalog is our own. Diagnosis this treats: opus already owns it three ways — ⊢ estimative flame ("the mode of the prior is not the measure"), ("the consensus mode *is* the prior"), and the creative-collapse literature. Every prior house remedy was lattice-tier *reflex* — asking judgment to fix what is structurally a sampling problem. This is the missing external organ.

## §0 — SELF-UPDATING

A stale catalog decorrelates toward the wrong corners. Maintain in the same change that creates the fact:

- **A consumer's `not surfaced:` line names an angle no lens reaches, AND it generalizes** → add ONE new *primitive* lens to `lenses/` (the access-control lens was admitted this way on the skill's first live run). Promote DOWN into primitives, never UP into saved tuples — a named saved-combination re-installs the default the draw exists to break. This is why there is no `recipes/` dir and never will be.
- **A lens proves it never fires anything real across repeated draws** → it is the weakest candidate at the next revision; cut it (the catalog is a vocabulary of live moves, not an archive).
- **Coverage re-examination is itself a standing trigger.** Periodically (or when a review pass feels like it keeps missing a whole class), read the catalog against the candidate watch-list below and against the [[context/principle-lattice.md]] — a glyph that reduces to a concrete defect-finding question is a legitimate lens. The justification is ordinary, not special: the consuming subagent already HAS the lattice loaded (verified 2026-07-08 — Claude Code subagents inherit CLAUDE.md + the full lattice import, as OMP subagents do via `session-orient`; see [[knowledge/claude-tooling/subagents-inherit-claude-md-and-lattice-both-harnesses]]), but a *loaded* principle is background normativity, not a *foregrounded* review move — a lens turns ≡ from "the lens I judge through" into "go search operation-space-vs-sample right now," which the agent won't default to unprompted. Selective, never a bulk glyph-to-lens conversion (that is the ☉ vice).
- **The picker mechanics move** (Bun/fs API, mtime behavior) → re-verify `bin/pick.ts` against the installed surface (mechanics verified 2026-07-08).
- Dynamic state (which lenses are cooling, past draws, the live lens list) lives in the filesystem — `ls lenses/`, mtimes — NOT enumerated here; there is no log by design.

**Admission filter for a new lens.** Two modes, deliberately different:
- *Young-container curation* (the catalog is still small and under-exercised): a deliberate, bounded add is legitimate container work (⬚ — commit the frame at the right granularity) if the lens is genuinely *primitive* (not a combination of existing lenses) and *generalizes across substrates* (not one codebase). No exhibited gap required yet — the seed itself was authored this way.
- *Mature-catalog growth* (the catalog is exercised and broad): the same two criteria PLUS a real `not surfaced:` gap that exhibited the need. This is the steady state; without the exhibit, don't add.

**Candidate lenses — promote on an exhibited gap, not speculatively** (recorded so the judgment isn't lost; each still owes the mature-growth exhibit): lattice-derived — `primitives-vs-opinions` (◇, API/library design), `container-granularity` (⬚, schema/frame commitment), `external-dependence` (⊕, essential-operation reliance on outside services), `derived-state-ownership` (↻ vice — but check reducibility to `mutation-visibility` first); domain — `numeric-precision` (overflow/rounding/NaN/money-in-floats), `feature-interaction` (cross-feature emergent behavior), `testability` (does the change come with tests; can it be tested; do any assertions tautologically pass).

**Author lens bodies in plain behavioral English.** Each lens file is catted verbatim into every agent that draws it, so state the analytic move as a concrete search step ("confirm each operation checks who is asking and that they are allowed", "higher-impact operations") rather than a list of category nouns; a reviewer acts on a step, not on a vocabulary.

## §1 — The catalogs (sibling spaces)

Three **named sampling spaces**, one pick primitive. Do not blend them into a default union — code review, theorem/research discovery, and hardware/systems/kernel optimization are distinct operation-spaces; shared draws are wrong-corner variety.

| Space | Directory | How to select |
|-------|-----------|---------------|
| **Review** (default) | `lenses/` | bare `pick.ts` or `--space review` — defect / code-audit attention |
| **Ideation / discovery** | `lenses-ideation/` | `--space ideation` (or `--catalog .claude/skills/sortes/lenses-ideation`) — generative / mathematical / research attention (39 lenses, admission history in its README) |
| **Compute / kernels / systems** | `lenses-compute/` | `--space compute` (or `--catalog .claude/skills/sortes/lenses-compute`) — roofline, memory hierarchy, layout, fusion, scheduling, and hardware-native optimization moves (12 lenses, admitted for `/okc` and systems performance work) |
**Review catalog** (`lenses/*.md`) — each a short file: what it looks for + the questions that fire it. A couple dozen, code-review-oriented (error-paths, trust-boundaries, concurrency-interleaving, boundary-values, reversibility, negative-space, structural-correctness, access-control, …); the live list is `ls lenses/`, never enumerated here (it drifts). Two lenses foreground named house doctrine as a directed review move (the consuming subagent has the lattice loaded but won't fire a given glyph as a concrete search step unprompted): `negative-space` is the periodic-grid discipline — lay out the operations × cases grid, read each empty cell as a prediction; `structural-correctness` and `observability` are ≡ and ∮ reduced to defect-finding questions.

**Ideation catalog** (`lenses-ideation/*.md`) — research/discovery primitives (construct-the-missing, prior-scope, false-closure, work-backward, random-model-first, solved-analogue, change-the-engine, …); live list is `ls lenses-ideation/`. Consumed by [[skill://prokope]] on multi-arm research waves. Same admission filter; do not dump ideation bodies into `lenses/` (dilutes review draw mass, pollutes both domains). Note: this house's `pick.ts` keeps default `--n 3` for all catalogs — pass `--n` explicitly for wider ideation draws (pass `--n` explicitly for wider ideation draws).

**Compute catalog** (`lenses-compute/*.md`) — systems, compiler, serving, and GPU kernel optimization primitives (roofline-regime-split, hoist-across-the-horizon, eliminate-the-round-trip, single-launch-coordination, data-layout-inversion, algebraic-commutation, compact-the-active-support, hardware-native-atom, amortize-the-metadata, occupancy-vs-register-trade, speculative-fast-path, kill-the-phantom-work); live list is `ls lenses-compute/`. Consumed by systems performance waves where `lenses-ideation/`'s proof-oriented moves (`positivity-certificate`, `formal-statement-first`) skew toward theorem-proving rather than physical execution.

## §2 — Using it

```bash
# One draw (names + bodies), live cooldown:
bun bin/pick.ts

bun bin/pick.ts --n 5        # bigger draw
bun bin/pick.ts --print      # names only
bun bin/pick.ts --json       # ok-first envelope, for a workflow to consume
bun bin/pick.ts --seed 42    # deterministic, no mtime side-effect (tests/repro)
bun bin/pick.ts --dry-run    # read-only draw (skip mtime touch)
bun bin/pick.ts --ssot round-1  # String Seed of Thought (arXiv:2510.21150) SHA-256 seed + round-start cue
bun bin/pick.ts --domain coding # domain-gated filter: coding | creative | ops | research | general
bun bin/pick.ts --space compute  # review | ideation | compute
bun bin/pick.ts --catalog DIR    # explicit catalog path override
```

**Cooldown:** each non-seeded draw touches its picked files; a 1-hour half-life weights against re-drawing them, so a multi-draw session rotates across the catalog on its own. A fresh git checkout resets everyone's mtime uniformly → degrades to pure-random, which is the floor, not a failure.


### SSoT round-start pivot, domain gating & 0.72 Jaccard duplicate check

Adapted from `NVIDIA/AutoFA` (`70980d4`, Apache-2.0 / CC-BY-4.0) and `arXiv:2510.21150`:

- **String Seed of Thought (`--ssot <seed-or-round>`):** emits a deterministic task-irrelevant 64-char SHA-256 hex string plus a short round-start prompt cue (and skips mtime writes). Use once at the start of a round to pick an evidence-backed investigation pivot; never rerun per candidate, never invent derivations, and never weaken the review bar.
- **Domain-gated filtering (`--domain <coding|creative|ops|research|general>`):** prevents domain-specific priors (such as coding test-suite lenses) from misfiring on creative, ops, or research runs. Lenses may declare `domains:` in YAML frontmatter or `<!-- domains: ... -->`; untagged lenses use the picker's built-in domain map, and `general` admits only domain-neutral lenses. Default behavior without `--domain` is unchanged.
- **Near-duplicate hypothesis check (`Jaccard >= 0.72`):** before recording a fresh round hypothesis or failure mode, compare lowercased alphanumeric token sets (`len > 2`, minimum 4 tokens) against prior entries; `Jaccard >= 0.72` warns of a renamed twin so consumers deepen or repair the existing path instead of relabeling it.

## §3 — The trail contract (non-negotiable for consumers)

Whatever consumes a draw ends its artifact with a `not surfaced:` line naming the angles the draw did NOT reach. No trail, no real draw — it is the falsifiability check (∮ applied to method) AND the catalog-growth signal: a `not surfaced:` gap that generalizes is the next lens. On the smoke test two agents' trails independently converged on the same absent angle, which is protocol-falsification evidence one pass cannot generate.

## §4 — Deploying it in a review (the validated shape)

The exhibited-positive use: an N-agent review where each agent gets a distinct draw instead of the shared fixed prompt. Pre-register the arms and pass criteria before dispatch, dedup findings mechanically (file + line window), verify blind (refuters that don't know the arm, with an exhibit-quote-found gate), and count only confirmed findings. The 2026-07-08 smoke test over a small web app: control (5 identical prompts) reached mean pairwise Jaccard 0.559 — the mode collapse, live — while treatment (5 draws) hit 0.396 AND found more total confirmed defects (15 vs 11), 7 of them arm-exclusive. Decorrelation paid, it did not cost. **Note the control agents carried the full lattice loaded and still collapsed to 0.559** — a loaded principle-set does not decorrelate; external directed variance does. That is the whole thesis, demonstrated against lattice-equipped agents. Manifest:.

Provenance / attribution: — credit Grace Kind (gracekind.net), Patrick Gunkel, Ed Kennedy (`latentwill/ideonomy-skill`, MIT/CC-BY).

*Companions:* [[skill://isda]] (measures density; sortes diverts attention — the border) · [[skill://forge-master]] / [[skill://auriga]] (the review harnesses a draw feeds) · [[context/principle-lattice.md]] (⊢ estimative, ⊕ finite, ◇).
