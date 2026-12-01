---
type: knowledge
created: '2026-05-05'
updated: '2026-05-05'
tags:
  - architecture
  - pattern
  - meta
  - substrate-flatten
  - augment-dont-replace
  - boundary-probe
  - diagnostic-triad
  - synthesis
  - forge
title: 'Substrate-Flatten / Augment-Don''t-Replace / Boundary-Probe: A Diagnostic Triad'
---
# Substrate-Flatten / Augment-Don't-Replace / Boundary-Probe: A Diagnostic Triad

Distilled from the knowledge-consolidation dream cycle, 2026-05-05. Extends the cross-domain taxonomy — `[[indirection-channel-bifurcation-and-atomicity-three-structural-patterns]]`, `[[knowledge/architecture/vision/five-isomorphisms-and-the-generative-inversion]]`, `[[dual-path-superstructure-and-structural-taxonomy]]` — with three patterns that emerged from consolidating eight recent technical-debugging articles. Where the 2026-02-26 sibling found patterns about resource-naming and structural composition, this cycle found patterns about **transport-layer flattening** and the operator's response to it.

The three patterns form a coherent triad: one names the failure shape, one names the fix shape, one names the diagnostic shape. They do not stand alone — each one expects the others.

---

## 1. Substrate-Flatten (the failure shape)

**Pattern:** A transport `T` carries a payload `P` to a consumer `C`, but a load-bearing dimension `D` of `P` is unrepresentable in `T`. `C` decides on `P\D` and quietly miscommits. The bug is not in `C`'s logic — `C`'s logic is correct given what it sees. The bug is that `T` flattened `D` before `C` got the payload.

| Domain | Transport `T` | Payload `P` | Flattened dimension `D` | Consumer's silent miscommit |
|--------|---------------|-------------|------------------------|----------------------------|
| conpty | byte channel | Ctrl-C | signal-ness (byte 0x03 vs SIGINT) | child treats input byte as data |
| xterm replay | byte stream | terminal grid | idempotence of grid-state | partial replay corrupts cursor |
| Tauri dragDropEnabled | OS-level host hook | DOM `dragover` | event reaches DOM at all | React handler never fires |
| GPU vendor handles | CPU%/GPU% headline metrics | system pressure | kernel handle-table cost | dashboards show "healthy" while UI stutters |
| useState ref-mirror | React async setState | "current value" | same-tick readability | sibling effects read stale value |
| Tokio signal ctrl-c | process-wide CTRL_C broadcast | signal | origin-identity (self vs external) | parent traps its own forwarded signal |
| forge/inbox scoping | Vitrum collection filter | artifact list | type-mismatch as visible state | review backlog appears empty |

Source articles: `[[conpty-passes-0x03-as-byte-not-signal-need-explicit-ctrl-c-event]]`, `[[xterm-replay-buffer-size-couples-to-quick-reconnect-reset-threshold]]`, `[[tauri-dragdrop-enabled-true-silently-breaks-html5-in-page-drag-and-drop]]`, `[[gpu-vendor-service-handle-leaks-cause-ui-stutter-with-nominal-headline-metrics]]`, `[[ref-mirror-of-usestate-must-be-updated-everywhere-state-is-or-it-drifts-stale]]`, `[[tokio-signal-ctrl-c-catches-self-generated-console-event-when-attached-to-target-console]]`, `[[forge-is-for-pipelines-inbox-captures-is-for-direct-work]]`.

**Operative test:** Removing this pattern means each domain's diagnostic flips from "instrument the visible layer" to "probe the substrate that flattened `D`." That flip is the operative fix in every case. If a flatten is not present, the within-layer instrumentation would have caught the bug.

**Tag:** `substrate-flatten`

---

## 2. Augment-Don't-Replace (the fix shape)

**Pattern:** The right fix grafts a spec-mandated obligation onto the substrate **unconditionally**, without making it dependent on async/heuristic/optional state. Refuse to substitute the spec-call with the new behavior; refuse to gate the spec-call on a precondition that the substrate cannot guarantee.

| Domain | The graft (added unconditionally) | What was tempting (and wrong) |
|--------|----------------------------------|------------------------------|
| conpty | Forward 0x03 byte AND inject `CTRL_C_EVENT` | Replace the byte forward with the event |
| dragover | Call `preventDefault()` BEFORE any state-gated bailout | Bail early when state says "not dropping" |
| xterm reconnect | `onConnected` always resets the buffer | Co-tune buffer size against reconnect threshold |
| Tokio ctrl-c | Set a self-generated-signal sentinel before forwarding | Filter on heuristic timing window |

The fix in each case is not a clever swap but a refusal to make a spec-floor obligation conditional. `preventDefault()` is the DOM's contract for "I might accept a drop"; conpty's byte stream is the OS's contract for keystroke transport. You add what the new layer needs without removing what the lower layer expects. Every "co-tune two things in lockstep" alternative degrades to an unenforced invariant — predicted to rot.

Source articles: `[[dragover-preventdefault-must-precede-state-gated-bailout-or-no-drop-cursor-shows]]` plus the same set as Pattern 1.

**Distinction from atomicity** (`[[indirection-channel-bifurcation-and-atomicity-three-structural-patterns]]`): atomicity says "do the whole thing or none of it." Augment-don't-replace says "do the new thing **in addition to** the old thing." Atomicity is about composition over time; augment-don't-replace is about composition over substrate layers.

**Tag:** `augment-dont-replace`

---

## 3. Boundary-Probe (the diagnostic shape)

**Pattern:** When the visible layer's instruments cannot discriminate failure modes, name a single tuple at the **boundary between layers** that uniquely identifies which side flattened the payload. The probe lives at the seam, not within either layer.

| Domain | Within-layer instrument (insufficient) | Boundary-probe tuple (discriminating) |
|--------|---------------------------------------|--------------------------------------|
| Tauri drag | React event listeners | Capture-phase document listener — splits browser-vs-React in one round |
| GPU stutter | CPU%, GPU%, service list | Kernel handle count per process |
| Forge review-state | "Does the file exist?" | (filename-prefix, `triggered-by`, `review-status`) tuple |

The probe earns its place by being the **smallest** signal that distinguishes failure modes the within-layer instruments confuse. A capture-phase listener at `document` — one DOM line — discriminates "Tauri ate it" from "React's handler is wrong." A handle-count graph distinguishes "GPU is busy" from "vendor service leaked handles into the kernel table." A three-field tuple in frontmatter distinguishes "dream pipeline awaiting review" from "forge-master pipeline awaiting review" from "stale artifact."

Source articles: same set; the discriminator tables in each carry the probe definition explicitly.

**Tag:** `boundary-probe`

---

## Why the triad is one stack

The three patterns are not parallel — they are **sequential responses to the same class of bug**. The substrate flattens a load-bearing dimension (1). The fix grafts the lost dimension back without removing what the substrate already carries (2). The diagnostic that surfaces the flatten lives at the layer boundary, not inside either layer (3).

Trying to fix without first locating the flatten yields co-tuned heuristics that rot. Trying to diagnose within the visible layer yields instruments that report "healthy" while users see breakage. Trying to add the missing dimension without preserving substrate contracts yields fixes that break adjacent consumers.

This is why the three appear together in the source corpus. They are not three patterns; they are one diagnostic posture decomposed into its operative phases.

---

## Provisional scope

Six of seven technical domains in this corpus are Vitrum-2026-05-04 debugging week. The triad therefore reflects one operator's diagnostic style as much as universal structure. The forge/inbox-scoping case is the only org-system domain — its fit to (1) is real but thinner than the technical cases. A future cycle that pulls from a non-Vitrum substrate (Mercury governance, scriptorium ingest, RouterOS) would test whether the triad survives outside this debugging context.

The 2026-02-26 dream cycle (resource-naming, channel bifurcation, atomicity) and this cycle (transport flattening) drew different triads from different samples. They are complementary chapters of the meta-taxonomy, not rivals.

---

## Transfer candidates

**Forge governance lint (highest-value transfer).** The forge org-system substrate has (1)'s flatten — convention violations are silent because the substrate has no boundary-probe at write-time. A lint that emits the `(filename-prefix, triggered-by, review-status)` tuple when a manifest is written would port (3) into the org system. It would also create the precondition for (2): the augment is "always emit the probe-tuple at write," not gated on whether the writer feels like checking.

**Mercury governance traces.** The four-tier ward system already has structural similarities — silent blocking is an explicit governance failure (the tiers must surface reason and tier). This is (3) already implemented. Mercury could be a confirming case rather than a transfer target. Worth checking in the next cycle.

**Scriptorium ingest pipeline.** Substrate-flattening is plausible at OCR→structure→canonical-text boundaries. Untested.

**RouterOS device management.** The within-device CLI vs. centralized-inventory split has the right shape for (3). Worth pulling in to test the triad's scope.

---

## Related

- [[indirection-channel-bifurcation-and-atomicity-three-structural-patterns]] (sibling 2026-02-26 dream cycle)


- [[knowledge/architecture/patterns/principles/reflexive-pattern-application-kb-exhibits-its-own-diagnosed-failures]]
- [[hub-spoke-propagation-gap-in-convention-systems]]
- [[stale-architecture-docs-mislead-silently-verify-runtime]]
