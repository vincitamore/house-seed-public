/**
 * Gather-Synthesize Recipe
 *
 * N gatherers fan out over source material,
 * 1 synthesizer fans in over their handles.
 *
 * Topology:
 *   Sources ──┬── Gatherer A ──┐
 *             ├── Gatherer B ──┼── Synthesizer ── Final Output
 *             └── Gatherer C ──┘
 *
 * Skip-layer: PERMISSIVE — synthesizer may read full outputs
 * if handles are insufficient (because gatherers compress
 * unique, non-overlapping sources).
 *
 * The layer 0 agent slot uses "{source}" placeholder — the builder
 * creates one gatherer per source file in params.sources.
 */

import type { RecipeDefinition } from "./types";

export const gatherSynthesize: RecipeDefinition = {
  name: "gather-synthesize",
  description: "N gatherers fan out over source material, 1 synthesizer fans in over their handles.",
  skipLayerPolicy: "permissive",
  defaultModel: "opus",
  layers: [
    {
      index: 0,
      agents: [
        {
          role: "gatherer",
          concern: "{source}",
          inputs: ["sources"],
          maxTurns: 6,
        },
      ],
    },
    {
      index: 1,
      agents: [
        {
          role: "synthesizer",
          concern: "synthesis",
          inputs: ["layer:0"],
          maxTurns: 8,
        },
      ],
    },
  ],
};
