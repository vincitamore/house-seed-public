/**
 * Recipe Registry
 *
 * Lookup table for named recipe definitions.
 * Ships with gather-synthesize and assay built in.
 */

import type { RecipeDefinition } from "./types";
import { gatherSynthesize } from "./gather-synthesize";
import { assay } from "./assay";
import { deepReview } from "./deep-review";
import { knowledgeConsolidation } from "./knowledge-consolidation";
import { dreamDigest } from "./dream-digest";
import { translationBatch } from "./translation-batch";
import { substrateHealth } from "./substrate-health";
import { distill } from "./distill";
import { intentLearning } from "./intent-learning";
import { selfOrient } from "./self-orient";
import { copia } from "./copia";
import { chunkSynthesize } from "./chunk-synthesize";

export class RecipeRegistry {
  private recipes = new Map<string, RecipeDefinition>();

  constructor() {
    this.register(gatherSynthesize);
    this.register(assay);
    this.register(deepReview);
    this.register(knowledgeConsolidation);
    this.register(dreamDigest);
    this.register(translationBatch);
    this.register(substrateHealth);
    this.register(distill);
    this.register(intentLearning);
    this.register(selfOrient);
    this.register(copia);
    this.register(chunkSynthesize);
  }

  get(name: string): RecipeDefinition {
    const recipe = this.recipes.get(name);
    if (!recipe) {
      throw new Error(
        `Unknown recipe: "${name}". Available: ${this.list().join(", ")}`
      );
    }
    return recipe;
  }

  register(recipe: RecipeDefinition): void {
    this.recipes.set(recipe.name, recipe);
  }

  list(): string[] {
    return [...this.recipes.keys()];
  }
}
