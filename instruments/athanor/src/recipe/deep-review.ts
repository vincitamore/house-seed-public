/**
 * Deep Review Recipe
 *
 * Multi-perspective code/system review. Gatherers read source material,
 * then N analysts examine from different lenses (security, architectural
 * coherence, gaps/missing functionality). The synthesizer doesn't just
 * merge — it identifies tensions between perspectives as primary insight.
 *
 * Topology:
 *                     ┌── Analyst A (security)         ──┐
 *   Sources ── [L0] ──┼── Analyst B (architecture)       ──┼── Synthesizer
 *                     └── Analyst C (gaps & missing)     ──┘
 *
 * Skip-layer: RESTRICTIVE — analysts see overlapping material,
 * handles should capture essential divergences.
 *
 * Default concerns: security, architecture, completeness
 * Override via params.concerns[1] = ["your", "own", "lenses"]
 */

import type { RecipeDefinition } from "./types";

export const deepReview: RecipeDefinition = {
  name: "deep-review",
  description:
    "Multi-perspective review: N analysts examine source from different lenses, synthesizer identifies tensions between perspectives.",
  skipLayerPolicy: "restrictive",
  defaultModel: "opus",
  promptOverrides: {
    gatherer:
      `Read the source material thoroughly. You are preparing material ` +
      `for a multi-perspective review. Extract: code structure, ` +
      `design decisions (stated or implied), external interfaces, ` +
      `error handling patterns, and any assumptions the code makes. ` +
      `Flag anything that looks like a deliberate trade-off.`,
    analyst:
      `You are reviewing this system from the perspective of {concern}. ` +
      `Read the input handles and assess:\n` +
      `- What works well from this perspective\n` +
      `- What poses risk or concern\n` +
      `- What's missing that should exist\n` +
      `For each finding, rate severity (critical/moderate/minor) and ` +
      `propose a specific fix. Be opinionated — tensions between ` +
      `perspectives are valuable, not problems to avoid.`,
    synthesizer:
      `You have received reviews from multiple analytical lenses. ` +
      `Your primary job is NOT to merge them into a bland consensus. Instead:\n` +
      `1. TENSIONS — Where do perspectives conflict? (e.g., "lock this down" vs ` +
      `"keep it open for extensibility") These tensions ARE the insight.\n` +
      `2. CONVERGENCE — What do all reviewers agree on? (highest confidence findings)\n` +
      `3. BLIND SPOTS — What did NO reviewer catch? What falls between the lenses?\n` +
      `4. PRIORITY — A ranked action list that acknowledges the trade-offs.`,
  },
  layers: [
    {
      index: 0,
      optional: true,
      agents: [
        {
          role: "gatherer",
          concern: "{source}",
          inputs: ["sources"],
          maxTurns: 8,
        },
      ],
    },
    {
      index: 1,
      agents: [
        {
          role: "analyst",
          concern: "{concern}",
          inputs: ["layer:0"],
          maxTurns: 10,
        },
      ],
    },
    {
      index: 2,
      agents: [
        {
          role: "synthesizer",
          concern: "review-synthesis",
          inputs: ["layer:1"],
          maxTurns: 10,
        },
      ],
    },
  ],
};
