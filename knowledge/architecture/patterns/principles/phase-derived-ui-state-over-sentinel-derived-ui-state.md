---
type: knowledge
created: '2026-02-14'
updated: '2026-02-14'
tags:
  - architecture
  - vitrum
  - mercury
  - daemon-patterns
  - visibility
  - health
  - pattern
title: Phase-derived UI state over sentinel-derived UI state
---
# Phase-derived UI state over sentinel-derived UI state

## Pattern

When a UI needs to display a daemon's state, derive it from the daemon's own health output (phase, metrics), not from the existence of control signal files (sentinels). The daemon is the authority on its own state; sentinels are transient commands.

## Problem

Vitrum needs to show whether Mercury is "sleeping" (to offer a wake button). Two approaches:

1. **Sentinel-derived**: Check if `mercury.sleep` file exists.
2. **Phase-derived**: Read `mercury.health.json` and check if `phase` is `"dreaming"` or `"drowsy"`.

The sentinel approach fails because `mercury.sleep` is a one-shot trigger consumed within one cycle (2-300 seconds). By the time Vitrum reads it, the file is already gone. Even if it were persistent, there is a TOCTOU race between Vitrum's check and Mercury's consumption.

## Solution

Vitrum's Rust backend reads `mercury.health.json` and derives `sleeping` from the phase:

```rust
// sleeping = phase is dreaming or drowsy (operator can wake from either)
let sleeping = health.phase.as_deref()
    .map(|p| p == "dreaming" || p == "drowsy")
    .unwrap_or(false);
```

This is always correct because:
- `mercury.health.json` is written every cycle by Mercury
- The `phase` field reflects the actual heartbeat state after all transitions (including forced ones)
- No race condition: the health file is the latest snapshot, and Vitrum reads atomically

## Corollary: Daemon Should Emit Computed Metrics

Mercury now writes `bpm` directly to the health probe instead of only writing `intervalMs` and expecting Vitrum to compute `bpm = 60000 / intervalMs`:

```typescript
const health = {
  timestamp: localTimestamp(),
  phase: this.heartbeat.current,
  intervalMs: this.heartbeat.intervalMs,
  bpm: this.heartbeat.bpm,          // computed at source
  dreaming: this.heartbeat.isDreaming,
  pipelineRunning: this.stateManager.isDreamRunning(),
  // ...
};
```

The producing process should emit derived/computed values, not just raw inputs. External observers should not need to re-derive state --- they may get it wrong, and the logic is duplicated across consumers.

## General Principle

| Source of truth | Good for | Bad for |
|-----------------|----------|---------|
| Control signals (sentinels) | Sending commands to the daemon | Observing daemon state |
| State files (state.json) | Daemon's internal persistence | External observation (may be stale between writes) |
| Health probe (health.json) | External observation of current state | Nothing --- this is the canonical observation surface |

The health probe is the daemon's **public API for state**. It is written every cycle, contains computed metrics, and is the single source of truth for all external observers.

## Related

- --- why sentinels are unreliable for observation
- [[instrument-observation-via-file-based-api-endpoints]] --- the broader pattern of file-based inter-instrument APIs
- --- making daemon state legible
