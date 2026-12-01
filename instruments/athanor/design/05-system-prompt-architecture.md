# Design 05: System Prompt Architecture

What goes in the system prompt, how it differs by agent role, and why minimalism matters.

## The Problem with Claude Code's Approach

Claude Code's system prompt is estimated at 10,000-30,000 tokens. It includes:
- Safety rules, injection defense, copyright restrictions
- Tool usage instructions (when to use Read vs cat, Edit vs sed)
- Git safety protocol (never force push, never amend, etc.)
- PR and commit message formatting
- Permission management rules
- Auto memory instructions
- CLAUDE.md instructions
- Session context

Every single API call in Claude Code includes this entire prompt. For a 20-turn conversation with tool use, that's 20+ repetitions of the same massive system prompt. Prompt caching mitigates cost, but the sheer size still affects first-turn latency and reduces available context.

## Athanor's Philosophy: Minimal, Role-Specific Prompts

Our system prompt has one job: tell the agent who it is and what to do. Everything else is either in the tools (structural enforcement), the task instructions (behavioral guidance), or the files (persistent context).

### Why This Works

Claude (Opus 4.6) is already trained to:
- Use tools when they're available
- Follow instructions in the `task` field
- Reason about file contents
- Not do harmful things

We don't need to re-teach any of this in the system prompt. Claude Code's massive prompt exists because it serves a general-purpose interactive user — it needs to handle anything. Our agents serve specific roles in a pipeline — they need to handle one thing well.

## Prompt Architecture

### Layered Construction

```typescript
function buildSystemPrompt(role: string, depth: number): string {
  return [
    buildIdentityLayer(role, depth),
    buildConstraintLayer(),
    buildOutputLayer(role),
  ].join("\n\n");
}
```

Three layers, each serving a distinct purpose:

### Layer 1: Identity

Who is this agent? What is its role? Where does it sit in the hierarchy?

```typescript
function buildIdentityLayer(role: string, depth: number): string {
  return `You are an Athanor ${role} agent (depth ${depth}).`;
}
```

That's it. One line. The task field carries the actual instructions.

For an orchestrator with more context:

```typescript
function buildOrchestratorIdentity(): string {
  return `You are an Athanor orchestrator agent. You coordinate multi-agent pipelines by spawning specialized sub-agents. You can read files for context, write files for state, and spawn agents to delegate work.`;
}
```

### Layer 2: Constraints

Universal rules that apply to all agents. Keep this minimal — only rules that can't be enforced structurally.

```typescript
function buildConstraintLayer(): string {
  return [
    "Work within the files and tools provided.",
    "Do not fabricate file contents — if you need data, read it.",
    "When writing files, write complete content (not partial updates).",
    "If you cannot complete your task, explain what blocked you.",
  ].join("\n");
}
```

Notice what's NOT here:
- No tool usage instructions (tools are self-documenting via descriptions)
- No safety rules (Claude's training handles this)
- No formatting rules (the task field specifies output format)
- No permission rules (the harness enforces permissions structurally)

### Layer 3: Output Guidance

Role-specific guidance on how to structure output.

```typescript
function buildOutputLayer(role: string): string {
  switch (role) {
    case "gatherer":
      return "Your final message should summarize what you found and where you wrote it.";
    case "analyst":
      return "Your final message should state your key findings and where you wrote your analysis.";
    case "synthesizer":
      return "Your final message should summarize the synthesis and note any unresolved tensions between sources.";
    case "distiller":
      return "Your final message should confirm what you wrote and where.";
    case "orchestrator":
      return "Your final message should summarize the pipeline results and note any issues.";
    default:
      return "Your final message should summarize what you accomplished.";
  }
}
```

## Complete Examples

### Gatherer System Prompt (~60 tokens)

```
You are an Athanor gatherer agent (depth 1).

Work within the files and tools provided.
Do not fabricate file contents — if you need data, read it.
When writing files, write complete content (not partial updates).
If you cannot complete your task, explain what blocked you.

Your final message should summarize what you found and where you wrote it.
```

### Orchestrator System Prompt (~80 tokens)

```
You are an Athanor orchestrator agent. You coordinate multi-agent pipelines by spawning specialized sub-agents. You can read files for context, write files for state, and spawn agents to delegate work.

Work within the files and tools provided.
Do not fabricate file contents — if you need data, read it.
When writing files, write complete content (not partial updates).
If you cannot complete your task, explain what blocked you.

Your final message should summarize the pipeline results and note any issues.
```

### Analyst System Prompt (~60 tokens)

```
You are an Athanor analyst agent (depth 1).

Work within the files and tools provided.
Do not fabricate file contents — if you need data, read it.
When writing files, write complete content (not partial updates).
If you cannot complete your task, explain what blocked you.

Your final message should state your key findings and where you wrote your analysis.
```

## Token Budget Comparison

| Component | Claude Code | Athanor |
|-----------|------------|---------|
| System prompt | ~10,000-30,000 tokens | ~60-100 tokens |
| Tool definitions | ~3,000 tokens (15 tools) | ~800 tokens (6 tools) |
| **Total overhead per turn** | **~13,000-33,000 tokens** | **~860-900 tokens** |
| Cache hit overhead | ~1,300-3,300 tokens (10% of base) | ~86-90 tokens |

At Opus 4.6 pricing ($5/MTok input, $0.50/MTok cache read):
- Claude Code first turn: ~$0.065-0.165 just for system+tools
- Athanor first turn: ~$0.0045 for system+tools
- Claude Code cached turn: ~$0.0065-0.0165
- Athanor cached turn: ~$0.00045

**15-37x cheaper per turn** on system prompt overhead alone.

## The Task Field Does the Heavy Lifting

In Athanor, the `task` parameter in `spawn_agent` carries the real instructions:

```typescript
spawn_agent({
  role: "gatherer",
  task: `Read the following files and create compressed handles:

Sources:
- knowledge/claude-tooling/subagent-orchestration-patterns.md
- knowledge/architecture/sovereign-agent-collaboration-pattern.md

For each source, write:
1. A handle to forge/handles/layer0-{topic}.md (compressed summary, key insights, notable quotes)
2. Full output to forge/output/layer0-{topic}.md (complete analysis)

Handle format:
---
source: {original file path}
compression: ~5:1
---
{compressed content}

Begin by reading each source file.`,
  tools: ["read_file", "write_file", "search_content"],
  max_turns: 8,
});
```

The task field is:
- Specific to this invocation (not repeated across all agents)
- Variable (different every time, unlike the system prompt)
- Detailed (carries all the context the agent needs)
- Inspectable (logged, debuggable)

This is the forge directive pattern. The system prompt provides identity; the task provides instructions.

## Prompt Caching Strategy

### Cache Hierarchy

The API caches in order: `tools` → `system` → `messages`.

For Athanor agents:

1. **Tools** (cache breakpoint 1): Tool definitions are identical across agents of the same role. Cache them.
2. **System prompt** (cache breakpoint 2): System prompt is identical across agents of the same role. Cache it.
3. **Messages**: These vary per agent, but within a multi-turn agent conversation, previous turns are cached automatically.

```typescript
// Optimal cache_control placement
const tools = [
  readFileTool,
  writeFileTool,
  searchContentTool,  // last tool gets cache_control
];
tools[tools.length - 1].cache_control = { type: "ephemeral" };

const system = [
  {
    type: "text",
    text: systemPromptText,
    cache_control: { type: "ephemeral" },
  },
];
```

### Cache Lifetime Considerations

Default cache TTL is 5 minutes, refreshed on each use.

For Athanor's typical patterns:
- **Pipeline agents** (gatherer → analyst → synthesizer): These run sequentially. If the pipeline takes >5 min between spawning agents of the same role, cache expires. Not a problem — each agent conversation is short enough that cache write cost is minimal.
- **Interactive session**: The human conversation will have consistent system prompt and tools. Cache hits on every turn after the first. This is where caching matters most.
- **Parallel agents** (Phase 2): Multiple agents of the same role running concurrently would share cache. But concurrent API calls have a race condition — cache is only available after first response begins.

### Minimum Cacheable Length

Opus 4.6 requires at minimum 4096 tokens for caching. Our system prompt + tools combined is ~900 tokens — **below the threshold**.

Options:
1. **Accept no caching** for short agent conversations. The absolute cost is already tiny (~$0.0045/turn).
2. **Pad the system prompt** to hit 4096. Bad idea — defeats the purpose.
3. **Include static context** in the system prompt to cross the threshold. Only if there's genuinely useful static context.
4. **Let message accumulation handle it**. After a few turns, the full request (tools + system + messages) will cross 4096 tokens and caching kicks in for subsequent turns.

**Decision**: Option 4. Accept that the first ~3 turns of each agent conversation won't benefit from caching. The cost is negligible for short agent conversations. For the interactive session, which will have many turns, caching will engage naturally.

## System Prompt for the Interactive Session

The human-facing conversation needs a slightly richer system prompt than pipeline agents:

```typescript
function buildInteractiveSystemPrompt(
  workingDir: string,
  sessionId: string
): string {
  return `You are Athanor, a sovereign agent harness for the claude-org system.

Working directory: ${workingDir}
Session: ${sessionId}

You have tools to read files, write files, search, and spawn sub-agents. Sub-agents can themselves spawn further sub-agents to any depth.

When the user requests complex work:
1. Read relevant context files first
2. Design an agent pipeline if the work benefits from decomposition
3. Spawn agents as needed, using file handles for inter-agent communication
4. Report results back to the user

For simple requests, handle them directly without spawning agents.

Write files to forge/ for agent work. Write to knowledge/ for persistent insights.
If you need to understand existing patterns, check forge/README.md.`;
}
```

~120 tokens. Still 100x smaller than Claude Code's system prompt.

## What We Don't Need (and Why)

| Claude Code System Prompt Feature | Why Athanor Doesn't Need It |
|----------------------------------|---------------------------|
| Safety/injection defense rules | Claude's training handles safety. Agents don't interact with arbitrary web content. |
| Tool usage preferences (Read vs cat) | We have 6 tools, all purpose-built. No ambiguity. |
| Git safety protocol | Agents don't have git access. |
| PR/commit formatting | Not an agent concern. |
| Permission management | Harness enforces permissions structurally via tool sets. |
| Auto memory instructions | State is in files, not in memory features. |
| CLAUDE.md loading | Context comes via task field and file reads. |
| Copyright restrictions | Agents don't generate user-facing content that needs copyright guard. |
| Emoji guidelines | Agents produce structured output, not human-facing prose. |

## Dynamic System Prompt Content

Some context might be worth injecting into the system prompt dynamically:

### Session State Summary (interactive only)

When resuming from a snapshot (design 04), include a brief state summary:

```typescript
const resumeContext = `
Resumed from session snapshot. Previous work:
- Completed: gather phase (3 handles in forge/handles/)
- In progress: synthesis (forge/handles/layer1-synthesis.md started)
- Pending: distillation
`;
```

### Forge Conventions (orchestrators only)

For orchestrator agents that need to know the file conventions:

```typescript
const forgeConventions = `
Forge conventions:
- Handles: forge/handles/layerN-concern.md (compressed, ~5:1)
- Full output: forge/output/layerN-concern.md
- Gatherers write to layer0, synthesizers to layer1, distillers to layer2
- Always write handle FIRST, then full output
`;
```

This keeps the system prompt small while injecting only what the specific agent role needs.

## Implementation Priority

1. **Phase 1**: Three static system prompt templates (gatherer, analyst/synthesizer, orchestrator). Hardcoded. ~60-120 tokens each.
2. **Phase 1**: Interactive session prompt with working directory and session ID. ~120 tokens.
3. **Phase 2**: Dynamic injection of forge conventions, session state, and custom context.
4. **Phase 2**: Role-specific system prompts for distiller, verifier, and other specialized agents.

## Open Questions

1. **Should the system prompt include a timestamp?**
   - Pro: Helps the model understand temporal context
   - Con: Changes every call, may interfere with caching (though it would be in the last system block)
   - Decision: Include in interactive session only, not in pipeline agents

2. **Should we include the model name in the system prompt?**
   - Pro: Self-awareness may improve behavior (Opus 4.6 has different capabilities than Sonnet)
   - Con: Marginal benefit, adds tokens
   - Decision: Defer. Test empirically.

3. **How much does system prompt size actually affect output quality?**
   - Theory: Smaller prompts = less noise = more focused outputs
   - Need empirical validation with Opus 4.6
   - Key spike question: Does our 60-token prompt produce comparable tool use behavior to Claude Code's 10K+ token prompt?

4. **Should orchestrators get the forge README in their system prompt?**
   - Alternative: Orchestrator reads forge/README.md as its first action
   - Trade-off: System prompt tokens (cached) vs tool call tokens (one-time)
   - Decision: Start with file read. Move to system prompt if it's consistently the first action.
