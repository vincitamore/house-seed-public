/**
 * Engine Type Definitions
 *
 * Runtime types for pipeline execution state, agent assignments,
 * events, and results.
 */

import type { AgentRole, ModelChoice } from "../recipe/types";
import type { GovernanceTier } from "../validation/tier";
import type { ClaudeResult } from "../cli/claude";

/** Pipeline execution status */
export type PipelineStatus =
  | "planning"
  | "running"
  | "complete"
  | "partial"
  | "failed"
  | "aborted";

/** Individual agent execution status */
export type AgentStatus =
  | "pending"
  | "running"
  | "completed"
  | "error"
  | "skipped"
  | "retrying";

/**
 * Concrete agent assignment — a recipe slot resolved with user parameters.
 * Mutable during execution (status, attempts, result update).
 */
export interface AgentAssignment {
  concern: string;
  layer: number;
  role: AgentRole;
  handlePath: string;
  outputPath: string;
  sources: string[];
  maxTurns: number;
  model: ModelChoice;
  tools: string[];
  status: AgentStatus;
  attempts: number;
  result?: ClaudeResult;
  error?: string;
  /** Governance tier of source material (most restrictive among sources) */
  sourceTier?: GovernanceTier;
  /** Chunk specification (only present for {chunk}-expanded agents) */
  chunkSpec?: ChunkSpec;
}

/** Chunk partition metadata for {chunk} expansion */
export interface ChunkSpec {
  /** Original source file (relative to orgRoot) */
  sourceFile: string;
  /** 0-based chunk index */
  index: number;
  /** Total chunks for this source file */
  totalChunks: number;
  /** Start character offset in source */
  startChar: number;
  /** End character offset in source */
  endChar: number;
  /** Estimated token count for this chunk */
  estimatedTokens: number;
}

/**
 * Immutable execution plan — written once at manifest creation.
 * Captures the intent before execution begins.
 */
export interface PipelinePlan {
  name: string;
  recipe: string;
  goal: string;
  sources: string[];
  agents: AgentAssignment[];
  depth: number;
  width: number;
  totalAgents: number;
  triggeredBy?: 'operator' | 'mercury-dream';
}

/**
 * Mutable pipeline execution state.
 * Updated as agents complete and layers advance.
 */
export interface PipelineState {
  plan: PipelinePlan;
  status: PipelineStatus;
  currentLayer: number;
  started: string | null;
  completed: string | null;
  /** Verified handle paths: concern → handlePath */
  verifiedHandles: Map<string, string>;
  /** Append-only event log */
  events: PipelineEvent[];
}

/** Event logged during execution */
export interface PipelineEvent {
  timestamp: string;
  source: string; // concern slug or "pipeline"
  event: string;
  detail?: string;
}

/** Result of a single layer execution */
export interface LayerResult {
  layer: number;
  total: number;
  succeeded: number;
  agents: AgentAssignment[];
  wallClockMs: number;
}

/**
 * User-provided pipeline parameters.
 * Merged with recipe definition to produce a PipelinePlan.
 */
export interface PipelineParams {
  /** Recipe name to execute */
  recipe: string;
  /** Pipeline goal (1-line purpose statement) */
  goal: string;
  /** Source files to analyze */
  sources: string[];
  /** Override concern names per layer (for council-N analytical angles) */
  concerns?: Record<number, string[]>;
  /** Handle output directory (default: forge/handles) */
  handlesDir?: string;
  /** Full output directory (default: forge/output) */
  outputDir?: string;
  /** Manifest directory (default: forge/sessions) */
  sessionsDir?: string;
  /** Org root directory (default: cwd) */
  orgRoot?: string;
  /** Pipeline name slug for manifest */
  name?: string;
  /** Clean output dirs before running */
  clean?: boolean;
  /** Delay between sequential agent spawns in ms (default: 2000) */
  delayMs?: number;
  /** Recipe-specific prompt overrides per role (populated from recipe definition) */
  promptOverrides?: Partial<Record<string, string>>;
  /** Who triggered this pipeline */
  triggeredBy?: 'operator' | 'mercury-dream';
  /** Remove full outputs after successful completion (default: false) */
  cleanOutputsOnComplete?: boolean;
}
