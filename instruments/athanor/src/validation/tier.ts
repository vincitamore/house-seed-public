/**
 * Governance Tier Classifier
 *
 * Classifies source files by materia's governance tiers.
 * Used to modulate compression aggressiveness in gatherer prompts
 * and error tolerance in pipeline error handling.
 */

export type GovernanceTier = "inviolable" | "protected" | "operational" | "ephemeral";

const TIER_RULES: Array<{ pattern: RegExp; tier: GovernanceTier }> = [
  // Inviolable: foundational documents
  { pattern: /^CLAUDE\.md$/, tier: "inviolable" },
  { pattern: /^context\//, tier: "inviolable" },
  { pattern: /^\.claude\//, tier: "inviolable" },

  // Protected: knowledge, instrument source, scripts
  { pattern: /^knowledge\//, tier: "protected" },
  { pattern: /^instruments\/[^/]+\/src\//, tier: "protected" },
  { pattern: /^instruments\/[^/]+\/CLAUDE\.md$/, tier: "protected" },
  { pattern: /^scripts\//, tier: "protected" },
  { pattern: /^templates\//, tier: "protected" },

  // Ephemeral: generated/temporary
  { pattern: /^forge\/output\//, tier: "ephemeral" },
  { pattern: /^forge\/handles\//, tier: "ephemeral" },
  { pattern: /^forge\/\.tmp\//, tier: "ephemeral" },
];

export function classifyTier(sourcePath: string): GovernanceTier {
  for (const { pattern, tier } of TIER_RULES) {
    if (pattern.test(sourcePath)) return tier;
  }
  return "operational";
}

const TIER_RANK: Record<GovernanceTier, number> = {
  inviolable: 3,
  protected: 2,
  operational: 1,
  ephemeral: 0,
};

/** Return the most restrictive tier from a set of source paths */
export function highestTier(sourcePaths: string[]): GovernanceTier {
  if (sourcePaths.length === 0) return "operational";
  let max: GovernanceTier = "ephemeral";
  for (const path of sourcePaths) {
    const tier = classifyTier(path);
    if (TIER_RANK[tier] > TIER_RANK[max]) max = tier;
  }
  return max;
}

export function tierCompressionGuidance(tier: GovernanceTier): string {
  switch (tier) {
    case "inviolable":
      return "INVIOLABLE source — preserve meaning exactly. Do not paraphrase core definitions or principles. Quote precisely where possible.";
    case "protected":
      return "PROTECTED source — preserve all novel (N-stratum) content. Compress structural and retrievable content aggressively.";
    case "operational":
      return "OPERATIONAL source — standard compression. Prioritize actionable content and current state.";
    case "ephemeral":
      return "EPHEMERAL source — aggressive compression acceptable. Focus on conclusions and recommendations only.";
  }
}
