# Design 01: Conversation Loop

The core primitive. Everything else — tools, agents, context management — builds on this.

## The Loop

```
                    ┌──────────────────────┐
                    │   Create message     │
                    │   (API call)         │
                    └──────────┬───────────┘
                               │
                    ┌──────────▼───────────┐
                    │   Process response   │
                    │   content blocks     │
                    └──────────┬───────────┘
                               │
                ┌──────────────┴──────────────┐
                │                             │
     ┌──────────▼──────────┐      ┌───────────▼──────────┐
     │ stop_reason:        │      │ stop_reason:         │
     │ "end_turn"          │      │ "tool_use"           │
     │ "max_tokens"        │      │                      │
     │ "stop_sequence"     │      │ Execute tools        │
     │                     │      │ Collect results      │
     │ → Return final text │      │ Append to messages   │
     └─────────────────────┘      └───────────┬──────────┘
                                              │
                                   ┌──────────▼──────────┐
                                   │ Loop back to        │
                                   │ Create message      │
                                   └─────────────────────┘
```

## API Contract (from Anthropic docs, Feb 2026)

### Request

```typescript
interface CreateMessageRequest {
  model: string;                    // "claude-opus-4-6"
  max_tokens: number;               // Hard limit, not soft
  messages: MessageParam[];         // Conversation history
  system?: string | SystemBlock[];  // System prompt
  tools?: Tool[];                   // Tool definitions
  tool_choice?: ToolChoice;         // "auto" | "any" | "tool" | "none"
  temperature?: number;             // 0.0-1.0, default 1.0
  stream?: boolean;                 // SSE streaming
  thinking?: ThinkingConfig;        // Extended thinking
  stop_sequences?: string[];        // Custom stop triggers
  metadata?: { user_id?: string };  // For abuse detection
}
```

### Response

```typescript
interface Message {
  id: string;                       // "msg_..."
  type: "message";
  role: "assistant";
  model: string;
  content: ContentBlock[];          // text, tool_use, thinking blocks
  stop_reason: StopReason;
  stop_sequence: string | null;
  usage: Usage;
}

type StopReason = "end_turn" | "max_tokens" | "stop_sequence" | "tool_use" | "pause_turn" | "refusal";

interface Usage {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens: number;
  cache_read_input_tokens: number;
}
```

### Content Blocks

```typescript
// In responses
type ContentBlock = TextBlock | ToolUseBlock | ThinkingBlock;

interface TextBlock {
  type: "text";
  text: string;
}

interface ToolUseBlock {
  type: "tool_use";
  id: string;                       // "toolu_..." — needed for result pairing
  name: string;
  input: Record<string, unknown>;
}

interface ThinkingBlock {
  type: "thinking";
  thinking: string;                 // Summarized for Opus 4.6
  signature: string;                // Must pass back unmodified
}

// In requests (tool results)
interface ToolResultBlock {
  type: "tool_result";
  tool_use_id: string;              // Must match tool_use block id
  content: string | ContentBlock[];
  is_error?: boolean;
}
```

## Implementation

### Minimal Loop (~40 lines)

```typescript
async function conversation(
  system: string,
  prompt: string,
  tools: Tool[],
  executor: ToolExecutor,
  options?: { maxTurns?: number; model?: string }
): Promise<ConversationResult> {
  const messages: MessageParam[] = [{ role: "user", content: prompt }];
  const model = options?.model ?? "claude-opus-4-6";
  const maxTurns = options?.maxTurns ?? 20;
  let totalUsage = { input: 0, output: 0 };
  let turns = 0;

  while (turns < maxTurns) {
    turns++;

    const response = await client.messages.create({
      model,
      max_tokens: 8192,
      system,
      tools,
      messages,
    });

    totalUsage.input += response.usage.input_tokens;
    totalUsage.output += response.usage.output_tokens;

    // Append assistant response
    messages.push({ role: "assistant", content: response.content });

    // Check stop condition
    if (response.stop_reason !== "tool_use") {
      const text = response.content
        .filter((b): b is TextBlock => b.type === "text")
        .map(b => b.text)
        .join("");
      return { text, messages, usage: totalUsage, turns };
    }

    // Execute tools, collect results
    const toolResults: ToolResultBlock[] = [];
    for (const block of response.content) {
      if (block.type === "tool_use") {
        const result = await executor(block.name, block.input);
        toolResults.push({
          type: "tool_result",
          tool_use_id: block.id,
          content: typeof result === "string" ? result : JSON.stringify(result),
        });
      }
    }

    // Append tool results as user message
    messages.push({ role: "user", content: toolResults });
  }

  throw new Error(`Max turns (${maxTurns}) exceeded`);
}
```

### Key Design Decisions

**1. Messages array is the conversation state.**
No separate state object. The messages array IS the conversation. This is the simplest possible model and matches the API contract directly.

**2. Tool results go in a user message.**
This is the API contract — tool results are `tool_result` blocks inside a `role: "user"` message. Not intuitive, but that's how it works.

**3. Parallel tool execution.**
Claude can return multiple `tool_use` blocks in one response. All corresponding `tool_result` blocks must be in the same user message. Our loop handles this naturally by iterating all blocks and collecting results.

**4. max_tokens is a hard limit.**
Unlike older models, Opus 4.6 enforces max_tokens strictly. If prompt_tokens + max_tokens > context_window, it errors. We need to track this.

**5. thinking blocks must be preserved in tool loops.**
When extended thinking is on and Claude makes a tool call, the thinking block from that response must be passed back in the assistant message. The loop handles this by appending `response.content` as-is (which includes thinking blocks).

## Extended Thinking

For Opus 4.6, use adaptive thinking (not manual budget):

```typescript
thinking: { type: "adaptive" }
```

With adaptive thinking + interleaved thinking (automatic on Opus 4.6):
- Claude can think between tool calls
- Thinking blocks appear between tool_use blocks
- Must preserve all thinking blocks when sending tool results
- No beta header needed for Opus 4.6

**Cost note**: You're billed for full thinking tokens, not the summary you see in the response. The `output_tokens` in usage reflects the real cost.

## Streaming

For long responses, use streaming to avoid timeouts:

```typescript
const stream = client.messages.stream({
  model, max_tokens, system, tools, messages,
  thinking: { type: "adaptive" }
});

for await (const event of stream) {
  if (event.type === "content_block_delta") {
    if (event.delta.type === "text_delta") {
      process.stdout.write(event.delta.text);
    } else if (event.delta.type === "thinking_delta") {
      // Can display or suppress thinking
    }
  }
}

const finalMessage = await stream.finalMessage();
```

The SDK requires streaming when max_tokens > 21,333.

## Error Handling

| Error | Response |
|-------|----------|
| `stop_reason: "max_tokens"` | Response truncated. Decide: continue or accept partial |
| `stop_reason: "refusal"` | Safety classifier intervened. Log and surface to user |
| `stop_reason: "pause_turn"` | Long-running turn paused. Can continue in next request |
| Rate limit (429) | Exponential backoff. Bun has no built-in retry |
| Context overflow | Need compaction strategy (see design 04) |

## What This Doesn't Handle

- **Agent spawning**: Design 03
- **Context compaction**: Design 04
- **System prompt construction**: Design 05
- **Cost tracking**: Design 06
- **Session persistence**: Future (save/load messages array to disk)
- **User interaction**: Future (the frontend conversation pane)

## Validation Questions (for spike)

1. Does Opus 4.6 reliably call tools when given file tools? (vs trying to reason without them)
2. What's the baseline token cost of our minimal system prompt vs Claude Code's?
3. Does parallel tool calling work as expected? (multiple reads in one response)
4. What's the latency profile? (first token, tool call roundtrip, total)
5. Does `thinking: { type: "adaptive" }` work correctly with tool loops?
