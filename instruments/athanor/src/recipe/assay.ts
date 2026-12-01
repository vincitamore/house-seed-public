/**
 * Assay Recipe
 *
 * N analysts examine the same input from different analytical angles,
 * 1 synthesizer reconciles, optional distiller produces final artifact.
 *
 * Topology:
 *                     ┌── Analyst A (angle 1) ──┐
 *   Sources ── [L0] ──┼── Analyst B (angle 2) ──┼── Synthesizer ── [Distiller]
 *                     └── Analyst C (angle 3) ──┘
 *
 * Skip-layer: RESTRICTIVE — analysts see overlapping material,
 * so handles should capture essential divergences. Full outputs
 * only if unable to proceed.
 *
 * Layer 0 (gatherers) and Layer 3 (distiller) are optional.
 * Layer 1 uses "{concern}" placeholder — the builder creates
 * one analyst per entry in params.concerns[1].
 */

import type { RecipeDefinition } from "./types";

export const assay: RecipeDefinition = {
  name: "assay",
  description: "N analysts examine the same input from different angles, 1 synthesizer reconciles.",
  skipLayerPolicy: "restrictive",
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
          concern: "synthesis",
          inputs: ["layer:1"],
          maxTurns: 8,
        },
      ],
    },
    {
      index: 3,
      optional: true,
      agents: [
        {
          role: "distiller",
          concern: "{concern}",
          inputs: ["layer:2"],
          maxTurns: 5, // Raised from 3 per terminal-node recovery
          optional: true,
        },
      ],
    },
  ],
};
