/**
 * Translation Batch Recipe
 *
 * Formalized version of the ad-hoc Gracián translation pipeline.
 * N parallel scholar-translators process source texts, each producing
 * LaTeX output. A distiller produces the Translator's Note from
 * observation blocks scattered across the translations.
 *
 * Topology:
 *   Source A ── Scholar-Translator A ──┐
 *   Source B ── Scholar-Translator B ──┼── Distiller (Translator's Note)
 *   Source C ── Scholar-Translator C ──┘
 *
 * Skip-layer: PERMISSIVE — each translator covers unique source material.
 * The distiller needs access to full outputs to extract observation blocks.
 *
 * Sources: individual chapter/section files to translate.
 *
 * Key differences from generic gather-synthesize:
 * - Gatherers act as scholar-translators (higher max_turns, WebSearch tool)
 * - Distiller reads FULL OUTPUTS (skip-layer), not handles
 * - No synthesizer layer — translations are independent, only the
 *   Translator's Note needs cross-translation awareness
 */

import type { RecipeDefinition } from "./types";

export const translationBatch: RecipeDefinition = {
  name: "translation-batch",
  description:
    "Parallel scholar-translators process source texts, distiller produces Translator's Note from observation blocks.",
  skipLayerPolicy: "permissive",
  defaultModel: "opus",
  promptOverrides: {
    gatherer:
      `You are a scholar-translator. Read the source text and produce ` +
      `a faithful interlinear translation.\n\n` +
      `REQUIREMENTS:\n` +
      `- Preserve the original sentence structure as much as English allows\n` +
      `- Use the paracol two-column layout (original left, translation right)\n` +
      `- Mark difficult passages with \\marginpar observation notes\n` +
      `- Include a brief section header comment for each major division\n` +
      `- Write LaTeX output ready for compilation\n\n` +
      `OBSERVATION BLOCKS: When you encounter a passage that is particularly ` +
      `interesting, ambiguous, or reveals something about the author's method, ` +
      `add a marginal observation note. These will be collected into the ` +
      `Translator's Note by a downstream agent.\n\n` +
      `Write the full translation to your output file. The handle should ` +
      `contain: section title, word count, number of observation notes, ` +
      `and any unresolved translation difficulties.`,
    distiller:
      `Read the FULL OUTPUTS from all translator agents (not just handles). ` +
      `Extract all observation notes (\\marginpar blocks) and compose them ` +
      `into a coherent Translator's Note.\n\n` +
      `The Translator's Note should:\n` +
      `1. Group observations thematically (not by chapter order)\n` +
      `2. Identify the author's characteristic rhetorical devices\n` +
      `3. Note recurring translation difficulties and how they were resolved\n` +
      `4. Highlight passages where the original resists direct translation\n` +
      `5. Be written in warm scholarly voice — exploratory, not authoritative\n\n` +
      `This is the human-facing artifact. Make it worth reading independently.`,
  },
  layers: [
    {
      index: 0,
      agents: [
        {
          role: "gatherer",
          concern: "{source}",
          inputs: ["sources"],
          maxTurns: 15,
          extraTools: ["WebSearch"],
        },
      ],
    },
    {
      index: 1,
      optional: true,
      agents: [
        {
          role: "distiller",
          concern: "translators-note",
          inputs: ["layer:0:full"],
          maxTurns: 10,
        },
      ],
    },
  ],
};
