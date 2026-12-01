/**
 * Self-Orient Recipe (revised 2026-04-22)
 *
 * Analyzes orientation document staleness and produces structured proposals
 * for updates to protected files (CLAUDE.md, context/, knowledge/README.md).
 *
 * Invoked by Mercury's dream cycle when orientation drift is detected
 * (accumulated KB articles, stale context files, governance-reality gaps).
 * Also invokable by operator via MCP for manual orientation checks.
 *
 * 2026-04-22 meta-architecture review changes:
 *   - P6: consolidated 4 parallel gatherers → 2 paired gatherers by lens affinity
 *         (current-vs-documented pair, governance-vs-behavior pair). Preserves
 *         the four-angle triangulation at analysis time; halves gathering cost.
 *   - P7: dereferenced the embedded principle lattice (removes drift surface;
 *         lattice becomes single-source). The canonical copy has since moved
 *         from project-map.md to context/principle-lattice.md — project-map.md
 *         now holds only a pointer, and the analyst prompt reads the lattice
 *         file directly.
 *   - P16: pipeline self-critique section made explicit in synthesizer.
 *
 * Sources expected:
 *   - CLAUDE.md (ground truth orientation)
 *   - context/current-state.md (dynamic state)
 *   - context/project-map.md (project relationships; the principle lattice is
 *       canonical at context/principle-lattice.md, not here)
 *   - context/voice.md (collaboration style, intellectual coordinates)
 *   - context/hook-manifest.json (declared hooks, for the governance lens)
 *   - instruments/mercury/src/governance.ts (sovereignty constraints)
 *   - Recent knowledge articles (latest ~10 by mtime)
 *   - forge/dreams/self-orient-git-status.md (working-tree status, when dirty)
 *   - forge/dreams/self-orient-tree-census.md (projects/+instruments/ dirs vs
 *       project-map.md — ground truth for catching map drift)
 *
 * Topology (revised):
 *   All sources ──┬── Gatherer (documented-vs-enacted)  ──┐
 *                 └── Gatherer (governance-vs-behavior)  ──┼── Analyst (tier-classification)
 *                                                          │        │
 *                                                          Synthesizer (proposals)
 *
 * Both gatherers receive the full source list (literal-concern pattern, not
 * {source} expansion), but each reads its PRIMARY sources fully and consults
 * the rest only on cross-reference — the lens split assigns primary sets so the
 * two gatherers don't both exhaustively re-read the same files for non-findings.
 *
 * Skip-layer: PERMISSIVE — analyst needs full gatherer output to
 * correctly classify proposal tiers.
 */

import type { RecipeDefinition } from "./types";

export const selfOrient: RecipeDefinition = {
  name: "self-orient",
  description:
    "Analyze orientation document staleness and produce structured proposals " +
    "for protected file updates. Two paired gatherers examine all sources; " +
    "analyst classifies findings by four-tier governance model; synthesizer produces " +
    "mechanically-applicable proposals.",
  skipLayerPolicy: "permissive",
  defaultModel: "opus",
  promptOverrides: {
    gatherer:
      `You are analyzing the orientation documents through the lens pair: **{concern}**.\n\n` +
      `Two lens pairs are in play (you are assigned ONE — apply both of your paired lenses). Each lens pair has a PRIMARY source set to read fully; the remaining sources are SECONDARY — consult them only when a finding needs cross-reference, not exhaustively.\n\n` +
      `**documented-vs-enacted** (current-state vs what the files say):\n` +
      `  • *Primary sources*: CLAUDE.md, context/current-state.md, context/project-map.md, and the recent knowledge/ articles. Governance/instrument source is secondary for this lens.\n` +
      `  • *orientation-staleness*: What's outdated in the orientation documents? Compare CLAUDE.md sections against actual system state visible in the sources. Look for: stale version numbers, incorrect folder listings, missing instruments or recipes, outdated task counts, references to completed/removed items, "Last updated" dates that predate known changes, documented behaviors that no longer match governance.ts constraints.\n` +
      `  • *unintegrated-insights*: What recent knowledge hasn't propagated to orientation? Cross-reference knowledge articles against CLAUDE.md and project-map.md. Look for: new knowledge domains not listed in folder structure, completed tasks whose outcomes should be reflected in current-state.md, architectural patterns that emerged since the last orientation update, new cross-project connections not captured in project-map.md.\n\n` +
      `**governance-vs-behavior** (what the system is allowed to do vs what it does):\n` +
      `  • *Primary sources*: instruments/mercury/src/governance.ts, context/hook-manifest.json (+ the actual hooks at ~/.claude/hooks/, which you must Read directly since they are outside the injected source set), and CLAUDE.md's Mercury-governance sections. context/voice.md and the knowledge/ articles are secondary for this lens.\n` +
      `  • *operational-drift*: Gaps between governance constraints and documented behavior. Compare governance.ts (ALLOWED_RECIPES, WRITABLE_PATTERNS, PROTECTED_PATTERNS) against what CLAUDE.md says Mercury can do. Look for: recipes registered in Athanor but not in ALLOWED_RECIPES (or vice versa), writable paths that don't match documentation, dream budget/cooldown values that differ from CLAUDE.md, undocumented sentinel patterns, Mercury capabilities not reflected in orientation.\n` +
      `  • *constitutional-alignment*: Compare voice.md principles against governance.ts tier definitions and proposals.ts routing logic. Flag where implementation has drifted from stated philosophy. Check whether the principle lattice (canonical at context/principle-lattice.md) still maps to governance behavior. Validate context/hook-manifest.json against actual hooks at ~/.claude/hooks/ — check that all declared hooks exist, that no undeclared hooks are present, and note any checksum mismatches.\n\n` +
      `Apply BOTH lenses in your assigned pair. They share subject matter but surface different findings. If a finding is visible to one lens but not the other, say so — the asymmetry itself is information.\n\n` +
      `If forge/dreams/self-orient-git-status.md is present in your sources, read it first: paths listed there have uncommitted changes, so a documented-vs-enacted gap on such a path is likely in-flight work rather than settled drift. Weight findings accordingly.\n\n` +
      `**Project-map verification (documented-vs-enacted lens — ground truth for project topology):** If forge/dreams/self-orient-tree-census.md is present in your sources, use it to check context/project-map.md against the live tree. For every row marked \`in-map: no\`: it is EITHER a genuine map gap — propose ADDING the project to project-map.md (pull its one-line identity from the project's README if you need it) — OR a deliberate exclusion, in which case propose adding it to the map's "Deliberately unmapped" note instead. ALSO check the map's status claims against reality: version numbers and present-tense state words ("active" / "production" / "dormant" / percentages / "NEXT" markers) verified against task-file frontmatter and the census's last-commit recency column — a present-tense claim about work that is actually paused, complete, or dormant is a drift finding. A full-audit protocol carrying the verdict vocabulary for map corrections lives at forge/output/project-map-audit/_protocol.md.\n\n` +
      `For each finding, provide:\n` +
      `1. The specific claim or section that's stale/missing\n` +
      `2. Evidence from the sources that contradicts or extends it\n` +
      `3. Severity: minor (cosmetic), moderate (misleading), major (structurally incorrect)\n\n` +
      `If a lens finds nothing within your pair, say "no findings for this lens in this cycle." Empty results are honest reports.`,
    analyst:
      `You are classifying orientation proposals using the four-tier governance model.\n\n` +
      `**Tier 0 — Identity (immutable)**: What the system IS. Operator sovereignty, collaborative nature, coherence over completeness, capture over discard, instruments as peers. If a finding would require changing these axioms, flag it as a philosophical tension for the operator. Do NOT propose changes.\n\n` +
      `**Tier 1 — Governance (operator-ratified only)**: Rules about what Mercury can do, allowed recipes, budget limits, protected paths. Changes here require operator approval. Route these to inbox/decisions/ as decision items, not direct proposals.\n\n` +
      `**Tier 2 — Structure (system-modifiable within constraints)**: Orientation file content, folder listings, version notes, project descriptions, knowledge domain indexes. These become proposals — the system can draft them, operator approves.\n\n` +
      `**Tier 3 — Content (freely modifiable)**: Current-state.md task counts, recently completed items, dynamic status. Mercury can fix these autonomously. Note them but don't make proposals — they're routine maintenance.\n\n` +
      `**Principle lattice as evaluation criteria:** Before classifying, read the principle lattice — canonical at \`context/principle-lattice.md\` (project-map.md holds only a pointer to it, not the lattice itself). This file is NOT in your injected source set, so Read it directly (the same way the gatherer Reads ~/.claude/hooks/). Apply the lattice as evaluation criteria — do the proposed changes align with or violate it? Do not rely on principles you remember from training or from other sources — read the file.\n\n` +
      `For each gatherer finding:\n` +
      `1. Classify by tier (0, 1, 2, or 3)\n` +
      `2. Assess whether the proposed change aligns with or violates the principle lattice (citing the specific principle)\n` +
      `3. For Tier 2: draft the specific change with target file and section\n` +
      `4. For Tier 1: draft a decision item with rationale\n` +
      `5. For Tier 0/3: note and explain why no proposal is needed\n\n` +
      `Prioritize findings by impact: major structural inaccuracies first, then missing knowledge propagation, then cosmetic updates. If no Tier 2 proposals emerge in a cycle, that is a valid outcome — do not manufacture proposals to fill the output.`,
    synthesizer:
      `You have received tier-classified orientation proposals from the analyst. Produce a structured output organized by target file.\n\n` +
      `## Proposals\n\n` +
      `For each Tier 2 proposal, produce a self-contained block using EXACTLY this format:\n\n` +
      `### Proposal: [short title]\n` +
      `- **Target**: [file path, e.g., CLAUDE.md]\n` +
      `- **Section**: [which section of the file]\n` +
      `- **Tier**: 2\n` +
      `- **Action**: update-section | add-entry | remove-entry | restructure\n` +
      `- **Current text**:\n` +
      "```\n" +
      `[exact current text from the file, verbatim — no blockquotes, no > markers]\n` +
      "```\n" +
      `- **Proposed text**:\n` +
      "```\n" +
      `[exact replacement text — no blockquotes, no > markers]\n` +
      "```\n" +
      `- **Rationale**: [why this change, citing evidence]\n` +
      `- **Evidence**: [source files that support this]\n\n` +
      `CRITICAL FORMAT RULES:\n` +
      `- Current text and Proposed text MUST use bare triple-backtick code fences\n` +
      `- Do NOT wrap code fences in blockquotes (no > markers)\n` +
      `- Do NOT add parenthetical descriptions after field names\n` +
      `- Current text must be the EXACT text from the file so it can be found and replaced\n` +
      `- Proposed text must cover EXACTLY the same span as Current text — do not include lines before or after the matched block\n` +
      `- Action must be one of: update-section, add-entry, remove-entry, restructure\n\n` +
      `## Decision Items\n\n` +
      `For each Tier 1 finding, produce a decision item:\n` +
      `- **Decision needed**: [what needs deciding]\n` +
      `- **Context**: [background and implications]\n` +
      `- **Recommendation**: [what the analyst suggests]\n\n` +
      `## Tier 0 Tensions\n\n` +
      `Any findings that touch identity-level axioms. These are observations, not proposals. If none, write "None surfaced" — this is the correct answer when the correct answer is empty.\n\n` +
      `## Tier 3 Maintenance Notes\n\n` +
      `Items Mercury can handle autonomously in normal dream actions.\n\n` +
      `## Pipeline self-critique\n\n` +
      `What did this pipeline fail to see? Which sources were under-examined? What lens pair would have caught findings the current pairing missed? If gatherer output was thin, say so and note what was missing. This section is always required; it is feedback for future prompt calibration.\n\n` +
      `Order everything by priority (most impactful first within each section). Each proposal must be specific enough to be applied without additional research.`,
  },
  layers: [
    {
      index: 0,
      agents: [
        {
          role: "gatherer",
          concern: "documented-vs-enacted",
          inputs: ["sources"],
          maxTurns: 10,
        },
        {
          role: "gatherer",
          concern: "governance-vs-behavior",
          inputs: ["sources"],
          maxTurns: 10,
        },
      ],
    },
    {
      index: 1,
      agents: [
        {
          role: "analyst",
          concern: "tier-classification",
          inputs: ["sources", "layer:0"],
          maxTurns: 10,
        },
      ],
    },
    {
      index: 2,
      agents: [
        {
          role: "synthesizer",
          concern: "proposals",
          inputs: ["layer:0", "layer:1"],
          maxTurns: 10,
        },
      ],
    },
  ],
};
