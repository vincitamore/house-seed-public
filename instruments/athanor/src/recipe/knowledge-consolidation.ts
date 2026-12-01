/**
 * Knowledge Consolidation Recipe (revised 2026-04-22)
 *
 * Cross-domain pattern mining. Gatherers read across knowledge domains,
 * looking not for summaries but for isomorphisms — the same structural
 * pattern appearing in different clothes across different domains.
 *
 * 2026-04-22 meta-architecture review changes:
 *   - P1: added explicit null-result permission. This recipe's entire
 *         purpose is finding unity across domains, making it structurally
 *         most vulnerable to convergence hallucination. The null result
 *         ("these domains are genuinely unrelated") is more valuable
 *         than a fabricated isomorphism.
 *   - P16: pipeline self-critique section in synthesizer and distiller.
 *
 * Topology unchanged:
 *   Domain A ──┬── Gatherer A ──┐
 *   Domain B ──┼── Gatherer B ──┼── Synthesizer (pattern miner)
 *   Domain C ──┘── Gatherer C ──┘        │
 *                                    Distiller (KB article)
 *
 * Skip-layer: PERMISSIVE — gatherers compress unique, non-overlapping
 * domains. Full outputs are the only recovery path for lost nuance.
 *
 * Sources: knowledge domain directories or specific article paths.
 */

import type { RecipeDefinition } from "./types";

export const knowledgeConsolidation: RecipeDefinition = {
  name: "knowledge-consolidation",
  description:
    "Cross-domain pattern mining: gatherers read knowledge domains, synthesizer tests structural isomorphisms across them, distiller produces KB article only if genuine pattern emerges.",
  skipLayerPolicy: "permissive",
  defaultModel: "opus",
  promptOverrides: {
    gatherer:
      `Read all source files in your assigned domain. Do NOT merely summarize. Instead, extract:\n` +
      `- STRUCTURAL PATTERNS: recurring shapes (layered architectures, dual representations, fan-out/fan-in, compression contracts)\n` +
      `- DESIGN PRINCIPLES: stated or implied axioms driving decisions\n` +
      `- TRADE-OFF SIGNATURES: where did the author choose X over Y, and why?\n` +
      `- VOCABULARY: domain-specific terms that might map to concepts elsewhere\n\n` +
      `Think like a mathematician looking for homomorphisms, not a librarian writing summaries. If the domain has no clear structural patterns (e.g., domain is tactical/howto-heavy rather than architectural), say so — that is a valid finding.`,
    synthesizer:
      `You have received structural extractions from multiple knowledge domains. Your job is to test whether GENUINE ISOMORPHISMS exist across them — not to produce one by combining loosely-related observations.\n\n` +
      `## Null-result is a valid finding\n\n` +
      `If the domains sampled do not exhibit genuine structural resonance, report that directly. A report saying *"these domains are genuinely unrelated — no cross-domain pattern was found in this cycle"* is MORE valuable than a fabricated isomorphism. Cross-domain patterns are rare; most sampled domain-tuples will not yield one. Do not force a pattern to fill this output.\n\n` +
      `An isomorphism claim is valid only if:\n` +
      `- The same structural operation appears in ≥2 domains (not merely the same vocabulary or surface similarity)\n` +
      `- The structural claim is specific enough to be falsifiable (not just "they both involve composition")\n` +
      `- Removing the structural claim would materially change how decisions in each domain are made\n\n` +
      `## If no isomorphism holds\n\n` +
      `Report: "No cross-domain isomorphism survived testing in this cycle." Then list what you checked and rejected, so future cycles don't re-test the same hypotheses. This is a successful cycle.\n\n` +
      `## If an isomorphism does hold, address:\n\n` +
      `1. **ISOMORPHISM** — Name it. State the structural operation precisely. Cite the domains where it appears with specific article references. Show how removing the pattern would change each domain's decisions.\n` +
      `2. **CONVERGENT PRINCIPLES** — Where different domains independently arrived at the same axiom (only if genuinely independent arrival; shared inheritance does not count).\n` +
      `3. **GAPS** — Principles strong in one domain that are absent in another where they might transfer. This is speculative; mark it as such.\n` +
      `4. **STALE KNOWLEDGE** — Articles that contradict newer findings elsewhere. Cite both.\n` +
      `5. **EMERGENT TAXONOMY** — Only propose if you have ≥3 confirmed isomorphisms. Otherwise this section is empty.\n\n` +
      `## Pipeline self-critique\n\n` +
      `What might this synthesis have missed or misread? What domain pairing would likely have yielded a genuine isomorphism that the current sampling didn't include? This section is always required.`,
    distiller:
      `If the synthesizer reported no genuine isomorphism, the distiller SHOULD NOT produce a knowledge article. Instead, produce a brief capture noting which domain pairings were tested and rejected, so future cycles can avoid re-testing. Write this to a path under \`inbox/captures/\` rather than \`knowledge/\`.\n\n` +
      `If the synthesizer did find a genuine isomorphism, produce a knowledge article from it. Format as a proper \`knowledge/\` article with frontmatter (title, tags, created date). The article should:\n` +
      `- Name the pattern in the article title\n` +
      `- Cite the specific domains and articles where it appears\n` +
      `- Show the structural operation — not just describe it, illustrate it with the examples\n` +
      `- State where the pattern might transfer next (speculative section)\n\n` +
      `Do not invent supporting examples. If only 2 domains confirmed the isomorphism, the article names 2 — not 5.\n\n` +
      `## Pipeline self-critique\n\n` +
      `Note whether the distillation was forced by category expectation (filling a slot) or earned by synthesis content.`,
  },
  layers: [
    {
      index: 0,
      agents: [
        {
          role: "gatherer",
          concern: "{source}",
          inputs: ["sources"],
          maxTurns: 8,
          extraTools: ["Glob"],
        },
      ],
    },
    {
      index: 1,
      agents: [
        {
          role: "synthesizer",
          concern: "cross-domain-patterns",
          inputs: ["layer:0"],
          maxTurns: 12,
        },
      ],
    },
    {
      index: 2,
      optional: true,
      agents: [
        {
          role: "distiller",
          concern: "knowledge-article-or-null",
          inputs: ["layer:1"],
          maxTurns: 6,
        },
      ],
    },
  ],
};
