/**
 * Agent Type Registry
 *
 * Maps agent roles to their default capabilities: tools, model,
 * max_turns, and system prompt fragments. The pipeline engine
 * consults this when building concrete agent assignments from
 * recipe slots.
 */

import type { AgentRole, ModelChoice } from "../recipe/types";

export interface AgentCapabilities {
  role: AgentRole;
  defaultMaxTurns: number;
  defaultTools: string[];
  defaultModel: ModelChoice;
  /** Identifier for the forge agent preset in forgeAgents() */
  forgeAgentKey: string;
}

export class AgentTypeRegistry {
  private registry = new Map<AgentRole, AgentCapabilities>();

  constructor() {
    this.register({
      role: "gatherer",
      defaultMaxTurns: 6,
      defaultTools: ["Read", "Write", "Glob", "Grep"],
      defaultModel: "opus",
      forgeAgentKey: "forge-gatherer",
    });
    this.register({
      role: "analyst",
      defaultMaxTurns: 8,
      defaultTools: ["Read", "Write"],
      defaultModel: "opus",
      forgeAgentKey: "forge-analyst",
    });
    this.register({
      role: "synthesizer",
      defaultMaxTurns: 8,
      defaultTools: ["Read", "Write"],
      defaultModel: "opus",
      forgeAgentKey: "forge-synthesizer",
    });
    this.register({
      role: "distiller",
      defaultMaxTurns: 5, // Raised from 3 per terminal-node recovery
      defaultTools: ["Read", "Write", "Glob", "Grep"],
      defaultModel: "opus",
      forgeAgentKey: "forge-distiller",
    });
  }

  get(role: AgentRole): AgentCapabilities {
    const caps = this.registry.get(role);
    if (!caps) throw new Error(`Unknown agent role: ${role}`);
    return caps;
  }

  has(role: AgentRole): boolean {
    return this.registry.has(role);
  }

  private register(caps: AgentCapabilities): void {
    this.registry.set(caps.role, caps);
  }
}
