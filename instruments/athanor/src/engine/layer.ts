/**
 * Layer Runner
 *
 * Executes all agents in a single pipeline layer sequentially.
 * For each agent: build prompt, call claudeQuery, verify outputs,
 * validate handle, log events to manifest.
 *
 * Sequential execution with configurable delays avoids subscription
 * rate limits (validated in Phase 0.5 spikes).
 */

import { existsSync } from "fs";
import { resolve } from "path";
import type { AgentAssignment, LayerResult, PipelineState, PipelineParams } from "./types";
import type { SkipLayerPolicy } from "../recipe/types";
import type { ManifestWriter } from "../provenance/manifest";
import { claudeQuery, forgeAgents, pipelineModelFor, sleep } from "../cli/claude";
import { HandleValidator } from "../validation/handle";
import { SourceHash } from "../validation/source-hash";
import { PromptBuilder } from "../agents/prompt-builder";
import { materializeChunk } from "./chunk";
import { recordAgentOutcome } from "./outcome";

export class LayerRunner {
  /**
   * Execute all agents in a layer sequentially.
   * Returns a LayerResult with per-agent status.
   */
  static async execute(
    agents: AgentAssignment[],
    state: PipelineState,
    manifest: ManifestWriter,
    params: PipelineParams,
    skipLayerPolicy: SkipLayerPolicy
  ): Promise<LayerResult> {
    const startMs = Date.now();
    const delayMs = params.delayMs ?? 2000;
    const layerNum = agents[0]?.layer ?? 0;

    console.log(`\n--- Layer ${layerNum}: ${agents.length} ${agents[0]?.role ?? "agent"}(s) ---`);

    // Materialize chunk files for any chunk-expanded agents in this layer
    for (const agent of agents) {
      if (agent.chunkSpec) {
        const chunkPath = materializeChunk(agent, params);
        // Replace the original source with the materialized chunk file
        agent.sources = [chunkPath];
        console.log(`  [${agent.concern}] materialized chunk ${agent.chunkSpec.index + 1}/${agent.chunkSpec.totalChunks} (${agent.chunkSpec.estimatedTokens} tokens)`);
      }
    }

    for (let i = 0; i < agents.length; i++) {
      const agent = agents[i];
      const cwd = params.orgRoot ?? process.cwd();

      // ── Idempotency: skip agents whose handles already exist and validate ──
      if (!params.clean) {
        const existingHandle = resolve(cwd, agent.handlePath);
        if (existsSync(existingHandle)) {
          const validation = HandleValidator.validate(existingHandle, state.plan.goal);
          if (validation.valid) {
            // R3: Check source-hash staleness
            const storedHash = SourceHash.extractFromHandle(existingHandle);
            const currentHash = SourceHash.compute(agent.sources, params.orgRoot);

            if (storedHash && storedHash !== currentHash) {
              manifest.appendEvent({
                timestamp: ts(),
                source: agent.concern,
                event: "stale",
                detail: `source-hash mismatch (stored: ${storedHash}, current: ${currentHash}), re-dispatching`,
              });
              console.log(`  [${agent.concern}] stale — sources changed since last run, re-dispatching`);
              // Fall through to re-dispatch
            } else {
              agent.status = "completed";
              state.verifiedHandles.set(agent.concern, agent.handlePath);
              manifest.appendEvent({
                timestamp: ts(),
                source: agent.concern,
                event: "skipped",
                detail: `handle exists (${validation.wordCount} words, idempotent)`,
              });
              console.log(`  [${agent.concern}] skipped — valid handle exists (${validation.wordCount} words)`);
              agent.attempts++;
              continue;
            }
          }
          // Handle exists but invalid (too short, etc.) — fall through to re-dispatch
          if (validation.errors.length > 0) {
            console.log(`  [${agent.concern}] handle exists but invalid (${validation.errors.join(", ")}), re-dispatching`);
          }
        }
      }

      console.log(`  [${agent.concern}] starting...`);
      manifest.appendEvent({
        timestamp: ts(),
        source: agent.concern,
        event: "started",
      });
      agent.status = "running";

      try {
        const prompt = PromptBuilder.build(agent, state, params, skipLayerPolicy);
        // Trigger-aware pin: Mercury dream pipelines run the dream tier,
        // operator pipelines the operator tier. Passed to BOTH the main
        // session (model) and the Task subagents (forgeAgents).
        const model = pipelineModelFor(agent.model, state.plan.triggeredBy);

        const result = await claudeQuery(prompt, {
          allowedTools: [...agent.tools, "Task"],
          model,
          agents: forgeAgents({ model }),
          cwd: params.orgRoot ?? process.cwd(),
          timeout: 480_000,
          appendSystemPrompt: PromptBuilder.systemPrompt(agent),
          permissionMode: "bypassPermissions",
        });

        agent.result = result;
        const completed = recordAgentOutcome(agent, state, manifest, cwd, {
          goal: state.plan.goal,
        });
        const outputExists = existsSync(resolve(cwd, agent.outputPath));
        if (completed) {
          console.log(
            `  [${agent.concern}] completed | handle: ${existsSync(resolve(cwd, agent.handlePath)) ? "YES" : "NO"}, output: ${outputExists ? "YES" : "NO"}`
          );
        } else {
          console.log(`  [${agent.concern}] ERROR: no files produced`);
        }

        // Log turn/token info
        if (result.num_turns) {
          console.log(`  [${agent.concern}] turns=${result.num_turns}, error=${result.is_error}`);
        }
      } catch (err) {
        // The subprocess was killed (commonly the 480s wall-clock timeout
        // SIGTERM) or errored. The forge dual-write lands artifacts before the
        // process exits, so a kill that arrives after the write still leaves a
        // complete result on disk. Salvage: if the handle/output are present,
        // record completion rather than a false failure — which would also
        // trigger a wasteful full re-dispatch that hits the same ceiling.
        const salvaged = recordAgentOutcome(agent, state, manifest, cwd, {
          salvage: true,
          errorDetail: String(err),
          goal: state.plan.goal,
        });
        if (salvaged) {
          console.log(
            `  [${agent.concern}] salvaged after process kill (artifacts landed) | ${String(err).slice(0, 80)}`
          );
        } else {
          console.log(`  [${agent.concern}] ERROR: ${String(err).slice(0, 100)}`);
        }
      }

      agent.attempts++;

      // Rate limit delay between agents (skip after last)
      if (delayMs > 0 && i < agents.length - 1) {
        await sleep(delayMs);
      }
    }

    const succeeded = agents.filter((a) => a.status === "completed").length;
    const wallClockMs = Date.now() - startMs;

    manifest.appendEvent({
      timestamp: ts(),
      source: "pipeline",
      event: `layer ${layerNum} complete (${succeeded}/${agents.length})`,
      detail: `${(wallClockMs / 1000).toFixed(1)}s wall-clock`,
    });

    console.log(
      `Layer ${layerNum}: ${succeeded}/${agents.length} completed (${(wallClockMs / 1000).toFixed(1)}s)`
    );

    return {
      layer: layerNum,
      total: agents.length,
      succeeded,
      agents,
      wallClockMs,
    };
  }
}

function ts(): string {
  return new Date().toISOString().slice(0, 19);
}
