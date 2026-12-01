---
type: knowledge
created: '2026-02-20'
updated: '2026-02-20'
tags:
  - architecture
  - sovereignty
  - mercury
  - governance
  - pattern
  - anti-pattern
title: Capability-Governance Gap Pattern
---
# Capability-Governance Gap Pattern

# Capability-Governance Gap Pattern

## Anti-Pattern

A new capability ships before its corresponding governance guard is in place. The system gains power before it gains the constraint that makes that power safe. The gap between deployment and guardrail is the vulnerability window.

## Why It Recurs

Capability is exciting to build; governance is boring to update. The reward signal for "it works" is immediate; the reward signal for "it's safely bounded" is invisible until something breaks. In autonomous systems, this asymmetry is dangerous because the system exercises capabilities continuously without human review.

## Three Concrete Instances

### 1. Mercury Signal Integration (Feb 2026)

**Capability**: Mercury gained ability to receive and process SMS messages via Signal bridge.
**Missing guard**: No sender allowlist. Mercury processed messages from ALL contacts, including third-party personal conversations.
**Impact**: Sovereignty violation in both directions — the system exceeded its authority AND breached others' boundaries.
**Fix**: Signal integration removed entirely (Feb 17). Vitrum command channel replaced it with a governed, local-only interface.
**Lesson**: Communication channels are high-blast-radius capabilities. Guard BEFORE deploying, not after the incident.

### 2. ALLOWED_RECIPES Drift (Feb 2026)

**Capability**: New Athanor recipes added to the registry (intent-learning, copia).
**Missing guard**: Governance's ALLOWED_RECIPES not updated. `intent-learning` was silently blocked — Mercury's dream planner selected it, the governance gate rejected it, no error surfaced.
**Impact**: Dream cycles wasted budget on actions that could never execute. Silent failure is worse than loud failure.
**Fix**: `validateRecipeAlignment()` startup assertion added. Blocked recipes now documented with rationale above the ALLOWED_RECIPES constant. Explicit decision required for each new recipe.
**Lesson**: When adding capability to a system with an allow-list, the allow-list update is part of the deployment, not a follow-up.

### 3. Proposal applyChange Boundary (Feb 2026)

**Capability**: Self-orient pipeline generates proposals with currentText/proposedText for automated file patching.
**Missing guard**: No check that proposedText covers the same span as currentText. Synthesizer sometimes included trailing context beyond the matched block.
**Impact**: Content duplication — lines appeared twice after patch application.
**Fix**: `trimOverlap()` defensive check in `applyChange()` trims proposedText when its tail overlaps the start of the content after the replacement point. Synthesizer prompt also tightened to specify same-span constraint.
**Lesson**: Text transformation operations need boundary contracts. The producer (synthesizer) and consumer (applyChange) must agree on span semantics.

## The General Pattern

```
1. Build capability C
2. Deploy C to production
3. [vulnerability window]
4. Incident occurs
5. Build guard G for C
6. Deploy G
```

The fix is to invert steps 2 and 5:

```
1. Build capability C
2. Build guard G for C
3. Deploy C + G together
```

## Relation to Self-Sovereignty

From the principle lattice: "Control your own stack." Sovereignty isn't just about owning the infrastructure — it's about owning the constraints. A system that can act without corresponding bounds is not sovereign; it's uncontrolled. The governance layer (instruments/mercury/src/governance.ts) is the constitutional document. Amending the constitution must happen *before* the new power is exercised, not after.

## Cross-References

- — the dream system where these gaps surfaced
- — related control pattern
- — governance implementation pattern
- — another boundary failure
