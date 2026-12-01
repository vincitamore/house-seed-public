# Design 06: Cost Model

What it costs to run Athanor pipelines, how it compares to Claude Code, and how to budget.

## Opus 4.6 Pricing (Feb 2026)

| Category | Price per MTok |
|----------|---------------|
| Base input tokens | $5.00 |
| Cache write (5min TTL) | $6.25 |
| Cache write (1hr TTL) | $10.00 |
| Cache read | $0.50 |
| Output tokens | $25.00 |

Extended thinking output tokens are billed at the same output rate ($25/MTok). Thinking tokens from previous turns are stripped from context (don't accumulate as input), but you're billed for the thinking output when generated.

### Other Model Pricing (for comparison)

| Model | Input | Output | Cache Read |
|-------|-------|--------|------------|
| Opus 4.6 | $5.00 | $25.00 | $0.50 |
| Sonnet 4.5 | $3.00 | $15.00 | $0.30 |
| Haiku 4.5 | $1.00 | $5.00 | $0.10 |

## Unit Cost Estimates

### Single API Turn

A "turn" = one request-response pair.

```
Cost per turn = (input_tokens × input_price) + (output_tokens × output_price)
```

With caching:
```
Cost per turn = (cache_read_tokens × $0.50/MTok)
              + (cache_write_tokens × $6.25/MTok)
              + (uncached_input_tokens × $5.00/MTok)
              + (output_tokens × $25.00/MTok)
```

### Estimated Token Counts by Operation

| Operation | Input Tokens | Output Tokens | Est. Cost |
|-----------|-------------|---------------|-----------|
| System prompt (Athanor) | ~100 | 0 | $0.0005 |
| System prompt (Claude Code) | ~20,000 | 0 | $0.10 |
| Tool definitions (6 tools) | ~800 | 0 | $0.004 |
| Tool definitions (15 tools, CC) | ~3,000 | 0 | $0.015 |
| Read file (4K chars) | ~1,200 | 0 | $0.006 |
| Tool call response | 0 | ~200-500 | $0.005-0.0125 |
| Text response (short) | 0 | ~200 | $0.005 |
| Text response (medium) | 0 | ~1,000 | $0.025 |
| Text response (long) | 0 | ~4,000 | $0.10 |
| Extended thinking (typical) | 0 | ~2,000-8,000 | $0.05-0.20 |

### Athanor Agent Conversation Cost

A typical agent conversation (e.g., a gatherer reading 3 files and writing 2 handles):

```
Turn 1: Receive task, plan approach
  Input:  system(100) + tools(800) + task(300) = 1,200 tokens
  Output: thinking(2000) + tool_calls(200) = 2,200 tokens

Turn 2: Read file 1
  Input:  previous(1,200 + 2,200) + tool_result(1,200) = 4,600 tokens
  Output: thinking(1000) + tool_call(100) = 1,100 tokens

Turn 3: Read file 2
  Input:  previous(4,600 + 1,100) + tool_result(1,200) = 6,900 tokens
  Output: thinking(1000) + tool_call(100) = 1,100 tokens

Turn 4: Read file 3
  Input:  previous(6,900 + 1,100) + tool_result(1,200) = 9,200 tokens
  Output: thinking(1000) + tool_call(100) = 1,100 tokens

Turn 5: Write handle 1
  Input:  previous(9,200 + 1,100) + tool_result(50) = 10,350 tokens
  Output: thinking(1500) + tool_call(800) = 2,300 tokens

Turn 6: Write handle 2, final summary
  Input:  previous(10,350 + 2,300) + tool_result(50) = 12,700 tokens
  Output: thinking(1000) + text(300) + tool_call(800) = 2,100 tokens

Totals:
  Input:  1,200 + 4,600 + 6,900 + 9,200 + 10,350 + 12,700 = 44,950 tokens
  Output: 2,200 + 1,100 + 1,100 + 1,100 + 2,300 + 2,100 = 9,900 tokens
```

With prompt caching (turns 2-6 cache system+tools from turn 1):
```
  Cache writes:  1,200 tokens (turn 1 system+tools) = $0.0075
  Cache reads:   1,200 × 5 = 6,000 tokens = $0.003
  Uncached input: 44,950 - 1,200 - 6,000 = 37,750 tokens = $0.189
  Output:        9,900 tokens = $0.248

  Total: ~$0.45 per gatherer agent
```

Without caching (system+tools below 4096 minimum):
```
  Input:  44,950 × $5/MTok = $0.225
  Output: 9,900 × $25/MTok = $0.248

  Total: ~$0.47 per gatherer agent
```

**Note**: Caching saves only ~$0.02 per agent when system+tools is 1,200 tokens. The savings come from the accumulating messages, not the system prompt. For agents with few turns, caching benefit is marginal.

## Pipeline Cost Estimates

### Simple Gather-Synthesize (3 agents)

```
Gatherer A:  ~$0.45  (6 turns, reads 3 files)
Gatherer B:  ~$0.45  (6 turns, reads 3 files)
Synthesizer: ~$0.35  (4 turns, reads 2 handles, writes 1)

Pipeline total: ~$1.25
```

### Council-3 + Synthesis (4 agents)

```
Analyst A:   ~$0.30  (4 turns, reads handles, writes analysis)
Analyst B:   ~$0.30
Analyst C:   ~$0.30
Synthesizer: ~$0.40  (5 turns, reads 3 handles, reconciles)

Pipeline total: ~$1.30
```

### Full Forge Pipeline (5 agents)

```
Gatherer A:    ~$0.45
Gatherer B:    ~$0.45
Analyst:       ~$0.35
Synthesizer:   ~$0.40
Distiller:     ~$0.20  (3 turns, reads synthesis, writes KB article)

Pipeline total: ~$1.85
```

### Deep Pipeline (7 agents, 3-level depth — NEW capability)

```
Orchestrator:    ~$0.50
Gatherer A:      ~$0.45
  Sub-gatherer:  ~$0.25  (reads specific files for gatherer A)
Gatherer B:      ~$0.45
Analyst:         ~$0.35
  Verifier:      ~$0.25  (checks analyst claims)
Synthesizer:     ~$0.40

Pipeline total: ~$2.65
```

## Extended Thinking Cost Impact

Extended thinking (adaptive mode) can significantly increase output costs. The thinking tokens are billed as output:

| Thinking Intensity | Est. Thinking Tokens/Turn | Added Cost/Turn |
|-------------------|--------------------------|-----------------|
| Light (simple tool use) | ~500-1,000 | $0.0125-0.025 |
| Medium (analysis) | ~2,000-4,000 | $0.05-0.10 |
| Heavy (deep reasoning) | ~5,000-10,000 | $0.125-0.25 |

For a 6-turn agent with medium thinking: ~$0.30-0.60 in thinking costs alone.

**Mitigation**: Adaptive thinking (Opus 4.6) automatically scales thinking to task complexity. Simple tool calls get light thinking. Analysis gets medium. We don't control this directly — the model adapts.

**Key advantage**: Thinking tokens from previous turns are stripped from context. This means thinking doesn't contribute to context growth — only to output cost.

## Comparison with Claude Code

Claude Code uses the Max subscription ($200/month, 5x usage), which provides a token budget rather than per-token billing. Direct cost comparison isn't straightforward, but we can estimate effective costs:

### What Claude Code "costs" per operation

Claude Code usage is metered but not billed per-token (subscription model). However, the system prompt overhead means each turn consumes more of the monthly budget:

| Component | Claude Code | Athanor | Savings |
|-----------|------------|---------|---------|
| System prompt per turn | ~20K tokens input | ~100 tokens input | 200x |
| Tool definitions per turn | ~3K tokens input | ~800 tokens input | 3.75x |
| Effective overhead/turn | ~$0.12 input cost equivalent | ~$0.0045 | 26x |

### What we gain, what we pay

**Gains**:
- 15-37x less per-turn overhead
- Unlimited agent depth (impossible in Claude Code at any cost)
- Custom tool sets per agent role
- No subprocess overhead (direct API vs CLI spawning)
- Per-agent context isolation (5 agents × 200K vs 1 × 200K)

**Costs**:
- Per-token billing instead of subscription flat rate
- Need to manage API keys and billing
- No free tier for experimentation
- Extended thinking costs are visible (hidden in subscription)

### Break-even Analysis

A full forge pipeline (~$1.85) in Athanor would consume roughly:
- ~225K input tokens + ~50K output tokens
- At subscription rates, this is a small fraction of monthly budget

The question isn't whether Athanor is cheaper per-operation — it's whether the capabilities justify paying per-token instead of using the subscription's included budget.

**The answer**: For pipeline work that requires depth >1, Athanor is the only option. Claude Code can't do it at any price. For work Claude Code can do, the subscription is probably cheaper. The two systems complement rather than replace each other.

## Cost Control Mechanisms

### Token Budget Per Pipeline

```typescript
interface CostBudget {
  maxInputTokens: number;    // Total across all agents
  maxOutputTokens: number;   // Total across all agents
  maxTotalCost: number;      // Dollar ceiling
  warningThreshold: number;  // Warn at this percentage
}

const DEFAULT_BUDGET: CostBudget = {
  maxInputTokens: 500_000,   // 500K input tokens
  maxOutputTokens: 100_000,  // 100K output tokens
  maxTotalCost: 5.00,        // $5 per pipeline
  warningThreshold: 0.8,     // Warn at 80%
};
```

### Cost Tracking in Global State

```typescript
interface CostTracker {
  inputTokens: number;
  outputTokens: number;
  cacheWriteTokens: number;
  cacheReadTokens: number;
  thinkingTokens: number;  // Subset of output, tracked separately

  estimatedCost(): number;
  isOverBudget(budget: CostBudget): boolean;
  utilizationPct(budget: CostBudget): number;
  breakdown(): CostBreakdown;
}

interface CostBreakdown {
  inputCost: number;
  outputCost: number;
  cacheWriteCost: number;
  cacheReadCost: number;
  totalCost: number;
  byAgent: Map<string, { input: number; output: number; cost: number }>;
}
```

### Per-Agent Cost Limits

Different agent roles have different expected costs:

```typescript
const AGENT_COST_LIMITS = {
  gatherer:    { maxTurns: 8,  maxOutputTokens: 15_000 },
  analyst:     { maxTurns: 10, maxOutputTokens: 20_000 },
  synthesizer: { maxTurns: 8,  maxOutputTokens: 15_000 },
  distiller:   { maxTurns: 4,  maxOutputTokens: 8_000 },
  verifier:    { maxTurns: 4,  maxOutputTokens: 5_000 },
  orchestrator:{ maxTurns: 15, maxOutputTokens: 30_000 },
};
```

### Real-Time Cost Display

The interactive session should show running cost:

```
Pipeline: gather-synthesize  |  Agents: 3/5  |  Cost: $1.12 / $5.00 budget
  gatherer-a: $0.45 (complete)
  gatherer-b: $0.42 (6 turns)
  synthesizer: $0.25 (3 turns, running)
```

## Budget Planning

### Monthly Estimates

Based on typical usage patterns:

| Usage Level | Pipelines/Day | Daily Cost | Monthly Cost |
|-------------|--------------|------------|-------------|
| Light (testing) | 2-3 | $3-6 | $90-180 |
| Moderate | 5-8 | $8-15 | $240-450 |
| Heavy | 10-15 | $15-28 | $450-840 |

### Initial Testing Budget

For Phase 0 spike validation:

```
Spike 01 (conversation):    ~$0.10 (2 turns)
Spike 02 (tool loop):       ~$0.50 (6 turns with files)
Spike 03 (multi-agent):     ~$2.00 (3 agents, 4 turns each)
Spike 04 (cost validation): ~$1.00 (measure actual costs)

Phase 0 budget: ~$5-10 for initial validation
```

For design validation with real Opus 4.6:
```
Run each spike 3x for consistency: ~$12-30
Test edge cases (large files, deep nesting): ~$10-20
Prompt tuning iterations: ~$15-30

Phase 0 total budget: $40-80
```

## Cost Optimization Levers

### Model Selection per Role

Not all agents need Opus. Phase 2 optimization:

| Agent Role | Model | Cost Multiplier |
|-----------|-------|-----------------|
| Orchestrator | Opus 4.6 | 1.0x (needs full reasoning) |
| Gatherer | Sonnet 4.5 | 0.6x (file reading is mechanical) |
| Analyst | Opus 4.6 | 1.0x (needs deep analysis) |
| Synthesizer | Opus 4.6 | 1.0x (needs reconciliation) |
| Distiller | Sonnet 4.5 | 0.6x (structured output from handle) |
| Verifier | Haiku 4.5 | 0.2x (simple checking) |

**Phase 1 decision**: All Opus. Trust over savings. Optimize once we have empirical data on quality differences.

### Prompt Caching Optimization

For the interactive session (many turns, same system prompt):
- System + tools cached after turn 1
- Each subsequent turn: ~90% cheaper on system overhead
- Long conversations (20+ turns) save significantly

For pipeline agents (few turns, small system prompt):
- Caching benefit minimal per-agent
- But if multiple agents of same role run sequentially, cache persists (5min TTL)
- Batch pipeline execution benefits from cache reuse

### Output Token Reduction

Output tokens ($25/MTok) cost 5x input tokens ($5/MTok). Reducing output is the highest-leverage optimization:

1. **Concise system prompts** → less verbose responses
2. **Structured output instructions** → less prose, more data
3. **max_tokens limits** per agent role → hard caps
4. **Adaptive thinking** → model auto-scales (we can't directly control, but concise prompts help)

### Handle Compression

The forge handle pattern is itself a cost optimization:
- Full document: ~5,000 tokens
- Handle (5:1 compression): ~1,000 tokens
- Each agent that reads the handle instead of the full doc saves ~$0.02 input

For a pipeline with 3 downstream agents reading the same handle:
- Without handles: 3 × 5,000 = 15,000 tokens input ($0.075)
- With handles: 3 × 1,000 = 3,000 tokens input ($0.015)
- Savings: $0.06 per source per pipeline

Small per-instance, but compounds across complex pipelines.

## Open Questions

1. **What's the actual thinking token cost for Opus 4.6 on our workloads?**
   - Adaptive thinking is opaque — we can't predict or control it
   - Need empirical measurement from spike runs
   - This is likely the largest variable in our cost model

2. **Does the 4096-token minimum cacheable length matter for us?**
   - Our system+tools is ~900 tokens (below minimum)
   - Messages accumulate past 4096 after ~3 turns
   - For short agents (3 turns), we may never benefit from caching
   - Empirical: check `cache_creation_input_tokens` in spike responses

3. **How does 1M token context (beta) change the cost model?**
   - Opus 4.6 supports 1M context with beta header
   - Long context pricing applies beyond 200K tokens
   - Likely irrelevant for Phase 1 (our agents use <50K typically)
   - Future: could enable reading entire codebases in single agent

4. **Should we use Batch API for non-interactive pipelines?**
   - Batch API offers 50% discount on all token types
   - But results are asynchronous (up to 24 hours)
   - Good for overnight analysis pipelines
   - Not suitable for interactive use
   - Phase 2 consideration

5. **What's the right default budget ceiling?**
   - $5/pipeline is conservative
   - Complex pipelines (7+ agents) might legitimately cost $3-5
   - Need user-configurable with sensible defaults
   - Consider tiered: light ($2), standard ($5), deep ($10), unlimited (explicit opt-in)
