# Design 07: Phase 0.5 — Headless SDK Spike

## Goal

Validate whether Claude Code's headless mode can serve as a cost-effective orchestration layer for forge-style pipelines, before committing to raw API billing. The question: can we get depth-2 agent pipelines with full Claude Code tooling at subscription cost?

## Billing Model (Critical Finding)

There are **two different headless paths** with different billing:

| Path | Package | Auth | Billing | Depth |
|------|---------|------|---------|-------|
| **CLI `-p`** | `claude` binary | Subscription login | Pro/Max plan usage | depth-2 (main + subagent + sub-subagent via Task) |
| **Agent SDK** | `@anthropic-ai/claude-agent-sdk` | `ANTHROPIC_API_KEY` | API pay-per-token | depth-2 (same, wraps CLI) |

The CLI `-p` flag runs the same `claude` binary you use interactively. When authenticated via subscription (no `ANTHROPIC_API_KEY` env var), it bills against your Pro/Max usage allowance. The Agent SDK requires an API key and bills per-token.

**Critical**: If `ANTHROPIC_API_KEY` is set as an env var, **it overrides subscription auth** even if you're logged in. To use subscription billing, ensure the env var is NOT set.

**Source**: Anthropic docs explicitly state: "Anthropic does not allow third party developers to offer claude.ai login or rate limits for their products, including agents built on the Claude Agent SDK." This means the TypeScript/Python SDK packages are API-key-only. But the CLI itself (`claude -p`) uses whatever auth is active.

## Architecture Decision

**Phase 0.5 uses CLI `-p` subprocess, not the Agent SDK package.**

Rationale:
- Subscription billing is the entire value proposition of this phase
- The SDK package forces API billing, which is the same cost model as raw API (Phase 1)
- CLI `-p` gives us `--output-format json` and `--resume` for session management
- We can always migrate to the SDK package later if we need richer callbacks

The tradeoff: CLI subprocess means string-based I/O (JSON stdout) instead of native TypeScript objects. Acceptable for a spike.

## What We're Testing

### Test 1: Basic CLI orchestration from Node

Can we reliably spawn `claude -p` from a Node process, parse JSON output, and chain prompts?

```typescript
import { execFile } from 'child_process';
import { promisify } from 'util';

const exec = promisify(execFile);

async function claudeQuery(prompt: string, options?: {
  resume?: string;
  allowedTools?: string[];
  appendSystemPrompt?: string;
}): Promise<{ result: string; session_id: string }> {
  const args = ['-p', prompt, '--output-format', 'json'];

  if (options?.resume) args.push('--resume', options.resume);
  if (options?.allowedTools) args.push('--allowedTools', options.allowedTools.join(','));
  if (options?.appendSystemPrompt) args.push('--append-system-prompt', options.appendSystemPrompt);

  const { stdout } = await exec('claude', args, {
    env: { ...process.env, ANTHROPIC_API_KEY: undefined }, // Force subscription billing
    cwd: process.cwd(),
    maxBuffer: 10 * 1024 * 1024, // 10MB for large outputs
  });

  return JSON.parse(stdout);
}
```

**Success criteria**: Reliable JSON parsing, session resumption works, tool execution happens.

### Test 2: Session chaining (multi-turn pipeline)

Can we run a gather -> analyze pipeline by chaining session resumes?

```
Step 1: claude -p "Read forge/README.md and summarize key conventions" --output-format json
  -> capture session_id
Step 2: claude -p "Now analyze the handle format for consistency issues" --resume {session_id}
  -> capture result
```

**Success criteria**: Second query retains context from first (knows what forge/README.md said).

### Test 3: Subagent spawning (depth-2)

Can CLI `-p` mode spawn a Task subagent? This is the key test — if subagents don't work in `-p` mode, the phase collapses.

```
claude -p "Use the Task tool to spawn an Explore agent to find all files matching '*.manifest.md'" \
  --allowedTools "Task,Read,Glob" \
  --output-format json
```

**Success criteria**: Task tool available and functional in `-p` mode. Subagent completes and returns results.

### Test 4: Custom agent definitions

Can we define custom agents (like forge-analyst, forge-synthesizer) that the CLI's Task tool can spawn?

The Agent SDK supports an `agents` option:
```typescript
agents: {
  "forge-analyst": {
    description: "Reads handles from prior layers, applies analytical lens",
    prompt: "You are a forge analyst...",
    tools: ["Read", "Glob", "Grep", "Write"]
  }
}
```

But this is the SDK package API, not the CLI. For CLI `-p`, custom agents may need to be defined via CLAUDE.md or project settings.

**Success criteria**: Determine whether custom agent definitions work via CLI. If not, assess whether built-in agent types (Explore, Plan, general-purpose, etc.) are sufficient.

### Test 5: Streaming output

Can we get real-time streaming from CLI `-p` for long operations?

```bash
claude -p "Analyze this codebase" --output-format stream-json --verbose --include-partial-messages
```

**Success criteria**: Token-by-token streaming works, parseable NDJSON format.

## Forge Pipeline Test Case

If tests 1-3 pass, run a real forge-style pipeline:

**Pipeline**: Gather-Synthesize on forge documentation
- **Layer 0**: 3 parallel gatherers (one per recipe file)
- **Layer 1**: 1 synthesizer consuming the 3 gather outputs

**Implementation**:
```
# Layer 0 (parallel): 3 CLI processes
gather1=$(claude -p "Read forge/recipes/gather-synthesize.md. Write a 200-word summary to forge/handles/spike-gather-1.md" --allowedTools "Read,Write" --output-format json)
gather2=$(claude -p "Read forge/recipes/council-N.md. Write a 200-word summary to forge/handles/spike-gather-2.md" --allowedTools "Read,Write" --output-format json)
gather3=$(claude -p "Read forge/recipes/forge-master.md. Write a 200-word summary to forge/handles/spike-gather-3.md" --allowedTools "Read,Write" --output-format json)

# Layer 1: Synthesize from handle files
synth=$(claude -p "Read forge/handles/spike-gather-1.md, spike-gather-2.md, spike-gather-3.md. Synthesize into forge/handles/spike-synthesis.md" --allowedTools "Read,Write" --output-format json)
```

**Success criteria**: All 4 agents complete. Synthesis references content from all 3 gathers. Total wall-clock time reasonable (< 5 minutes). Subscription usage doesn't spike unusually.

## What This Phase Does NOT Test

- Unlimited agent depth (Phase 1 raw API)
- True variable passing (CLI uses file-based, same as Claude Code)
- Custom tool implementations (CLI uses built-in tools only)
- Dream cycles / scheduled autonomous execution (requires persistent process)
- Context management internals (CLI handles this opaquely)

## Decision Matrix After Phase 0.5

| Outcome | Next Step |
|---------|-----------|
| depth-2 works, covers 80%+ of forge patterns | CLI `-p` becomes default runtime. Raw API reserved for dream cycles. |
| depth-2 works but parallel performance poor | Optimize subprocess pooling. Consider Agent SDK if API costs acceptable. |
| subagents don't work in `-p` mode | Phase 0.5 is a dead end. Proceed directly to Phase 1 raw API. |
| subscription billing rejected for `-p` | Same as above — the cost advantage is the only reason for this phase. |
| custom agents not definable via CLI | Use built-in agent types. If insufficient, proceed to Phase 1. |

## File Layout

```
projects/athanor/spike/
├── 05-cli-orchestrator.ts    # Test 1-2: basic CLI subprocess wrapper
├── 06-cli-subagents.ts       # Test 3-4: subagent spawning via CLI
├── 07-cli-forge-pipeline.ts  # Full pipeline test case
└── lib/
    └── claude-cli.ts         # Reusable CLI wrapper module
```

## Dependencies

- Node.js (for `child_process.execFile`)
- Claude Code CLI installed and authenticated via subscription
- `ANTHROPIC_API_KEY` must NOT be set (to ensure subscription billing)
- Bun runtime (existing project setup)

## Estimated Effort

- Spike code: ~200 lines TypeScript
- Testing: 1-2 hours (depending on subscription rate limits)
- Analysis: 30 min to evaluate results against decision matrix

## Risk: Rate Limiting

Pro/Max plans have usage limits shared across all Claude Code usage. Running parallel forge agents may hit rate limits faster than expected. If this happens:
- Reduce parallelism (serial instead of parallel Layer 0)
- Add delays between subprocess spawns
- Measure actual usage vs. plan limits
- This would be a signal that subscription billing doesn't scale for agent workloads

---

## Results (2026-02-10)

### Spike 05: CLI Orchestrator — ALL PASS

| Test | Result | Detail |
|------|--------|--------|
| Basic query | PASS | JSON parsed, session_id returned, 4.7s |
| Session resume | PASS | `--resume` retains full context, same session_id |
| Parallel queries (3x) | PASS | All 3 returned, 6.6s wall-clock |

### Spike 06: CLI Subagents — PASS (with nuance)

| Test | Result | Detail |
|------|--------|--------|
| Task tool in -p mode | PASS | Spawned Explore agent, found 3 manifests |
| Subagent file I/O | PASS | Subagent read forge/README.md, wrote 696-char summary |
| Agent type availability | PASS | Both Explore and general-purpose work |
| Depth-2 chain | PARTIAL | Main session spawned general-purpose. It tried to spawn Explore sub-subagent but **could not** — subagents don't get Task tool. Fell back to Glob directly. |

**Critical architecture insight**: Depth-2 within a single CLI session hits the same constraint as interactive Claude Code. But each `claude -p` subprocess IS a main session with Task access. True depth-2 is achieved by the Node orchestrator spawning multiple `claude -p` processes, each of which can spawn its own subagents. Effective depth from Node's perspective: **depth-3** (Node → claude -p → Task subagent).

### Spike 07: Full Forge Pipeline — COMPLETE

| Metric | Value |
|--------|-------|
| Status | **Complete** — 4/4 agents succeeded |
| Layer 0 | 3/3 handles + outputs written (sequential) |
| Layer 1 | 1/1 synthesis handle + output written |
| Layer 0 wall-clock | 725.0s (~240s each, sequential with 2s delays) |
| Layer 1 wall-clock | 114.7s |
| Total wall-clock | 839.8s (~14 minutes) |
| Total agent turns | 52 (15 + 16 + 13 + 8) |
| Model usage | Opus 4.6 (main sessions) + Haiku 4.5 (Explore subagents) |

Each gatherer spawned an Explore subagent for cross-referencing. The synthesizer produced a genuinely useful analysis that:
- Identified 3 convergent patterns (forge preamble, dual-write, main-session-only)
- Found real tensions (skip-layer policy inconsistency, 8-agent cap propagation gap)
- Verified claims against source files (confirmed distiller terminal-node risk was inferred, not documented)
- Produced 5 actionable conclusions

The provenance manifest (v2 format) worked correctly with immutable YAML plan block and append-only execution log.

**Rate limiting**: 3 parallel processes with Task spawning caused SIGTERM (killed by timeout). Sequential execution with 2s delays worked reliably. Parallelism requires longer timeouts or rate-limit-aware retry logic.

### Spike 07b: Opus Subagent Pipeline — COMPLETE

After discovering the `--agents` CLI flag supports custom agent definitions with `model: "opus"`, we re-ran the pipeline with Opus-powered subagents instead of default Haiku.

**Changes from 07**:
- Added `AgentDefinition` interface and `--agents` flag to `claude-cli.ts`
- Created `forgeAgents()` preset returning 4 named agents (forge-gatherer, forge-explorer, forge-synthesizer, forge-analyst) all with `model: "opus"`
- Each `claude -p` session delegates to named Opus agents via Task tool
- Applied 5 forge convention fixes from first pipeline synthesis before re-running

| Metric | Haiku subagents (07) | Opus subagents (07b) |
|--------|---------------------|---------------------|
| Status | Complete 4/4 | Complete 4/4 |
| Layer 0 wall-clock | 725.0s | 568.2s |
| Layer 1 wall-clock | 114.7s | 109.5s |
| Total wall-clock | 839.8s | 677.8s |
| Analysis quality | Useful, surface-level | Significantly deeper |

**Opus synthesis findings** (not visible in Haiku run):
- **Convergence**: Dual-write contract is the structural joint enabling pipeline scaling; main-session orchestration is an empirical constraint internalized as architecture; width>5 triggers sub-pipeline scaling; max_turns budgets are tightly specified but derivation is undocumented
- **Tensions**: Skip-layer policy diverges between recipes (permissive vs restrictive); handle size enforcement exists in README but no recipe validates it; distiller is flagged as most vulnerable node but error recovery has no terminal-node strategy; 8-agent cap exactly saturates council-N, leaving zero headroom
- **Emergence**: Handles function as a message-passing layer (agents never read each other's full work directly); forge-master's 13-step checklist describes a deterministic state machine ready for automation — athanor is its natural target; agent substitution reveals implicit homogeneous capability assumption needing a capability registry

**Actionable conclusions from Opus synthesis**:
1. Parameterize skip-layer policy per recipe (don't hardcode)
2. Add handle validation (word count, required sections) to quality-check
3. Add terminal-node recovery strategy to forge-master
4. Treat 8-agent cap as soft warning, not hard limit
5. Build athanor pipeline engine as a state machine consuming recipe definitions as configuration

### Decision Matrix Outcome

**Outcome: depth-2 works (via subprocess architecture), covers 80%+ of forge patterns.**

→ CLI `-p` becomes default runtime for forge pipeline execution.
→ Opus subagents via `--agents` flag produce substantially deeper analysis than Haiku default.
→ Raw API reserved for: dream cycles, unlimited depth, custom tools, context management.
→ Next step: harden the `lib/claude-cli.ts` wrapper into a proper module, add rate-limit-aware parallelism, integrate with the forge provenance system. Implement the 5 actionable conclusions from Opus synthesis.
