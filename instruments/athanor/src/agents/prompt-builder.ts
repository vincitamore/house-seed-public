/**
 * Prompt Builder
 *
 * Builds the prompts sent to `claude -p` for each agent.
 * Each CLI subprocess is an orchestrator that delegates to a
 * named forge agent via Task tool. The prompt encodes:
 * - Forge preamble reference
 * - Source file paths
 * - Output file paths
 * - Skip-layer policy
 * - Manifest path
 * - Role-specific task description
 */

import type { AgentAssignment, PipelineState, PipelineParams } from "../engine/types";
import type { SkipLayerPolicy } from "../recipe/types";
import { SourceHash } from "../validation/source-hash";
import { tierCompressionGuidance } from "../validation/tier";

export class PromptBuilder {
  /**
   * Build the orchestrator prompt for a claude -p subprocess.
   * The subprocess delegates to a named forge agent via Task tool.
   */
  static build(
    agent: AgentAssignment,
    state: PipelineState,
    params: PipelineParams,
    skipLayerPolicy: SkipLayerPolicy
  ): string {
    const lines: string[] = [];

    lines.push(`Your job is to orchestrate a forge ${agent.role} operation.`);
    lines.push("");

    // Explorer step (for gatherers — find cross-references)
    if (agent.role === "gatherer") {
      lines.push(
        `1. Use the Task tool to spawn a "forge-explorer" agent to find ` +
        `related .md files that reference concepts from the source material. ` +
        `The explorer should search for key terms.`
      );
      lines.push("");
      lines.push(
        `2. Use the Task tool to spawn a "forge-${agent.role}" agent with this prompt:`
      );
    } else {
      lines.push(
        `1. Use the Task tool to spawn a "forge-${agent.role}" agent with this prompt:`
      );
    }

    // Inner agent prompt — self-contained, no forge/README.md read needed
    const handleWordRange = this.handleWordRange(agent.role);
    const outputWordRange = this.outputWordRange(agent.role);

    lines.push(`"${this.taskDescription(agent, params)}`);
    lines.push("");

    // Source files to read
    lines.push("Read these source files:");
    for (const source of agent.sources) {
      lines.push(`- ${source}`);
    }
    lines.push("");

    // R4: Tier-based compression guidance
    if (agent.sourceTier) {
      lines.push(tierCompressionGuidance(agent.sourceTier));
      lines.push("");
    }

    // Skip-layer access policy
    if (skipLayerPolicy === "permissive") {
      lines.push(
        "If any handle is insufficient, you may read the corresponding " +
        "full output in the output/ directory."
      );
    } else {
      lines.push(
        "DO NOT read full outputs unless a handle leaves you unable to proceed."
      );
    }
    lines.push("");

    // R5: Semantic spot-check for synthesizers with permissive skip-layer
    // NOTE (2026-04-22 P12): this protocol was being silently dropped in later
    // dream-digest cycles because recipe synthesizer overrides specified tight
    // structure without mentioning spot-check. Now explicitly labeled as an
    // ADDITIONAL requirement on top of any recipe-specific structure, so the
    // synthesizer cannot treat it as optional.
    if (agent.role === "synthesizer" && skipLayerPolicy === "permissive") {
      lines.push("SPOT-CHECK PROTOCOL (REQUIRED — in addition to any recipe-specific structure above):");
      lines.push("Before writing your synthesis, pick 2-3 handles and read their");
      lines.push("corresponding full outputs. Verify the handle captured the essence.");
      lines.push("You MUST include a '## Spot-Check' section in your handle, even if every");
      lines.push("handle was faithful — this is structurally required output, not conditional.");
      lines.push("Format: one line per checked handle:");
      lines.push("  '- [concern-name]: OK' (handle faithful to full output)");
      lines.push("  '- [concern-name]: DIVERGENT — [what was missed]' (handle dropped material)");
      lines.push("If the recipe synthesizer prompt above specifies its own required structure,");
      lines.push("the Spot-Check section goes at the end of the handle, after all recipe sections.");
      lines.push("Do not omit Spot-Check to save words — cut recipe content instead.");
      lines.push("");
    }

    // Dual-write: two artifacts with explicit word limits
    lines.push("Produce two artifacts:");
    lines.push(`- HANDLE (${handleWordRange} words, compressed) to: ${agent.handlePath}`);
    lines.push(`- FULL OUTPUT (${outputWordRange} words, detailed) to: ${agent.outputPath}`);
    lines.push("Write the handle FIRST. It survives if you run out of turns.");
    lines.push("");

    // Shared frontmatter fields for both handle and output
    const pipelineName = state.plan.name;
    const recipeName = params.recipe;
    const pipelineGoal = state.plan.goal;
    const handleTags = ["forge", recipeName, agent.role];
    const tagYaml = handleTags.map((t) => `  - ${t}`).join("\n");
    const createdDate = new Date().toISOString().slice(0, 10);
    const timestamp = new Date().toISOString().slice(0, 19);
    // Mirror the pipeline-engine routing so the agent's manifest wikilink points
    // at the right dir: Mercury dreams → forge/dreams/sessions/, else forge/sessions/.
    const sessionsDir =
      params.sessionsDir ??
      (state.plan.triggeredBy === "mercury-dream" ? "forge/dreams/sessions" : "forge/sessions");

    // Wikilink helpers (strip .md for Obsidian compatibility)
    const wl = (p: string) => `[[${p.replace(/\.md$/, "")}]]`;
    const sourcesWl = agent.sources.map(s => wl(s)).join(", ");
    const manifestWl = wl(`${sessionsDir}/${state.plan.name}.manifest.md`);

    // R3: Compute source hash for staleness detection
    const sourceHash = SourceHash.compute(agent.sources, params.orgRoot);

    // --- Handle format template ---
    lines.push("Handle format (start with this YAML frontmatter and header, then compressed findings):");
    lines.push("---");
    lines.push("type: forge");
    lines.push(`created: '${createdDate}'`);
    lines.push(`pipeline: ${pipelineName}`);
    lines.push(`recipe: ${recipeName}`);
    lines.push(`goal: \"${pipelineGoal}\"`);
    lines.push(`source-hash: ${sourceHash}`);
    lines.push(`role: ${agent.role}`);
    lines.push(`layer: ${agent.layer}`);
    lines.push("tags:");
    lines.push(tagYaml);
    lines.push("---");
    lines.push(`# ${agent.concern} -- Handle`);
    lines.push(`**Agent:** ${agent.role} (Layer ${agent.layer})`);
    lines.push(`**Timestamp:** ${timestamp}`);
    lines.push(`**Full output:** ${wl(agent.outputPath)}`);
    lines.push(`**Sources:** ${sourcesWl}`);
    lines.push(`**Manifest:** ${manifestWl}`);
    lines.push("");
    lines.push(`Keep the handle under ${handleWordRange.split("-")[1]} words. Be ruthlessly concise.`);
    lines.push("");

    // --- Output format template ---
    lines.push("Output format (start with this YAML frontmatter and header, then detailed analysis):");
    lines.push("---");
    lines.push("type: forge");
    lines.push(`created: '${createdDate}'`);
    lines.push(`pipeline: ${pipelineName}`);
    lines.push(`recipe: ${recipeName}`);
    lines.push(`goal: \"${pipelineGoal}\"`);
    lines.push(`source-hash: ${sourceHash}`);
    lines.push(`role: ${agent.role}`);
    lines.push(`layer: ${agent.layer}`);
    lines.push("tags:");
    lines.push(tagYaml);
    lines.push("---");
    lines.push(`# ${agent.concern} -- Full Analysis`);
    lines.push(`**Agent:** ${agent.role} (Layer ${agent.layer})`);
    lines.push(`**Timestamp:** ${timestamp}`);
    lines.push(`**Handle:** ${wl(agent.handlePath)}`);
    lines.push(`**Sources:** ${sourcesWl}`);
    lines.push(`**Manifest:** ${manifestWl}`);
    lines.push("");
    lines.push(`Write both files before stopping."`);
    lines.push("");

    // Verification step
    const stepNum = agent.role === "gatherer" ? 3 : 2;
    lines.push(
      `${stepNum}. Verify both files were written and report the result.`
    );

    return lines.join("\n");
  }

  /**
   * System prompt appended to the claude -p subprocess.
   * Tells it to delegate to named forge agents.
   */
  static systemPrompt(agent: AgentAssignment): string {
    return (
      `You are a forge orchestrator for the ${agent.role} layer. ` +
      `Delegate to the custom forge agents (forge-${agent.role}` +
      `${agent.role === "gatherer" ? ", forge-explorer" : ""}) ` +
      `using the Task tool. These are Opus-powered agents for deep analytical work.`
    );
  }

  /** Handle word count range by role */
  private static handleWordRange(role: string): string {
    switch (role) {
      case "gatherer": return "150-250";
      case "analyst": return "200-350";
      case "synthesizer": return "200-400";
      case "distiller": return "150-250";
      default: return "150-300";
    }
  }

  /** Full output word count range by role */
  private static outputWordRange(role: string): string {
    switch (role) {
      case "gatherer": return "500-800";
      case "analyst": return "500-1000";
      case "synthesizer": return "500-1500";
      case "distiller": return "300-600";
      default: return "500-1000";
    }
  }

  /** Role-specific task description for the inner forge agent */
  private static taskDescription(agent: AgentAssignment, params: PipelineParams): string {
    // Check for recipe-level prompt override first
    const override = params.promptOverrides?.[agent.role];
    if (override) {
      return override
        .replace(/\{concern\}/g, agent.concern)
        .replace(/\{sources\}/g, agent.sources.join(", "))
        .replace(/\{goal\}/g, params.goal);
    }

    // Chunk-aware gatherer: different instructions for partitioned documents
    if (agent.role === "gatherer" && agent.chunkSpec) {
      return (
        `You are reading chunk ${agent.chunkSpec.index + 1} of ${agent.chunkSpec.totalChunks} ` +
        `from a partitioned document (${agent.chunkSpec.sourceFile}). ` +
        `Characters ${agent.chunkSpec.startChar}-${agent.chunkSpec.endChar} (~${agent.chunkSpec.estimatedTokens} tokens).\n\n` +
        `Focus on: comprehensive extraction of this section's content, ` +
        `preserving all substantive claims, definitions, and arguments. ` +
        `Note any references to content likely in other chunks with [BOUNDARY] markers. ` +
        `If this chunk begins or ends mid-thought, note what's missing.`
      );
    }

    // Default task descriptions by role
    switch (agent.role) {
      case "gatherer":
        return (
          `Read the source material and produce a comprehensive analysis ` +
          `of ${agent.concern}. Focus on: purpose, key conventions, ` +
          `orchestration patterns, and relationship to other components. ` +
          `Include a Cross-references section.`
        );
      case "analyst":
        return (
          `Analyze the input handles from the perspective of ${agent.concern}. ` +
          `For each finding: describe it, assess impact (high/medium/low), ` +
          `and propose a concrete action. Think about tensions, gaps, ` +
          `and emergent patterns.`
        );
      case "synthesizer":
        // R2: Detect chunk reassembly scenario
        if (this.isChunkReassembly(agent)) {
          return this.chunkReassemblyPrompt(params);
        }
        // R6: Detect hierarchical fan-in final synthesis
        if (this.isIntermediateReassembly(agent)) {
          return this.intermediateReassemblyPrompt(params);
        }
        return (
          // P8 (2026-04-22): reordered from "convergence-first" to preserve
          // per-analyst findings FIRST, so the default synthesizer does not
          // collapse distinct analyses into forced unity. Convergence and
          // tensions remain addressable but do not lead.
          `Synthesize the input handles into an analysis that preserves their distinct substance. Address:\n` +
          `1. Per-analyst findings preserved — what each analyst surfaced that must not be lost in aggregation. Name each analyst's most load-bearing finding.\n` +
          `2. Convergence — where analyses genuinely agree on the same structural claim (not merely similar vocabulary). Cite the specific shared structure.\n` +
          `3. Tensions — where analyses disagree, including the case where they disagree because they examined different aspects of the same thing. Resolve only where evidence warrants; preserve the tension otherwise.\n` +
          `4. Emergent insights — findings visible only across all analyses, only if load-bearing. If no emergent insight is clear, say so; do not manufacture one.\n` +
          `5. Actionable conclusions — specific, implementable recommendations. If the material does not warrant recommendations (routine or exploratory synthesis), say so instead of padding.`
        );
      case "distiller":
        return (
          `Compress the synthesis into a final artifact for ${agent.concern}. ` +
          `Read the synthesis handle and produce a concise, actionable result ` +
          `suitable for direct use (knowledge article, updated document, etc.).`
        );
    }
  }

  /** R2: Detect if synthesizer inputs are chunk handles */
  private static isChunkReassembly(agent: AgentAssignment): boolean {
    return agent.sources.length > 1 &&
      agent.sources.every(s => /chunk-\d+-of-\d+/.test(s));
  }

  /** R6: Detect if synthesizer inputs are intermediate fan-in handles */
  private static isIntermediateReassembly(agent: AgentAssignment): boolean {
    return agent.sources.length > 1 &&
      agent.sources.every(s => /(?:intermediate|depth)-\d+-of-\d+/.test(s));
  }

  /** R6: Prompt for synthesizers over intermediate fan-in handles */
  private static intermediateReassemblyPrompt(params: PipelineParams): string {
    return (
      `You are performing the final synthesis in a hierarchical fan-in. ` +
      `Your inputs are intermediate synthesis handles — each one already ` +
      `synthesized a subset of chunk analyses from a partitioned document.\n\n` +
      `Protocol:\n` +
      `1. Read all intermediate handles. Each covers a sequential portion of the original.\n` +
      `2. Deduplicate any overlapping content between adjacent intermediates.\n` +
      `3. Produce a UNIFIED analysis as if you had read the entire document. ` +
      `The reader should not know this was hierarchically processed.\n` +
      `4. Preserve all substantive findings from every intermediate.\n` +
      `5. Resolve any tensions between intermediates — adjacent sections ` +
      `may have drawn different conclusions about the same topic.\n\n` +
      `Goal: ${params.goal}`
    );
  }

  /** R2: Reassembly prompt for chunk-derived synthesizers */
  private static chunkReassemblyPrompt(params: PipelineParams): string {
    return (
      `You are reassembling a partitioned analysis. Your inputs are sequential ` +
      `chunk handles from a single document that was too large for one agent.\n\n` +
      `Reassembly protocol (inverse Quadripartita):\n` +
      `1. Read all chunk handles IN ORDER (chunk-1, chunk-2, ...)\n` +
      `2. Chunks have ~200-token overlap at boundaries. Deduplicate shared content.\n` +
      `3. Items marked [BOUNDARY] may reference content in adjacent chunks — ` +
      `resolve these cross-references.\n` +
      `4. Produce a UNIFIED analysis as if you had read the entire document. ` +
      `Do NOT structure your output as "chunk 1 said X, chunk 2 said Y." ` +
      `The reader should not know this was chunked.\n` +
      `5. Preserve all N-stratum (novel) content from every chunk.\n` +
      `6. Apply the inverse operations: restoration (recover what omission removed), ` +
      `expansion (enrich what substitution compressed), reordering (restore natural flow), ` +
      `pruning (remove artifacts of the chunking process itself).\n\n` +
      `Goal: ${params.goal}`
    );
  }
}
