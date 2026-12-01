# Design 03: Agent Topology

The capability that Claude Code denies us: agents that spawn agents.

## The Core Insight

In Claude Code, the main session is the only entity with the Task tool. Subagents cannot spawn further subagents. In Athanor, `spawn_agent` is just another tool. Any agent that has it can spawn children. Children can have it too. Unlimited depth.

## How It Works

Each agent is a separate API conversation. The `spawn_agent` tool is implemented by the harness (not the API) — it creates a new conversation, runs it to completion, and returns the result to the parent.

```
                    ┌─────────────┐
                    │ Orchestrator│ (conversation 1)
                    │  depth: 0   │
                    └──────┬──────┘
                           │ spawn_agent
                    ┌──────▼──────┐
                    │  Gatherer   │ (conversation 2)
                    │  depth: 1   │
                    └──────┬──────┘
                           │ spawn_agent
                    ┌──────▼──────┐
                    │  Analyst    │ (conversation 3)
                    │  depth: 2   │
                    └─────────────┘
```

Each conversation has:
- Its own messages array (context)
- Its own system prompt
- Its own tool set
- Its own token usage tracking

The parent is blocked while the child runs. The child's final text becomes the tool_result for the parent's spawn_agent call.

## The spawn_agent Tool

```typescript
const spawnAgentTool: AthanorTool = {
  name: "spawn_agent",
  description: "Spawn a sub-agent with its own conversation. The agent runs independently and returns its result. Sub-agents can themselves spawn further sub-agents if granted the spawn_agent tool.",
  input_schema: {
    type: "object",
    properties: {
      role: {
        type: "string",
        description: "Short role description (e.g., 'gatherer', 'analyst', 'summarizer')",
      },
      task: {
        type: "string",
        description: "Complete task instructions. Include file paths and output expectations.",
      },
      tools: {
        type: "array",
        items: { type: "string" },
        description: "Tool set for this agent. Options: 'read_file', 'write_file', 'list_directory', 'search_files', 'search_content', 'spawn_agent'. Defaults to ['read_file', 'write_file'].",
      },
      max_turns: {
        type: "number",
        description: "Maximum conversation turns for this agent. Default: 10.",
      },
    },
    required: ["role", "task"],
  },
};
```

## Agent Spawner Implementation

```typescript
interface AgentConfig {
  role: string;
  task: string;
  tools?: string[];
  maxTurns?: number;
}

interface AgentResult {
  text: string;
  usage: { input: number; output: number };
  turns: number;
  depth: number;
}

async function spawnAgent(
  config: AgentConfig,
  parentDepth: number,
  globalState: GlobalState
): Promise<AgentResult> {
  const depth = parentDepth + 1;

  // Depth guard
  if (depth > globalState.maxDepth) {
    return {
      text: `Error: Maximum agent depth (${globalState.maxDepth}) exceeded.`,
      usage: { input: 0, output: 0 },
      turns: 0,
      depth,
    };
  }

  // Build tool set
  const toolNames = config.tools ?? ["read_file", "write_file"];
  const tools = toolNames.map(name => TOOL_DEFINITIONS[name]).filter(Boolean);

  // Build executor (with recursive spawn capability if granted)
  const canSpawn = toolNames.includes("spawn_agent");
  const executor = createExecutor(
    globalState.workingDir,
    toolNames,
    canSpawn ? (childConfig) => spawnAgent(childConfig, depth, globalState) : undefined,
  );

  // Build system prompt
  const systemPrompt = buildAgentSystemPrompt(config.role, depth);

  // Run conversation to completion
  const result = await conversation(
    systemPrompt,
    config.task,
    tools,
    executor,
    { maxTurns: config.maxTurns ?? 10, model: globalState.model }
  );

  // Track usage globally
  globalState.totalUsage.input += result.usage.input;
  globalState.totalUsage.output += result.usage.output;
  globalState.agentCount++;

  return {
    text: result.text,
    usage: result.usage,
    turns: result.turns,
    depth,
  };
}
```

## Global State

Tracks cross-agent concerns.

```typescript
interface GlobalState {
  model: string;                     // "claude-opus-4-6"
  workingDir: string;                // Root path for file operations
  maxDepth: number;                  // Default: 4
  maxAgents: number;                 // Default: 20
  agentCount: number;                // Running total
  totalUsage: { input: number; output: number };
  allowedRoots: string[];            // Path sandboxing
}
```

## Topology Patterns (Mapping Forge to Athanor)

### Gather-Synthesize

```
Orchestrator
  ├── spawn Gatherer A → writes forge/handles/layer0-topic-a.md
  ├── spawn Gatherer B → writes forge/handles/layer0-topic-b.md
  └── spawn Synthesizer → reads handles, writes forge/handles/layer1-synthesis.md
```

In Claude Code: orchestrator manually dispatches, waits, reads handles, dispatches again.
In Athanor: orchestrator spawns all three; synthesizer can be spawned by a gatherer or by the orchestrator after gatherers complete.

### Council-N

```
Orchestrator
  ├── spawn Analyst (structural lens) → writes handle
  ├── spawn Analyst (usability lens) → writes handle
  ├── spawn Analyst (drift lens) → writes handle
  └── spawn Synthesizer → reads all handles, reconciles
```

Same as Claude Code but without the manual turn-by-turn orchestration.

### Deep Pipeline (NEW — impossible in Claude Code)

```
Orchestrator
  └── spawn Pipeline Manager
        ├── spawn Gatherer → writes layer0 handle
        │     └── spawn Sub-Gatherer → reads specific files
        ├── spawn Analyst → reads layer0, writes layer1
        │     └── spawn Verifier → checks analyst claims
        └── spawn Synthesizer → reads layer1, writes final
              └── spawn Distiller → creates KB article
```

4-level depth. Pipeline Manager is itself an agent. Each layer can spawn helpers. This is structurally impossible in Claude Code where only the main session can spawn.

## Constraints and Guards

### Depth Limit

Default max depth: 4. Configurable per pipeline. Beyond 4, diminishing returns and compounding latency.

```
Depth 0: Orchestrator / Pipeline Manager
Depth 1: Primary agents (gatherers, analysts)
Depth 2: Support agents (verifiers, sub-gatherers)
Depth 3: Leaf agents (specific lookups, calculations)
```

### Agent Count Limit

Default max agents: 20 per pipeline. Prevents runaway spawning.

### Cost Budget

Global state tracks cumulative token usage. Can set a budget ceiling:

```typescript
if (globalState.totalUsage.input + globalState.totalUsage.output > globalState.maxTokens) {
  return { text: "Error: Token budget exceeded.", ... };
}
```

### No Parallel Agent Execution (Phase 1)

In Phase 1, agents run sequentially — parent blocks while child runs. This is simpler to implement and reason about.

Phase 2 can add parallel execution:
```typescript
// Future: parallel spawning
const results = await Promise.all([
  spawnAgent(gathererA, depth, globalState),
  spawnAgent(gathererB, depth, globalState),
]);
```

This requires concurrent API calls and concurrent file writes, which adds complexity.

## Communication Patterns

### Via Tool Results (direct)

The simplest pattern. Child's final text flows back as the parent's tool_result.

```
Parent calls spawn_agent("gather research from X")
Child runs, returns "Found 3 key insights: ..."
Parent sees this as tool_result, continues reasoning
```

### Via File Handles (forge pattern)

The proven pattern from our forge system. Child writes to forge/, parent reads.

```
Parent calls spawn_agent("Read X, write handle to forge/handles/layer0-topic.md")
Child writes handle file, returns "Handle written to forge/handles/layer0-topic.md"
Parent calls spawn_agent("Read forge/handles/layer0-topic.md, synthesize...")
Second child reads the handle, reasons from it
```

**Both patterns work.** Direct is simpler for shallow topologies. File handles are better for wide pipelines where multiple agents need the same data.

## Relationship to Forge Conventions

Everything we learned in forge carries over:

| Forge Convention | Athanor Equivalent |
|-----------------|-------------------|
| Dual-write (handle + full) | Same, via write_file tool |
| Handle-first ordering | Same, in agent instructions |
| Directive prompts | Same, in spawn_agent task field |
| Preamble (read README.md) | Same, or embed in system prompt |
| max_turns per role | max_turns in spawn_agent |
| Layer naming (layerN-concern) | Same, in file paths |

## Open Questions

1. **Should children inherit their parent's system prompt?**
   - No. Each agent gets a role-specific prompt. Context inheritance is via files.

2. **Can an agent spawn agents in parallel?**
   - Phase 1: No (sequential only). Phase 2: Yes via Promise.all.
   - API supports concurrent requests. The complexity is in file coordination.

3. **How do we visualize agent trees?**
   - GlobalState could track a tree structure for debugging/display.
   - Log each spawn with depth, role, parent ID.

4. **What happens when a child fails?**
   - Return error text as tool_result. Parent decides what to do.
   - Don't retry automatically — let the parent (or its parent) handle it.
