/**
 * Recipe Builder
 *
 * Transforms a RecipeDefinition + PipelineParams into a concrete PipelinePlan.
 * Expands placeholder patterns ({source}, {concern}) into actual agents,
 * resolves file paths, and merges defaults from the agent registry.
 */

import type { RecipeDefinition, AgentSlot, LayerSpec } from "./types";
import type { AgentAssignment, ChunkSpec, PipelinePlan, PipelineParams } from "../engine/types";
import type { AgentTypeRegistry } from "../agents/registry";
import { basename } from "path";
import { highestTier } from "../validation/tier";
import { partitionSource } from "../engine/chunk";

/** Internal type for expanded slot results */
interface ExpandedSlot {
  slot: AgentSlot;
  concern: string;
  assignedSources?: string[];
  chunkSpec?: ChunkSpec;
}

export class RecipeBuilder {
  static build(
    recipe: RecipeDefinition,
    params: PipelineParams,
    agentRegistry: AgentTypeRegistry
  ): PipelinePlan {
    const pipelineName = params.name ?? this.slugify(params.goal);
    const handlesDir = `${params.handlesDir ?? "forge/handles"}/${pipelineName}`;
    const outputDir = `${params.outputDir ?? "forge/output"}/${pipelineName}`;
    const agents: AgentAssignment[] = [];

    for (const layer of recipe.layers) {
      // Skip optional layers that have no relevant input
      if (layer.optional && layer.index === 0 && params.sources.length === 0) {
        continue;
      }

      const expanded = this.expandSlots(layer.agents, layer.index, params);

      for (const { slot, concern, assignedSources, chunkSpec } of expanded) {
        const caps = agentRegistry.get(slot.role);
        const resolvedSources = this.resolveSources(slot, params, agents, assignedSources);

        agents.push({
          concern,
          layer: layer.index,
          role: slot.role,
          handlePath: `${handlesDir}/layer${layer.index}-${concern}.md`,
          outputPath: `${outputDir}/layer${layer.index}-${concern}.md`,
          sources: resolvedSources,
          maxTurns: slot.maxTurns ?? caps.defaultMaxTurns,
          model: slot.model ?? recipe.defaultModel ?? caps.defaultModel,
          tools: [...caps.defaultTools, ...(slot.extraTools ?? [])],
          status: "pending",
          attempts: 0,
          sourceTier: highestTier(resolvedSources),
          chunkSpec,
        });
      }
    }

    // --- Hierarchical fan-in for chunk-heavy layers ---
    // When {chunk} expansion produces more agents than maxChunkFanIn,
    // insert intermediate synthesis layers for tree reduction.
    this.applyHierarchicalFanIn(agents, recipe.layers, handlesDir, outputDir, params, agentRegistry);

    // Warn if over soft agent cap
    if (agents.length > 8) {
      console.warn(
        `WARNING: Pipeline has ${agents.length} agents (soft cap: 8). ` +
        `Consider sub-pipeline scaling for width > 5.`
      );
    }

    // Warn about council-N degeneration: many agents in same layer sharing
    // identical source lists produce redundant output
    for (const layer of recipe.layers) {
      const layerAgents = agents.filter((a) => a.layer === layer.index);
      if (layerAgents.length >= 3) {
        const firstSources = JSON.stringify(layerAgents[0].sources);
        const allSame = layerAgents.every(
          (a) => JSON.stringify(a.sources) === firstSources
        );
        if (allSame && layerAgents[0].role !== "analyst") {
          console.warn(
            `WARNING: Layer ${layer.index} has ${layerAgents.length} ${layerAgents[0].role} agents ` +
            `all reading identical sources. This may produce ~80% redundant output. ` +
            `Consider using fewer sources or a recipe with differentiated lenses (e.g. assay).`
          );
        }
      }
    }

    const layerNumbers = [...new Set(agents.map((a) => a.layer))];

    return {
      name: params.name ?? this.slugify(params.goal),
      recipe: recipe.name,
      goal: params.goal,
      sources: params.sources,
      agents,
      depth: layerNumbers.length,
      width: Math.max(
        ...layerNumbers.map(
          (n) => agents.filter((a) => a.layer === n).length
        )
      ),
      totalAgents: agents.length,
      triggeredBy: params.triggeredBy,
    };
  }

  /**
   * Expand placeholder slots into concrete agent specs.
   * "{source}" → one per source file
   * "{concern}" → one per concern name from params
   * "{chunk}" → one per token-budget chunk of each source file
   * Literal → as-is
   */
  private static expandSlots(
    slots: AgentSlot[],
    layerIndex: number,
    params: PipelineParams
  ): ExpandedSlot[] {
    const expanded: ExpandedSlot[] = [];

    for (const slot of slots) {
      if (slot.concern === "{source}") {
        if (slot.maxAgents && params.sources.length > slot.maxAgents) {
          // Batch sources across maxAgents agents
          const batches = this.distributeSources(params.sources, slot.maxAgents);
          for (let i = 0; i < batches.length; i++) {
            expanded.push({
              slot,
              concern: `batch-${i + 1}`,
              assignedSources: batches[i],
            });
          }
        } else {
          // One agent per source file (1:1 binding)
          for (const source of params.sources) {
            const concern = this.slugifyPath(source);
            expanded.push({ slot, concern, assignedSources: [source] });
          }
        }
      } else if (slot.concern === "{chunk}") {
        // Token-budget partitioning: split each source into N chunks
        const budget = slot.chunkBudget ?? 8000;
        const overlap = slot.chunkOverlap ?? 200;

        for (const source of params.sources) {
          const ranges = partitionSource(source, budget, overlap, params.orgRoot);

          if (ranges.length === 1) {
            // File fits in one chunk — treat as normal source
            const concern = this.slugifyPath(source);
            expanded.push({ slot, concern, assignedSources: [source] });
          } else {
            // Multiple chunks — each becomes a gatherer agent
            const sourceSlug = this.slugifyPath(source);
            for (let i = 0; i < ranges.length; i++) {
              const concern = `${sourceSlug}-chunk-${i + 1}-of-${ranges.length}`;
              expanded.push({
                slot,
                concern,
                assignedSources: [source],
                chunkSpec: {
                  sourceFile: source,
                  index: i,
                  totalChunks: ranges.length,
                  startChar: ranges[i].start,
                  endChar: ranges[i].end,
                  estimatedTokens: ranges[i].tokens,
                },
              });
            }
          }
        }
      } else if (slot.concern === "{concern}") {
        // One agent per concern name from params
        const concerns = params.concerns?.[layerIndex];
        if (concerns && concerns.length > 0) {
          for (const concern of concerns) {
            expanded.push({ slot, concern: this.slugify(concern) });
          }
        }
        // If no concerns provided for this layer and slot is optional, skip
        // If not optional, this is an error
        else if (!slot.optional) {
          throw new Error(
            `Recipe requires concerns for layer ${layerIndex} but none provided. ` +
            `Pass params.concerns = { ${layerIndex}: ["angle-a", "angle-b", ...] }`
          );
        }
      } else {
        // Literal concern name
        expanded.push({ slot, concern: slot.concern });
      }
    }

    return expanded;
  }

  /**
   * Resolve source paths for an agent slot based on input spec.
   */
  private static resolveSources(
    slot: AgentSlot,
    params: PipelineParams,
    builtAgents: AgentAssignment[],
    assignedSources?: string[]
  ): string[] {
    const sources: string[] = [];

    for (const input of slot.inputs) {
      if (input === "sources") {
        // If this agent was spawned by {source} expansion, use only its assigned sources.
        // Literal-concern agents (e.g. self-orient) have no assignedSources → get all.
        sources.push(...(assignedSources ?? params.sources));
      } else if (input.endsWith(":full")) {
        // Skip-layer: read full outputs from specified layer
        const layerNum = parseInt(input.split(":")[1]);
        sources.push(
          ...builtAgents
            .filter((a) => a.layer === layerNum)
            .map((a) => a.outputPath)
        );
      } else {
        // Default: read handles from specified layer
        const layerNum = parseInt(input.split(":")[1]);
        sources.push(
          ...builtAgents
            .filter((a) => a.layer === layerNum)
            .map((a) => a.handlePath)
        );
      }
    }

    return sources;
  }

  /**
   * Hierarchical fan-in: when a chunk layer has more agents than maxChunkFanIn,
   * insert intermediate synthesizer layers to create a tree reduction.
   *
   * Example: 12 chunks, maxChunkFanIn=4 →
   *   Layer 0: 12 chunk gatherers (unchanged)
   *   Layer 1: 3 intermediate synthesizers (each reads 4 chunk handles)
   *   Layer 2: original synthesis layer (reads 3 intermediate handles)
   *
   * Mutates the agents array in place, renumbering downstream layers.
   */
  private static applyHierarchicalFanIn(
    agents: AgentAssignment[],
    recipeLayers: LayerSpec[],
    handlesDir: string,
    outputDir: string,
    params: PipelineParams,
    agentRegistry: AgentTypeRegistry
  ): void {
    // Find layers with chunk-expanded agents
    const layerNums = [...new Set(agents.map(a => a.layer))].sort((a, b) => a - b);

    for (const layerNum of layerNums) {
      const layerAgents = agents.filter(a => a.layer === layerNum);
      const chunkAgents = layerAgents.filter(a => a.chunkSpec);

      if (chunkAgents.length === 0) continue;

      // Get maxChunkFanIn from the first chunk agent's original slot config.
      // All chunk agents in the same layer share the same slot config.
      const recipeLayer = recipeLayers.find(l => l.index === layerNum);
      const chunkSlot = recipeLayer?.agents.find(s => s.concern === "{chunk}");
      const maxFanIn = chunkSlot?.maxChunkFanIn ?? 5;

      if (chunkAgents.length <= maxFanIn) continue;

      // Need hierarchical fan-in. Build tree reduction layers.
      const caps = agentRegistry.get("synthesizer");
      const allIntermediates: AgentAssignment[] = [];

      // Each iteration takes the current set of agents and reduces to
      // ceil(N/maxFanIn) intermediate synthesizers. Repeat until <= maxFanIn.
      let feedAgents: AgentAssignment[] = chunkAgents;
      let depth = 0;

      while (feedAgents.length > maxFanIn) {
        depth++;
        const batches = this.distributeAgents(feedAgents, maxFanIn);
        const intermediateLayer = layerNum + depth;
        const prefix = depth === 1 ? "intermediate" : `depth-${depth}`;

        const intermediates: AgentAssignment[] = [];
        for (let i = 0; i < batches.length; i++) {
          const batch = batches[i];
          const concern = `${prefix}-${i + 1}-of-${batches.length}`;

          intermediates.push({
            concern,
            layer: intermediateLayer,
            role: "synthesizer",
            handlePath: `${handlesDir}/layer${intermediateLayer}-${concern}.md`,
            outputPath: `${outputDir}/layer${intermediateLayer}-${concern}.md`,
            sources: batch.map(a => a.handlePath),
            maxTurns: caps.defaultMaxTurns,
            model: caps.defaultModel,
            tools: [...caps.defaultTools],
            status: "pending",
            attempts: 0,
            sourceTier: highestTier(batch.flatMap(a => a.sources)),
          });
        }

        allIntermediates.push(...intermediates);
        feedAgents = intermediates;
      }

      const totalIntermediateLayers = depth;

      // Renumber all downstream agents (layers > layerNum) to make room
      for (const agent of agents) {
        if (agent.layer > layerNum) {
          agent.layer += totalIntermediateLayers;
          // Update paths to reflect new layer numbers
          agent.handlePath = agent.handlePath.replace(
            /layer\d+/,
            `layer${agent.layer}`
          );
          agent.outputPath = agent.outputPath.replace(
            /layer\d+/,
            `layer${agent.layer}`
          );
        }
      }

      // Rewrite downstream agents' sources that referenced chunk layer handles
      // to instead reference the final intermediate layer's handles
      const finalIntermediateLayer = layerNum + totalIntermediateLayers;
      const finalIntermediates = allIntermediates.filter(
        a => a.layer === finalIntermediateLayer
      );

      for (const agent of agents) {
        if (agent.layer > finalIntermediateLayer) {
          // Replace any sources that were chunk-layer handles with intermediate handles
          const chunkHandlePaths = new Set(chunkAgents.map(a => a.handlePath));
          const hadChunkSources = agent.sources.some(s => chunkHandlePaths.has(s));
          if (hadChunkSources) {
            agent.sources = agent.sources.filter(s => !chunkHandlePaths.has(s));
            agent.sources.push(...finalIntermediates.map(a => a.handlePath));
          }
        }
      }

      // Insert intermediate agents into the array
      agents.push(...allIntermediates);

      console.log(
        `Hierarchical fan-in: ${chunkAgents.length} chunks → ` +
        `${allIntermediates.length} intermediate synthesizer(s) across ` +
        `${totalIntermediateLayers} layer(s)`
      );
    }

    // Re-sort agents by layer for clean execution order
    agents.sort((a, b) => a.layer - b.layer);
  }

  /**
   * Distribute agents into batches of at most maxPerBatch.
   * Tries to keep batches roughly even-sized.
   */
  private static distributeAgents(
    agents: AgentAssignment[],
    maxPerBatch: number
  ): AgentAssignment[][] {
    const numBatches = Math.ceil(agents.length / maxPerBatch);
    const batches: AgentAssignment[][] = Array.from({ length: numBatches }, () => []);
    for (let i = 0; i < agents.length; i++) {
      batches[i % numBatches].push(agents[i]);
    }
    return batches;
  }

  /** Distribute sources round-robin across N buckets */
  private static distributeSources(sources: string[], maxAgents: number): string[][] {
    const batches: string[][] = Array.from({ length: maxAgents }, () => []);
    for (let i = 0; i < sources.length; i++) {
      batches[i % maxAgents].push(sources[i]);
    }
    return batches;
  }

  /** Slugify a goal string into a pipeline name */
  private static slugify(text: string): string {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60);
  }

  /** Slugify a file path into a concern name */
  private static slugifyPath(filePath: string): string {
    const name = basename(filePath, ".md");
    return this.slugify(name);
  }
}
