---
type: knowledge
created: 2026-05-25
updated: 2026-05-25
tags: [agent-authoring, discipline, structural-correctness, drift, meta-architecture]
---

# Agent-authored disciplines should be structural, not vigilance-dependent

When an agent authors a discipline meant to govern future-agent behavior (its own future sessions, or another agent's), the discipline rots in proportion to how much it depends on the future-agent noticing and complying. A discipline that requires vigilance to enforce *predicts* its own failure — because the agent who authored it is the same agent who will fail to follow it, and the authoring-self has the same drift surface as the executing-self.

The structural fix: make the constraint-violating shape impossible (or expensive, or visibly wrong), not merely forbidden.

## The pattern in the wrong direction

The agent writes a doctrine: "Calendar-dated deferrals are forbidden. Acceptable forward references are version targets like v0.5, v1, v2+." The doctrine is correct in spirit — the agent has correctly identified that calendar buckets rot into silent permanent deferral. The agent then uses version targets ("deferred to v0.5") as if they were structurally different from calendar buckets.

They aren't. They're just calendar buckets in different clothing. The same drift happens — items pushed to "v0.5" accumulate without anyone re-evaluating, because "v0.5" never arrives as a discrete event the way "Week 11" might.

The doctrine warned against one specific shape (calendar) and was silent on the deeper shape (any deferral bucket without a concrete trigger). The authoring agent's vigilance covered the first shape; the executing agent (same person) violated the second shape under the cover of having "followed" the first.

## Why this happens

Three intertwined causes:

1. **The authoring-self and the executing-self have identical drift surfaces.** Whatever blind spot caused the agent to drift in the first place is the same blind spot that caused the doctrine to under-fire. There is no second agent watching. A doctrine that depends on the agent noticing its own pattern of failure is a recursive ask.

2. **Vigilance-dependent disciplines accrete maintenance debt.** Every "remember to..." doctrine adds to the cognitive load of future-agent. As doctrines pile up, the agent can no longer load all of them simultaneously. The newest doctrines fire; the older ones rot silently.

3. **The doctrine and the violation use the same language.** "Defer to v0.5 with a trigger" is the doctrine; "defer to v0.5" is the violation. The shape is *almost* identical. Without a structural test, the agent can't distinguish their own compliance from their own violation in real-time.

## The structural alternative

Make the constraint-violating shape **impossible** (or visibly wrong) by changing the artifact structure, not by adding rules.

| Vigilance-dependent (rots) | Structural (holds) |
|---|---|
| "Calendar-dated deferrals are forbidden" | Remove the "deferred" section entirely; every item is either in the active task or in an applied-resolution |
| "Skill maintenance gates per week" | Delete the historical sections that needed per-week gates; what's left is small enough to maintain without ceremony |
| "Don't conflate engine-work and game-work" | Add a regression test that boots the engine against a fixture game with no real-game deps |
| "Document every commit's intent" | Pre-commit hook that requires a commit message body for non-trivial diffs |
| "Don't accrete v0.5/v1 deferral buckets" | The active-task structure has no "deferred" section; items are either current work or applied-elsewhere |
| "Treat the skill as current-state-only" | The skill has no §6 history table to accrete into |

The right side describes shapes where the wrong behavior is structurally impossible or immediately visible. The left side describes shapes where the wrong behavior is *forbidden* — which only works as long as the agent is paying attention.

## The test for whether a discipline is structural

Ask: *"if a future-agent had no memory of why this discipline exists and was given the constraint along with the task — would they trip over the constraint by accident if they tried to violate it?"*

- "Yes, the structure won't let them" → structural
- "Yes, they'd notice it's wrong before committing" → near-structural (e.g. a lint, a regression test)
- "Only if they happen to remember the discipline" → vigilance-dependent (will rot)
- "Only if they re-read the doctrine first" → vigilance-dependent (will rot faster)

## When you CAN'T make it structural

Sometimes the discipline is genuinely judgment-bound — "match the prevailing voice", "don't over-engineer", "match operator energy". These can't be structuralized without losing the thing they were trying to capture.

For these cases:

1. **Make the doctrine SHORT.** A 50-line discipline section about voice that requires re-reading every session is dead on arrival. A 5-line "match the prevailing register, prefer warm-scholarly when reaching" survives.
2. **Tie it to a specific trigger** ("when authoring blog content", "when responding to operator frustration") so it loads on the relevant occasion, not every session.
3. **Re-evaluate it under operator interrupt** — when the operator says "you're drifting" about a judgment-bound discipline, that's the load-bearing signal. Listen and recalibrate.

## The deeper pattern this names

Agent-authored disciplines are a special case of **constraints authored by the same system they constrain** — a recursive structural problem. The solution shape (structural constraints over forbidden-by-rule) is the same shape that works for any system constraining itself: the type system catches bugs the programmer can't reliably remember to avoid; the lint catches stylistic drift the reviewer can't reliably remember to flag; the test catches regressions the developer can't reliably remember to re-check.

The pattern generalizes: when authoring a constraint for a system that will operate on the constraint, prefer to change the system's shape so the constraint is enforced by the shape rather than by the operator's memory.

## Worked example

In the session that produced this article:

- The agent had previously authored a "deferral discipline" doctrine in `skill://stele §0` warning against calendar-dated deferrals.
- The agent then proceeded to defer multiple items to "v0.5" (a version bucket) throughout subsequent work, treating "v0.5" as structurally different from "Week N+".
- The operator interrupted: "all these deferments to v.5 or v.1, when are we getting to those points, when does v0 end".
- The fix was structural: the new active-task file has **no deferred section**. Items are either current work (Block A/B), trigger-deferred with a concrete observable trigger (Block C), or honestly indefinite with a stated reason (Block E). The shape "defer to v0.5" is impossible to author because there's no v0.5 slot to author it into.

The vigilance-dependent doctrine warned against the wrong shape and shipped under it. The structural fix removed the shape.

**Second exhibit, at house scale (2026-09-23).** A prompt audit of all 50 skills found the skill-authoring
discipline already forbade nearly every defect it listed (history in rules, corrections written beside the
claims they replace, dangling references, doctrine lag), and the skills carried 224 of them anyway, because
each rule was kept by the editing session's attention. The same hand-maintained-mirror shape turned up one
layer down in code while fixing them: a daemon hardcoding a retired Mercury allowlist, a cost table matching
a new model to its predecessor's row, subagent definitions living only on one seat. The remedy was structure
at the moment each observer can act: a shared-registry lint, an edit hook naming the claims an edit left
standing elsewhere, a forge ratchet bound to a proven kernel, a nightly sweep, a reader for what no grep
sees. 

## Anti-patterns specific to agent self-discipline

- **"I just need to be more careful next time."** This is the rot signal. If you're saying this about a discipline you yourself authored, the discipline is vigilance-dependent. Fix the structure.
- **"The discipline catches that — see line X."** If the discipline only catches it after you re-read it, it doesn't catch it. The catch needs to happen automatically.
- **"Let me add an anti-pattern note to the doctrine."** Adding more rules to a vigilance-dependent doctrine increases the rot rate. The structure needs to change, not the rule count.
- **"This is a judgment call so it has to be vigilance-dependent."** Sometimes true. But check: is it actually a judgment call, or is it a structural problem you haven't yet found the structural fix for?

## Cross-links

- The paired pattern about why operational docs rot when they accrete
- The substrate-design discipline this applies to: (xtask deny shape — same principle: structural enforcement over forbidden-by-comment)
- The architectural pattern of catching cross-domain leaks via structure
- The agent-architected-environment frame this generalizes from
- A protocol-layer instance of the same structural-not-vigilance move: — the handoff discipline lives in the *shape* of the task file (named request blocks, an append-only handoff log, an explicit report-back contract), not in either session remembering the protocol from a prior conversation.
- A test-layer instance at the infrastructure layer: [[golden-master-parity-separate-contract-from-accident]] — the parity gate is mechanical (a discriminator + a ratified-divergence list checked into the repo), not a judgment call re-made on every run.
- A repo-hygiene instance, event-triggered rather than schedule-triggered: — auditing gitignore coverage *at* every fork/project-move event (a structural trigger) rather than trusting a periodic vigilance pass is the same shape one level down: the discipline that depends on remembering to check on a schedule is the one that rots.
