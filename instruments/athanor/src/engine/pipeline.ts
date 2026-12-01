/**
 * Pipeline Engine
 *
 * The core state machine that executes forge pipelines.
 * Consumes a recipe definition + user parameters, produces
 * a complete pipeline execution with provenance.
 *
 * State transitions (maps to forge-master 13-step checklist):
 *   Init → LayerRunning(0) → LayerComplete(0) → ... → Finalize → Terminal
 *
 * Steps 1-4  = Init (resolve recipe, build plan, create manifest)
 * Steps 5-10 = Layer loop (spawn, barrier-wait, verify, error recovery)
 * Steps 11-12 = Finalize (update manifest, write outcome)
 * Step 13 = Post-pipeline (caller's responsibility)
 */

import { mkdirSync, rmSync, existsSync } from "fs";
import { join } from "path";
import type { PipelineState, PipelineParams } from "./types";
import { RecipeRegistry } from "../recipe/registry";
import { RecipeBuilder } from "../recipe/builder";
import { AgentTypeRegistry } from "../agents/registry";
import { ManifestWriter } from "../provenance/manifest";
import { LayerRunner } from "./layer";
import { ErrorRecovery } from "./error-recovery";
import { TerminalCleanup } from "./cleanup";

export class PipelineEngine {
  private recipeRegistry: RecipeRegistry;
  private agentRegistry: AgentTypeRegistry;

  constructor(options?: {
    recipeRegistry?: RecipeRegistry;
    agentRegistry?: AgentTypeRegistry;
  }) {
    this.recipeRegistry = options?.recipeRegistry ?? new RecipeRegistry();
    this.agentRegistry = options?.agentRegistry ?? new AgentTypeRegistry();
  }

  /**
   * Execute a complete pipeline from recipe + params.
   * Returns the final pipeline state with all agent results.
   */
  async run(params: PipelineParams): Promise<PipelineState> {
    const startMs = Date.now();

    // --- Step 1: Resolve recipe ---
    const recipe = this.recipeRegistry.get(params.recipe);
    console.log(`Recipe: ${recipe.name} (${recipe.description})`);

    // Copy recipe prompt overrides into params for the prompt builder
    if (recipe.promptOverrides && !params.promptOverrides) {
      params.promptOverrides = recipe.promptOverrides;
    }

    // --- Step 2b: Pre-flight source validation ---
    const missingFiles: string[] = [];
    for (const source of params.sources) {
      const absPath = params.orgRoot ? join(params.orgRoot, source) : source;
      if (!existsSync(absPath)) {
        missingFiles.push(source);
      }
    }
    if (missingFiles.length > 0) {
      const msg = `Pre-flight check failed: ${missingFiles.length} source(s) not found:\n` +
        missingFiles.map((f) => `  - ${f}`).join("\n") +
        `\n\nResolved from orgRoot: ${params.orgRoot ?? "(cwd)"}`;
      console.error(msg);
      throw new Error(msg);
    }

    // --- Step 3: Build concrete plan (before dirs so we know namespaced paths) ---
    const plan = RecipeBuilder.build(recipe, params, this.agentRegistry);

    // Derive namespaced directories from plan's agent paths
    const handlesDir = plan.agents[0]?.handlePath
      ? plan.agents[0].handlePath.replace(/\/[^/]+$/, "")
      : params.handlesDir ?? "forge/handles";
    const outputDir = plan.agents[0]?.outputPath
      ? plan.agents[0].outputPath.replace(/\/[^/]+$/, "")
      : params.outputDir ?? "forge/output";
    // Route manifests by origin: operator forge-master runs → forge/sessions/;
    // Mercury autonomous dreams → forge/dreams/sessions/ (the review queue,
    // physically separate so "what dreams need review" is a clean ls, never a
    // triggered-by filter). Outputs/handles stay slug-keyed-shared (no collision,
    // no review lifecycle). Explicit params.sessionsDir still overrides.
    const sessionsDir =
      params.sessionsDir ??
      (plan.triggeredBy === "mercury-dream" ? "forge/dreams/sessions" : "forge/sessions");

    // --- Step 2: Clean if requested ---
    if (params.clean) {
      for (const dir of [handlesDir, outputDir]) {
        const fullPath = params.orgRoot ? join(params.orgRoot, dir) : dir;
        if (existsSync(fullPath)) {
          rmSync(fullPath, { recursive: true });
        }
      }
    }

    // Ensure output directories exist (recursive creates parent + namespaced subdir)
    for (const dir of [handlesDir, outputDir, sessionsDir]) {
      const fullPath = params.orgRoot ? join(params.orgRoot, dir) : dir;
      mkdirSync(fullPath, { recursive: true });
    }
    console.log(`Plan: ${plan.totalAgents} agents across ${plan.depth} layers (width ${plan.width})`);

    // --- Step 4: Create manifest (or resume existing) ---
    const manifestDir = params.orgRoot ? join(params.orgRoot, sessionsDir) : sessionsDir;
    const manifest = new ManifestWriter(plan, manifestDir);
    const isResume = manifest.create({ resume: !params.clean });
    if (isResume) {
      console.log(`Manifest: ${manifest.manifestPath} (RESUMED — idempotent re-run)`);
    } else {
      console.log(`Manifest: ${manifest.manifestPath}`);
    }

    // --- Initialize state ---
    const state: PipelineState = {
      plan,
      status: "running",
      currentLayer: 0,
      started: new Date().toISOString().slice(0, 19),
      completed: null,
      verifiedHandles: new Map(),
      events: [],
    };

    // --- Step 5: Begin execution ---
    manifest.appendEvent({
      timestamp: state.started!,
      source: "pipeline",
      event: "status: running",
    });

    // --- Steps 6-10: Layer loop ---
    // Derive active layers from plan agents, not recipe layers.
    // RecipeBuilder may insert intermediate layers (hierarchical fan-in)
    // that don't exist in the recipe definition.
    const activeLayerNums = [...new Set(plan.agents.map(a => a.layer))]
      .sort((a, b) => a - b);

    for (const layerNum of activeLayerNums) {
      const layerAgents = plan.agents.filter(
        (a) => a.layer === layerNum
      );

      if (layerAgents.length === 0) continue;

      state.currentLayer = layerNum;

      // Execute layer
      const layerResult = await LayerRunner.execute(
        layerAgents,
        state,
        manifest,
        params,
        recipe.skipLayerPolicy
      );

      // Error recovery
      await ErrorRecovery.evaluate(
        layerResult,
        recipe,
        state,
        manifest,
        params
      );

      // Check for abort
      if (state.status === "failed" || state.status === "aborted") {
        console.log(`\nPipeline ${state.status} at layer ${layerNum}`);
        break;
      }
    }

    // --- Steps 11-12: Finalize ---

    // Determine final status
    if (state.status === "running") {
      const allCompleted = plan.agents.every(
        (a) => a.status === "completed" || a.status === "skipped"
      );
      const anyFailed = plan.agents.some((a) => a.status === "error");

      if (allCompleted && !anyFailed) {
        state.status = "complete";
      } else if (anyFailed) {
        state.status = "partial";
      }
    }

    state.completed = new Date().toISOString().slice(0, 19);

    manifest.appendEvent({
      timestamp: state.completed,
      source: "pipeline",
      event: `status: ${state.status}`,
    });

    manifest.finalize(state);

    // --- Step 13: Terminal-state cleanup ---
    if (["complete", "partial", "failed", "aborted"].includes(state.status)) {
      const cleaned = TerminalCleanup.run(plan.name, params, {
        cleanChunks: true,
        cleanOutputs: params.cleanOutputsOnComplete ?? false,
      });

      if (cleaned.length > 0) {
        manifest.appendEvent({
          timestamp: new Date().toISOString().slice(0, 19),
          source: "pipeline",
          event: "cleanup",
          detail: `removed ${cleaned.length} temp files`,
        });
        console.log(`Cleanup: removed ${cleaned.length} temp files`);
      }
    }

    // --- Summary ---
    const totalMs = Date.now() - startMs;
    const succeeded = plan.agents.filter((a) => a.status === "completed").length;

    console.log(`\n=== Pipeline ${state.status.toUpperCase()} ===`);
    console.log(`${succeeded}/${plan.totalAgents} agents completed`);
    console.log(`Total wall-clock: ${(totalMs / 1000).toFixed(1)}s`);
    console.log(`Manifest: ${manifest.manifestPath}`);

    return state;
  }
}
