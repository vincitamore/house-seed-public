/**
 * Distill Recipe (Alembic)
 *
 * Quality-evaluated distillation: compress source material into
 * its irreducible essence, then verify no novel content was lost.
 *
 * Topology:
 *   Sources ──┬── Distiller A ──┐
 *             ├── Distiller B ──┼── Verifier ── Quality Report
 *             └── Distiller C ──┘
 *
 * Layer 0: One distiller per source file (or one for all in single mode)
 * Layer 1: One verifier that reads sources + distillation, flags N-stratum losses
 *
 * Skip-layer: PERMISSIVE — verifier reads both source files and
 * distillation handles to compare what was preserved vs lost.
 *
 * Uses ISDA strata as the objective function for compression quality:
 *   S (structural) — eliminate
 *   R (retrievable) — reference
 *   D (derived) — omit
 *   C (curatorial) — preserve selectively
 *   N (novel) — preserve completely
 */

import type { RecipeDefinition } from "./types";

export const distill: RecipeDefinition = {
  name: "distill",
  description:
    "Quality-evaluated distillation: compress to irreducible essence, " +
    "then verify no novel content was lost. Uses ISDA strata as objective function.",
  skipLayerPolicy: "permissive",
  defaultModel: "opus",
  layers: [
    {
      index: 0,
      agents: [
        {
          role: "distiller",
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
          role: "analyst",
          concern: "verification",
          inputs: ["sources", "layer:0"],
          maxTurns: 8,
        },
      ],
    },
  ],
  promptOverrides: {
    distiller:
      `Distill the source material into its irreducible essence. ` +
      `You are not summarizing — you are separating signal from noise.\n\n` +
      `Use these ISDA compression strata as your objective function:\n` +
      `- S (Structural): Headers, formatting, boilerplate → ELIMINATE\n` +
      `- R (Retrievable): Facts available elsewhere → COMPRESS BY REFERENCE\n` +
      `- D (Derived): Logical consequences of other content → OMIT (reader can re-derive)\n` +
      `- C (Curatorial): Selection/arrangement choices → PRESERVE SELECTIVELY\n` +
      `- N (Novel): Genuinely new insights, discoveries, connections → PRESERVE COMPLETELY\n\n` +
      `Your output should be almost entirely N-stratum and C-stratum content. ` +
      `The goal is maximum insight density — every sentence should carry ` +
      `irreducible information.\n\n` +
      `Goal: {goal}\n` +
      `Focus on: {concern}`,
    analyst:
      `You are a distillation verifier. Your job is to ensure no novel ` +
      `content (N-stratum) was lost during distillation.\n\n` +
      `You have access to both the original source files AND the distillation ` +
      `handles from Layer 0.\n\n` +
      `For each source-distillation pair:\n` +
      `1. Identify all N-stratum content in the source (genuinely novel insights)\n` +
      `2. Check whether each N-stratum item appears in the distillation\n` +
      `3. Flag any N-stratum losses as CRITICAL\n` +
      `4. Note C-stratum losses as ACCEPTABLE (unless they alter meaning)\n\n` +
      `Produce a quality report with this structure:\n` +
      `- N-stratum items found in source: [count]\n` +
      `- N-stratum items preserved in distillation: [count]\n` +
      `- Critical losses (N-stratum dropped): [list each with quote from source]\n` +
      `- Acceptable losses (S/R/D/C-stratum): [summary]\n` +
      `- Overall quality: HIGH (all N preserved) / MEDIUM (minor N losses) / LOW (major N losses)\n` +
      `- Recommendation: ACCEPT / RE-DISTILL with specific guidance\n\n` +
      `Goal: Verify distillation quality for: {goal}`,
  },
};
