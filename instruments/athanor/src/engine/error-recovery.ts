/**
 * Error Recovery
 *
 * Implements the forge-master error recovery table:
 *
 * | Problem                    | Response                                    |
 * |---------------------------|---------------------------------------------|
 * | Missing handle, output ok | Read full output, proceed, note gap          |
 * | Missing both files        | Re-dispatch once with max_turns + bonusTurns |
 * | Second failure same agent | Skip if non-critical, abort if critical       |
 * | Off-topic output          | Note drift, synthesizer works around it       |
 * | Low-confidence flag       | Read full output for verification             |
 */

import type { AgentRole, RecipeDefinition, ErrorPolicy } from "../recipe/types";
import type { AgentAssignment, LayerResult, PipelineState, PipelineParams } from "./types";
import type { ManifestWriter } from "../provenance/manifest";
import { PromptBuilder } from "../agents/prompt-builder";
import { claudeQuery, forgeAgents, pipelineModelFor } from "../cli/claude";
import { recordAgentOutcome } from "./outcome";

/** Default error policies per role (from forge-master conventions) */
const DEFAULT_POLICIES: Record<AgentRole, ErrorPolicy> = {
  gatherer: { maxRetries: 1, bonusTurns: 2, skipOnFailure: true },
  analyst: { maxRetries: 1, bonusTurns: 2, skipOnFailure: true },
  synthesizer: { maxRetries: 1, bonusTurns: 2, skipOnFailure: false },
  distiller: { maxRetries: 1, bonusTurns: 2, skipOnFailure: false },
};

export class ErrorRecovery {
  /**
   * Evaluate a layer result and attempt recovery for failed agents.
   * Mutates agent status and pipeline state as needed.
   */
  static async evaluate(
    layerResult: LayerResult,
    recipe: RecipeDefinition,
    state: PipelineState,
    manifest: ManifestWriter,
    params: PipelineParams
  ): Promise<void> {
    for (const agent of layerResult.agents) {
      if (agent.status !== "error") continue;

      const policy = this.getPolicy(agent.role, recipe);

      if (agent.attempts <= policy.maxRetries) {
        // Re-dispatch with bonus turns
        await this.redispatch(agent, policy, state, manifest, params, recipe);
      } else if (policy.skipOnFailure) {
        // Non-critical: skip and proceed
        agent.status = "skipped";
        manifest.appendEvent({
          timestamp: new Date().toISOString().slice(0, 19),
          source: agent.concern,
          event: "skipped",
          detail: `max retries exceeded (${agent.attempts} attempts), non-critical`,
        });
      } else {
        // Critical agent failed — mark pipeline as failed
        state.status = "failed";
        manifest.appendEvent({
          timestamp: new Date().toISOString().slice(0, 19),
          source: "pipeline",
          event: "status: failed",
          detail: `critical agent ${agent.concern} (${agent.role}) failed after ${agent.attempts} attempts`,
        });
        return; // Stop evaluating further agents
      }
    }
  }

  /** Re-dispatch a failed agent with increased max_turns */
  private static async redispatch(
    agent: AgentAssignment,
    policy: ErrorPolicy,
    state: PipelineState,
    manifest: ManifestWriter,
    params: PipelineParams,
    recipe: RecipeDefinition
  ): Promise<void> {
    agent.maxTurns += policy.bonusTurns;
    agent.status = "retrying";

    manifest.appendEvent({
      timestamp: new Date().toISOString().slice(0, 19),
      source: agent.concern,
      event: "started",
      detail: `attempt ${agent.attempts + 1}, max_turns=${agent.maxTurns}`,
    });

    try {
      const prompt = PromptBuilder.build(agent, state, params, recipe.skipLayerPolicy);
      // Trigger-aware pin — same resolution as LayerRunner's first dispatch.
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
      agent.attempts++;

      const cwd = params.orgRoot ?? process.cwd();
      recordAgentOutcome(agent, state, manifest, cwd, {
        goal: state.plan.goal,
        errorDetail: "no files produced after retry",
      });
    } catch (err) {
      agent.attempts++;
      // Same salvage as the first dispatch: a SIGTERM/kill arriving after the
      // dual-write leaves complete artifacts on disk — count them as done
      // rather than logging a false post-retry failure.
      recordAgentOutcome(agent, state, manifest, params.orgRoot ?? process.cwd(), {
        salvage: true,
        errorDetail: String(err),
        goal: state.plan.goal,
      });
    }
  }

  /** Get error policy for a role, with recipe overrides */
  private static getPolicy(
    role: AgentRole,
    recipe: RecipeDefinition
  ): ErrorPolicy {
    const override = recipe.errorOverrides?.[role];
    return { ...DEFAULT_POLICIES[role], ...override };
  }
}
