# Design 04: Context Management

The hardest problem. Claude Code handles this invisibly. We need to handle it ourselves.

## The Problem

Opus 4.6 has a 200K token context window. A conversation accumulates tokens:
- System prompt: ~500-2000 tokens (ours)
- Tool definitions: ~800 tokens (our 6 tools)
- Each turn: input tokens (growing) + output tokens
- Tool results: can be large (file contents, search results)

Without management, a 20-turn conversation with file reads easily hits 100K+ tokens. Cost and quality both degrade.

## Context Window Arithmetic

```
Available = 200,000 - system_prompt - tool_definitions
Consumed = sum(all messages in conversation history)
Remaining = Available - Consumed
max_tokens must be ≤ Remaining (hard limit in Opus 4.6)
```

If we set max_tokens to 8192 and the conversation history is at 195K, the API will error.

## Strategy: Three-Tier Approach

### Tier 1: Prevention (avoid consuming context unnecessarily)

**Tool result truncation** (from design 02):
- Cap file reads at 4000 chars with `[truncated]` marker
- Cap search results at 100 matches
- Cap directory listings at 500 entries

**Scoped agents** (from design 03):
- Each agent gets its own context window (200K each)
- Agent contexts are independent — no accumulation across agents
- The parent sees only the child's final result, not its full conversation

This is already massive. A 5-agent pipeline uses 5 x 200K = 1M tokens of context space, with no single conversation exceeding 200K.

**Minimal system prompts** (design 05):
- Our system prompt: ~500-2000 tokens
- Claude Code's: estimated 10,000-30,000 tokens (all safety rules, tool descriptions, instructions)
- 10-20x reduction in per-conversation overhead

### Tier 2: Monitoring (know where you are)

Track token consumption per conversation.

```typescript
interface ContextTracker {
  maxContext: number;            // 200,000
  systemTokens: number;         // Counted once at start
  toolTokens: number;           // Counted once at start
  messageTokens: number;        // Updated each turn
  lastResponseUsage: Usage;     // From API response

  available(): number;
  utilizationPct(): number;
  needsCompaction(): boolean;   // > 70% utilization
}
```

**Token counting**: The API returns `usage.input_tokens` in every response. This tells us how many tokens the full request consumed. We can track the growth rate.

**Proactive warning**: When utilization exceeds 70%, flag it. When it exceeds 85%, trigger compaction.

### Tier 3: Compaction (when context gets full)

This is the hard part. Claude Code does this automatically and invisibly. We need to do it explicitly.

**Approach: Summarize-and-reset**

When context utilization hits 85%:

1. Take the current messages array
2. Ask Claude to summarize the conversation so far (what's been discussed, decided, accomplished)
3. Start a new messages array with:
   - Same system prompt
   - A "context recovery" user message containing the summary
   - The most recent 2-3 exchanges (preserved verbatim for continuity)

```typescript
async function compactContext(
  messages: MessageParam[],
  system: string,
  model: string
): Promise<MessageParam[]> {
  // Ask Claude to summarize (using a separate, cheap conversation)
  const summaryResponse = await client.messages.create({
    model: "claude-sonnet-4-5-20250929",  // Use Sonnet for cost
    max_tokens: 2000,
    system: "Summarize this conversation concisely. Include: key decisions, current task state, important context. Be factual and complete.",
    messages: [
      {
        role: "user",
        content: `Summarize this conversation:\n\n${serializeMessages(messages)}`,
      },
    ],
  });

  const summary = extractText(summaryResponse);

  // Keep last 2-3 exchanges for continuity
  const recentMessages = messages.slice(-6);  // 3 exchanges = 6 messages

  // Build compacted messages
  return [
    {
      role: "user",
      content: `[Context Recovery] Previous conversation summary:\n\n${summary}\n\n---\nContinuing from where we left off.`,
    },
    {
      role: "assistant",
      content: "I understand the context. Let me continue from where we left off.",
    },
    ...recentMessages,
  ];
}
```

**Trade-offs**:
- Summary loses detail (inevitable)
- Using Sonnet for summary saves cost (~10x cheaper than Opus for a one-shot summary)
- Keeping recent exchanges preserves immediate continuity
- The model may lose track of earlier decisions — file-based state mitigates this

### Alternative: Session Snapshots (Forge Pattern)

Instead of summarizing conversation history, write the current state to a file and start fresh.

```typescript
async function snapshotAndReset(
  messages: MessageParam[],
  sessionId: string
): Promise<MessageParam[]> {
  // Write session state to disk
  const snapshotPath = `forge/sessions/${sessionId}-${Date.now()}.md`;
  const snapshot = buildSessionSnapshot(messages);
  writeFileSync(snapshotPath, snapshot);

  // New conversation starts by reading the snapshot
  return [
    {
      role: "user",
      content: `Read ${snapshotPath} for context from your previous session. Continue the work described there.`,
    },
  ];
}
```

This is the forge pattern applied to context management. The snapshot is a handle. The new conversation reads it as a file, consuming only as much context as the snapshot requires.

**This is probably the better approach for Athanor.** It's consistent with our file-based philosophy, the snapshot is inspectable and persistent, and it degrades more gracefully than in-conversation summarization.

## Extended Thinking Considerations

With adaptive thinking on Opus 4.6:
- Thinking tokens from previous turns are stripped (not counted toward context)
- Current turn thinking counts toward max_tokens
- This means context growth is slower than it appears — thinking doesn't accumulate
- But you're still billed for thinking output tokens

## Prompt Caching

The API supports prompt caching:
- System prompt: cached across requests (same conversation)
- Tool definitions: cached across requests
- Messages: cached if unchanged from last request
- Cache hits reduce input costs by ~90%

**For Athanor**: Our system prompt and tools stay constant across a conversation. This means every turn after the first gets significant cache benefits. Important for cost modeling (design 06).

Cache invalidation:
- Changing thinking parameters invalidates message cache
- Changing system prompt invalidates everything
- Tool definition changes invalidate tool cache

**Strategy**: Keep system prompt and thinking config stable within a conversation. Don't change thinking parameters mid-conversation.

## Per-Agent Context (the key advantage)

The most important context management feature is architectural, not algorithmic:

**In Claude Code**: One conversation, all agents share it. 20-turn pipeline = 20 turns of one context window.

**In Athanor**: Each agent gets its own 200K window. A 5-agent pipeline with 4 turns each = 5 independent 4-turn conversations. Total context capacity: 1M tokens. No single conversation exceeds 200K.

This means most agent conversations will never need compaction. A gatherer with 6 turns reading 5 files uses maybe 30K tokens total. An analyst synthesizing from 3 handles uses maybe 20K. The only conversation that might hit limits is a long-running interactive session with the human.

## Implementation Priority

1. **Tier 1 (Prevention)**: Built into tool system and agent topology. Already designed.
2. **Tier 2 (Monitoring)**: Simple token tracking. Implement in Phase 1.
3. **Tier 3 (Compaction)**: Session snapshot approach. Implement in Phase 1 for the interactive session, defer for agents (they shouldn't need it).

## Open Questions

1. **How accurate is the API's token counting for our purposes?**
   - `usage.input_tokens` counts everything including system prompt and tools
   - We need to subtract constant overhead to get message-only count
   - Token counting endpoint available for pre-flight checks

2. **What's the right compaction threshold?**
   - 70% warning, 85% compaction is a guess
   - Need empirical data from real conversations
   - Different for interactive (long) vs agent (short) conversations

3. **Should we use Anthropic's Files API for large context?**
   - Files API lets you upload once and reference across conversations
   - Could be useful for large knowledge base files
   - Deferred to Phase 2

4. **How does extended thinking interact with our context tracking?**
   - Thinking tokens are billed but stripped from context in next turn
   - Our tracker needs to account for this (don't count thinking in `messageTokens`)
   - API's `usage` fields should give us what we need
