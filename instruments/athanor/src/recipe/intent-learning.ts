/**
 * Intent Learning Recipe
 *
 * Prompt-engineering-focused analysis of Mercury's NL interpretation pipeline.
 * Reads operator feedback (thumbs-down), misunderstood messages, and the current
 * LocalInterpreter system prompt, then produces actionable prompt fixes.
 *
 * Invoked by Mercury's dream cycle when feedback/misunderstood data accumulates.
 *
 * Sources expected:
 *   1. Staging file with feedback entries, misunderstood entries, and conversation context
 *   2. The current LocalInterpreter source (local-interpreter.ts)
 *
 * Topology:
 *   Sources ── Gatherer ── Analyst (prompt-engineering) ── Synthesizer (actionable fixes)
 *
 * Skip-layer: PERMISSIVE — analyst needs full access to the actual messages
 * and current prompt text to diagnose misroutes.
 */

import type { RecipeDefinition } from "./types";

export const intentLearning: RecipeDefinition = {
  name: "intent-learning",
  description:
    "Analyze NL interpretation failures and operator feedback to produce actionable " +
    "LocalInterpreter prompt fixes. Dream-cycle recipe for Mercury self-improvement.",
  skipLayerPolicy: "permissive",
  defaultModel: "opus",
  promptOverrides: {
    gatherer:
      `You are preparing data for a prompt-engineering review of Mercury's LocalInterpreter ` +
      `(a small local LLM that classifies operator messages into action types).\n\n` +
      `The source material contains:\n` +
      `- **Operator feedback**: Messages where the operator explicitly flagged Mercury's response ` +
      `as unsatisfactory (thumbs-down). These are the highest-signal failures.\n` +
      `- **Misunderstood messages**: Messages where both the local model AND the Opus fallback ` +
      `failed to classify the intent.\n` +
      `- **Conversation context**: Recent operator↔Mercury exchanges showing routing patterns.\n` +
      `- **Current system prompt**: The actual prompt text that the local model receives.\n\n` +
      `Extract and organize:\n` +
      `1. Each failure case with the operator's intent (what they probably meant)\n` +
      `2. What the system did instead (wrong action, wrong routing, bad response)\n` +
      `3. Which part of the current prompt should have caught it\n` +
      `4. The routing distribution (which modes are over/under-used)`,
    analyst:
      `You are a prompt engineer analyzing Mercury's LocalInterpreter system prompt.\n\n` +
      `The LocalInterpreter is a small local model (whatever oraculum serves as resident default) that classifies operator ` +
      `messages into action types: status, remind, capture, query, task, dream, halt, help.\n\n` +
      `Your job is to diagnose each failure and propose SPECIFIC prompt changes:\n\n` +
      `For each feedback/misunderstood entry:\n` +
      `1. **Root cause**: Why did the current prompt lead to this misclassification?\n` +
      `   - Missing rule? Ambiguous description? Conflicting examples? Verb not covered?\n` +
      `2. **Proposed fix**: Write the EXACT text to add/change in the system prompt.\n` +
      `   - New rule? Modified action description? New few-shot example?\n` +
      `3. **Risk assessment**: Could this fix break correct classification of other messages?\n\n` +
      `Remember the constraints of small models:\n` +
      `- They follow examples more reliably than abstract rules\n` +
      `- Shorter, more specific descriptions outperform long explanations\n` +
      `- Edge cases need explicit examples, not implied coverage\n` +
      `- Rule ordering matters — put the most common misroute fixes early\n\n` +
      `Focus: {concern}`,
    synthesizer:
      `You have received a prompt-engineering analysis of Mercury's LocalInterpreter failures.\n\n` +
      `Produce a prioritized action plan with these sections:\n\n` +
      `## Critical Fixes (apply immediately)\n` +
      `Changes that fix the most impactful or frequent failures. For each:\n` +
      `- The exact text to add or modify in local-interpreter.ts\n` +
      `- Which failure(s) it addresses\n\n` +
      `## Example Additions\n` +
      `New few-shot examples to add to the prompt. Format each as:\n` +
      `"<operator message>" → {"actions":[{"action":"<correct_action>","text":"<text>"}]}\n\n` +
      `## Rule Refinements\n` +
      `Existing rules that need sharpening or rewording.\n\n` +
      `## Patterns to Watch\n` +
      `Recurring failure patterns that may need architectural changes beyond prompt tuning ` +
      `(e.g., rigid parser additions, new action types, context window issues).\n\n` +
      `Be concrete and specific. Every recommendation should be copy-pasteable into the source file.`,
  },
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
          role: "analyst",
          concern: "prompt-engineering",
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
          concern: "actionable-prompt-fixes",
          inputs: ["layer:1"],
          maxTurns: 8,
        },
      ],
    },
  ],
};
