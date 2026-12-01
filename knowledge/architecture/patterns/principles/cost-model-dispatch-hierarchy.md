---
type: knowledge
created: '2026-04-20'
updated: '2026-04-20'
tags:
  - architecture
  - pattern
  - dispatch
  - cost-model
  - athanor
  - mercury
  - eshkol
title: Cost-Model Dispatch Hierarchy
---

# Cost-Model Dispatch Hierarchy

## The Pattern

When a system has multiple candidate execution paths for the same logical operation — each with different cost, capability, and latency profiles — a **cost-model dispatcher** picks the cheapest viable option at call time instead of hardcoding a single path or asking the caller to choose.

The dispatcher holds a ranked list of backends. Each backend declares its preconditions (size/shape/type/availability) and its cost. Dispatch walks the list in cost order, picks the first backend whose preconditions are met, executes there. Fall-through to more expensive, more general backends is automatic when a cheap specialized one declines.

Three properties distinguish this from naive routing:

1. **Cost is explicit, not implicit.** Each backend declares a cost estimate — tokens, wall-clock, budget, risk — in a comparable unit. The dispatcher makes the tradeoff visible.
2. **Capability is gated by preconditions, not by try-catch.** A backend declines (returns "not applicable") rather than failing mid-execution. This keeps the tree shallow and the failure mode legible.
3. **Fall-through is intentional.** The most expensive backend is the universal fallback. Every request eventually resolves; none fail for lack of a handler.

## The Canonical Example (Eshkol)

Eshkol's numeric kernel dispatches matrix operations across four backends, in this order:

| Backend | Cost | Precondition |
|---------|------|--------------|
| XLA | cheapest on GPU | tensor shapes match XLA's constraints; GPU available |
| cBLAS | cheap on CPU | matrix dimensions ≥ threshold; BLAS linked |
| SIMD | moderate on CPU | dimensions ≥ vector-width; SIMD ISA present |
| Scalar | universal | always applicable |

A `matmul(A, B)` call does not specify the backend. The dispatcher measures A/B, checks hardware, picks the cheapest backend that will accept the call. Callers never write `if gpu_available then xla_matmul else cblas_matmul else ...` by hand.

This is the pattern the 2026-04-10 eshkol assay identified as **the most transferable lesson from eshkol** — independent of whether opus ever uses eshkol as a compiled dependency.

## Where It Applies in Opus

The pattern generalizes to any system that has *already* accreted multiple execution paths through organic growth:

### Athanor recipe routing

When Mercury or the operator wants to run a pipeline, Athanor has multiple recipes that could satisfy the request. `dream-digest`, `knowledge-consolidation`, and `gather-synthesize` all overlap in capability but differ in cost and output shape. Today the choice is made by the caller (Mercury's dream-planner picks the key; operator picks via `athanor_run`). A cost-model dispatcher would let the caller describe the *goal* (sources, depth, expected output shape) and let Athanor pick the recipe — cheapest-viable first.

### Mercury action selection

`actions.ts` has ~25 concrete actions. The dream-planner today picks an action set via Claude-in-the-loop subprocess. A cost-model dispatcher could handle the cheap-and-mechanical portion: given a trigger, rank candidate actions by cost (zero-cost log-only actions first, then light maintenance, then recipe invocations, then operator-attention-requesting actions). The Claude call reserves its budget for the cases where mechanical ranking doesn't converge.

### Interpreter tier (local vs Claude)

Mercury already implements a two-tier dispatcher: `local-interpreter.ts` (Gemma, zero-cost) attempts first; on decline or low-confidence, escalates to Claude. This is cost-model dispatch in production. The pattern article generalizes the insight so future tiers fit in cleanly.

## Anti-Patterns

- **Try-catch cascades.** Each backend raising an exception on ineligibility makes dispatch slow (exception overhead), obscures failure mode (a real bug looks identical to "not applicable"), and couples backends to each other through shared exception vocabulary. Prefer explicit `can_handle(args) -> bool` preconditions.
- **Caller-picks-backend APIs.** Forces the caller to know which backend is cheapest *for their arguments*. That coupling re-emerges every time the cost structure changes.
- **Single universal fallback as first attempt.** Cheap backends unused; every call pays universal-backend cost. The dispatcher must walk cheap-first.
- **Dispatching based on request shape alone, ignoring runtime state.** Hardware availability, remaining budget, queue depth — these change per-call. A purely static routing table misses them.

## Implementation Sketch (TypeScript-flavored)

```ts
interface Backend<Args, Result> {
  name: string;
  estimateCost(args: Args): number;  // lower is better
  canHandle(args: Args, env: Env): boolean;
  execute(args: Args, env: Env): Promise<Result>;
}

async function dispatch<A, R>(
  backends: Backend<A, R>[],
  args: A,
  env: Env
): Promise<R> {
  const ranked = [...backends].sort((a, b) => a.estimateCost(args) - b.estimateCost(args));
  for (const backend of ranked) {
    if (backend.canHandle(args, env)) {
      return backend.execute(args, env);
    }
  }
  throw new DispatchError(`No backend accepted args; add a universal fallback`);
}
```

The trailing throw is a loud failure when the dispatcher is misconfigured — absence of a universal fallback is a bug, not a runtime condition to handle gracefully.

## The Inverse Novelty-Utility Insight (corollary)

The 04-10 eshkol assay surfaced a secondary pattern worth naming alongside the primary: **eshkol's most novel features (programs-as-weights, compiler AD, factor graphs) required compiler-level affordances that a runtime system could not cleanly replicate. The transferable patterns were the mundane ones (dispatch thresholds, dual numbers).**

Generalized: when evaluating whether to adopt ideas from a foreign system, the transferable yield is usually inversely correlated with the novelty of the idea. Cutting-edge features are cutting-edge precisely because their implementation is deeply entangled with the host system's architecture; that entanglement doesn't port. The "boring" patterns that look like engineering hygiene — cost-model dispatch, structured error shapes, explicit preconditions — travel without loss because their value lives in the interface, not the implementation.

Practical corollary: when reading a new system, spend the assay budget on its infrastructure, not its highlights.

## Related

- [[container-before-corpus]] — dispatcher is a container; each backend is corpus. If backends aren't maintained/extended, the dispatcher renders whatever stale set exists.
- — local-interpreter → Claude escalation is a cost-model dispatcher realized as a model-tier dispatcher
- [[design-primitives-over-opinions]] — cost-model dispatch is a primitive; the opinion (which backend is cheapest) lives in the backend's own declaration, not in the dispatcher
- `archive/research/2026-04-20-eshkol-assay-results-consolidated.md` — source: Athanor assay pipeline `eshkol-value-assay` (2026-04-11), three analysts converged

## Instances observed

- Mercury `local-interpreter.ts` → Claude subprocess escalation (in production)
- Eshkol numeric kernel XLA/cBLAS/SIMD/scalar (the canonical source)
- *Not yet*: Athanor recipe routing (recipes still caller-selected); Mercury action selection (planner still picks directly)
