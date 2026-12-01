/**
 * Chunk-Synthesize Recipe
 *
 * Token-budget partitions large source files into N chunks,
 * one gatherer per chunk, with hierarchical fan-in synthesis
 * when chunks exceed maxChunkFanIn.
 *
 * Topology (small file, ≤5 chunks):
 *   Source ──chunk── Gatherer 1 ──┐
 *                    Gatherer 2 ──┼── Synthesizer
 *                    Gatherer 3 ──┘
 *
 * Topology (large file, >5 chunks, auto-inserted intermediates):
 *   Source ──chunk── Gatherer 1-5  ──┐
 *                    Gatherer 6-10 ──┼── Intermediate 1 ──┐
 *                    Gatherer 11-12 ─┘   Intermediate 2 ──┼── Final Synthesis
 *                                        Intermediate 3 ──┘
 *
 * Skip-layer: PERMISSIVE — synthesizers may read full outputs
 * since chunks compress non-overlapping sequential content.
 *
 * Format-aware: JSON files split on structural boundaries (category/object level),
 * prose/markdown on paragraph boundaries, YAML on top-level keys.
 */

import type { RecipeDefinition } from "./types";

export const chunkSynthesize: RecipeDefinition = {
  name: "chunk-synthesize",
  description: "Token-budget partition large files into chunks with hierarchical fan-in synthesis.",
  skipLayerPolicy: "permissive",
  defaultModel: "opus",
  layers: [
    {
      index: 0,
      agents: [
        {
          role: "gatherer",
          concern: "{chunk}",
          inputs: ["sources"],
          maxTurns: 6,
          chunkBudget: 32000,
          chunkOverlap: 500,
          maxChunkFanIn: 5,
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
