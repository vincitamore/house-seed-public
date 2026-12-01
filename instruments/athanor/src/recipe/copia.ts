/**
 * Copia Recipe
 *
 * Single source, N parallel rewriters with different register constraints,
 * 1 evaluator selects the strongest variation or composes from the best parts.
 *
 * Named for Erasmus's De Copia — producing many expressions of the same idea
 * to find the best one. The forge fan-out/fan-in topology IS classical copia
 * enacted at architectural scale.
 *
 * Topology:
 *               ┌── Rewriter A (formal) ──┐
 *   Source ─────┼── Rewriter B (compressed) ──┼── Evaluator ── Selected
 *               └── Rewriter C (narrative) ──┘
 *
 * Skip-layer: PERMISSIVE — evaluator MUST read full outputs (the rewritten
 * texts), not just handles. In copia, the full expression IS the point.
 *
 * Layer 1 uses "{concern}" placeholder — the builder creates one rewriter
 * per entry in params.concerns[1]. Each concern is a register name.
 */

import type { RecipeDefinition } from "./types";

export const copia: RecipeDefinition = {
  name: "copia",
  description: "Single source, N parallel rewriters with register constraints, 1 evaluator selects the best variation.",
  skipLayerPolicy: "permissive",
  defaultModel: "opus",
  layers: [
    {
      index: 0,
      optional: true,
      agents: [
        {
          role: "gatherer",
          concern: "{source}",
          inputs: ["sources"],
          maxTurns: 6,
          optional: true,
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
          maxTurns: 8,
        },
      ],
    },
    {
      index: 2,
      agents: [
        {
          role: "synthesizer",
          concern: "evaluation",
          inputs: ["layer:1", "layer:1:full"],
          maxTurns: 8,
        },
      ],
    },
  ],
  promptOverrides: {
    analyst:
      `Rewrite the source material in a {concern} register. ` +
      `This is a copia exercise — produce a complete rewrite, not a summary. ` +
      `The register constraint shapes arrangement, diction, and emphasis ` +
      `without changing the underlying content.\n\n` +
      `Your full output should be the complete rewritten text. ` +
      `Your handle should capture: which register choices you made, ` +
      `where the material resisted the register (compression floor), ` +
      `and what the register revealed about the content.`,
    synthesizer:
      `Evaluate the rewriter variations and produce the best version. ` +
      `Read ALL full outputs (the rewritten texts) — in copia, ` +
      `the expression IS the point, not the handle summaries.\n\n` +
      `Your job is NOT to merge all variations into committee prose. ` +
      `Instead: select the strongest variation overall, OR compose ` +
      `a final version drawing the best passages from each.\n\n` +
      `In your handle, explain: which variation won (and why), ` +
      `what was borrowed from others, and where no variation was adequate.`,
  },
};
