/**
 * Recipe Type Definitions
 *
 * Recipes define pipeline topologies as typed configuration.
 * The markdown recipes in forge/recipes/ are documentation for humans;
 * these types are the machine-readable specification.
 */

/** Skip-layer access policy */
export type SkipLayerPolicy = "permissive" | "restrictive";

/** Agent roles in forge pipelines */
export type AgentRole = "gatherer" | "analyst" | "synthesizer" | "distiller";

/** Model selection for agent slots */
export type ModelChoice = "opus" | "sonnet" | "haiku" | "inherit";

/** Error handling policy per role */
export interface ErrorPolicy {
  /** How many re-dispatch attempts before giving up */
  maxRetries: number;
  /** Extra turns to add on re-dispatch */
  bonusTurns: number;
  /** Whether to proceed without this agent on final failure */
  skipOnFailure: boolean;
}

/**
 * A slot in a recipe layer that will become a concrete agent.
 *
 * Slots use placeholder patterns for dynamic expansion:
 * - "{source}" = one agent per source file in params.sources
 * - "{concern}" = one agent per entry in params.concerns[layerIndex]
 * - Literal string = fixed concern name (e.g., "synthesis")
 */
export interface AgentSlot {
  /** Role determines default max_turns, tools, model */
  role: AgentRole;
  /** Concern name or template placeholder */
  concern: string;
  /**
   * Where this agent reads from:
   * - "sources" = original source files from params
   * - "layer:N" = handle paths from layer N
   * - "layer:N:full" = full output paths from layer N (skip-layer)
   */
  inputs: Array<"sources" | `layer:${number}` | `layer:${number}:full`>;
  /** Override max_turns for this slot */
  maxTurns?: number;
  /** Override model for this slot */
  model?: ModelChoice;
  /** Additional tools beyond role defaults */
  extraTools?: string[];
  /** Whether this slot is optional (layer proceeds without it) */
  optional?: boolean;
  /**
   * Cap agents when expanding {source}. Sources batched evenly across maxAgents.
   * When not set or sources <= maxAgents: 1 agent per source (1:1 binding).
   * Only meaningful when concern is "{source}".
   */
  maxAgents?: number;
  /**
   * Token budget per chunk when expanding {chunk}.
   * Source file is split into ceil(tokens/chunkBudget) chunks.
   * Each chunk becomes a gatherer agent.
   * Only meaningful when concern is "{chunk}".
   */
  chunkBudget?: number;
  /**
   * Token overlap between adjacent chunks (in tokens).
   * Prevents context loss at boundaries. Default: 200 tokens (~800 chars).
   * Only meaningful when concern is "{chunk}".
   */
  chunkOverlap?: number;
  /**
   * Maximum chunk agents before inserting intermediate synthesis layers.
   * Default: 5. Only meaningful when concern is "{chunk}".
   */
  maxChunkFanIn?: number;
}

/** A layer in the recipe topology */
export interface LayerSpec {
  /** Layer number (0-based) */
  index: number;
  /** Agent slots in this layer */
  agents: AgentSlot[];
  /** Whether this layer is optional (skip if previous layer insufficient) */
  optional?: boolean;
}

/** Complete recipe definition */
export interface RecipeDefinition {
  /** Recipe name for registry lookup */
  name: string;
  /** Human-readable description */
  description: string;
  /** Skip-layer access policy */
  skipLayerPolicy: SkipLayerPolicy;
  /** Layer definitions (ordered by index) */
  layers: LayerSpec[];
  /** Default agent model if not overridden per-slot */
  defaultModel?: ModelChoice;
  /** Recipe-specific error handling overrides */
  errorOverrides?: Partial<Record<AgentRole, ErrorPolicy>>;
  /**
   * Recipe-specific prompt overrides per role.
   * When present, replaces the default task description for that role.
   * Use {concern} and {sources} as placeholders.
   */
  promptOverrides?: Partial<Record<AgentRole, string>>;
}
