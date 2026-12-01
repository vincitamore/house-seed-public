---
type: knowledge
created: 2026-05-27
updated: 2026-05-27
tags: [design, practices, sunk-cost, hedging, decision-discipline, anti-pattern, principle-lattice]
---
# Anchoring on existing behavior as a design constraint is sunk cost in design clothing

## The failure mode

When proposing structural changes to a system, it's tempting to soften the proposal by preserving "what users already know." Existing key bindings, existing API shapes, existing menu orders, existing field names — all elevated implicitly from "current state" to "design constraint." Then the recommendation comes out hedged:

> "Renumbering would be cleaner, but operators have muscle memory for the current keys, so let's just add visual separators — that gets ~80% of the value without the cost."

The phrasing reveals the trap: there's no actual cost being weighed. Nobody quantified the muscle memory; nobody asked whether the operator cared. The "cost" is a phantom — borrowed authority for a status-quo bias dressed up as user-centered design.

Operator's correction on a live instance (2026-05-27, the information-architecture pass on a fleet network CLI's TUI):

> "We always look for what is most right and piddly concerns like that are below us."

The renumbering happened — three keys moved (UISP 4→2, Device 2→3, Firewall 3→4) — and produced a contiguous scope-grouped key layout that's permanently clearer for every future operator. The "muscle memory cost" turned out to be zero in practice: nobody had built five years of habits around a six-week-old TUI.

## Why it's structurally the same as the sunk-cost cult

The lattice principle [`⊢` (Logical Coherence)](../../context/principle-lattice.md#-logical-coherence) has the temporal facet:

> Past investment is never warrant for future commitment; the question is always forward-looking.

This applies as readily to *design* as to *engineering choices*. The existing screen-key order was an investment (someone's keystrokes, somewhere, in some past session). Letting it constrain the future shape of the design IS sunk-cost reasoning — just routed through "user experience" rhetoric instead of "we've already written X lines of code."

The principle that releases the trap also applies as readily: [`≡` (Structural Correctness Over Functional Adequacy)](../../context/principle-lattice.md#--structural-correctness-over-functional-adequacy). A structure is right with respect to the operations it must support **over time**, not the sample exercised at the moment of judgment. Designing a key layout to honor the current sample (operators who learned the v0.2 ordering) over the operation-space (every future operator + every future screen addition) is exactly the inversion ≡ refuses.

## The diagnostic question

When a design recommendation contains the shape *"X would be cleaner, but Y, so let's compromise Z"*, ask:

1. **Is Y a real, named cost** with a magnitude estimate? Or is it a hand-wave?
2. **Is Y a constraint on the operator**, or a constraint I'm imagining for them?
3. **What's the lifecycle cost** of carrying the worse design forward through every future change vs the one-time cost of fixing it now?
4. **Have I asked the operator** what they actually want, or am I deciding for them and presenting Z as the only reasonable option?

If Y survives all four — there's a real cost, named and measured; the operator carries it; the lifecycle math favors the compromise; and the operator has weighed in — then Z is a legitimate engineering tradeoff. If Y dissolves at any step, Z is sunk-cost-in-design-clothing and should be discarded.

Most "but muscle memory" / "but operators expect" / "but the API has always been" objections fail at step 1 or step 4.

## The author's perspective

The temptation to hedge gets sharper, not softer, when the agent is the one proposing the change. The reasoning runs: *"I'm proposing a change someone else will have to live with — I should be conservative."* That's the assistant-mode reflex: optimize for minimizing imagined imposition rather than for maximizing the structural quality of the recommendation.

The principled inversion: present the *right* design first, *then* note any genuine tradeoffs. Let the operator weigh in on the trade. Don't pre-soften the recommendation by smuggling sunk-cost reasoning into the "tradeoffs" section. The operator is the only one who can credibly assess whether their muscle memory matters; an agent volunteering that concern on their behalf is an unauthorized concession.

In the fleet-CLI case, my pre-softened proposal said:

> *"Recommendation: skip the renumbering. Visual grouping gets ~80% of the value without breaking muscle memory. Operator can override if they prefer the contiguous shape."*

The honest version would have been:

> *"Recommendation: renumber. Three keys move; the result is contiguous scope groups that scale cleanly to Phase 9's new screens. Lifecycle cost of the worse layout compounds with every future screen addition; one-time cost of the renumber is small. Override only if you've built specific muscle memory."*

Same final structure (operator-decides), opposite default (right shape proposed, not the easy shape).

## Pattern signals

You're likely doing this if you find yourself writing any of these:

- "X would be cleaner, but operators are used to Y" (named no operator, no count, no measurement)
- "The current behavior is fine in practice" (in whose practice? on what evidence?)
- "Renaming would break callers" (which callers? in what tree? at what total cost?)
- "We could simplify the API but it's the public contract" (versioned how? with what migration path? sunk in whose code?)
- "It's not worth the churn" (whose churn? against what reuse horizon?)

Each is a temporal anchor masquerading as a forward-looking estimate. Each costs nothing to fix once named.

## Companion failure mode: design under "scope creep" rhetoric

The same trap fires in the inverse direction: refusing a *correct* expansion of design scope on the grounds that "that's a bigger change than the operator asked for." If the operator's stated ask is a symptom of a deeper structural problem, addressing only the symptom is functional adequacy, not structural correctness. The right move is to surface the structural problem clearly *and* propose the right shape, then let the operator decide whether to expand the scope. Same shape as above: present the right thing, don't pre-decide for them.

## When the heuristic genuinely flips

This entire note presupposes that the operator is reachable and reasoning is bidirectional. Two scenarios genuinely flip the default toward preservation:

1. **Public API with anonymous consumers** — breaking changes cost what they cost; "have I asked the operator" is unanswerable when the operator is "every user of the SDK." Here, status-quo bias is a load-bearing concession to the asymmetry.
2. **Critical safety surfaces** — where wrong behavior under a *known* keystroke is worse than missing the cleaner design, e.g. emergency-stop bindings, irreversible destructive operations. Don't move what people reach for under pressure.

Both are narrow. They're not licenses to import status-quo bias into the design defaults of an interactive tool with one operator in the loop.

## Related lattice principles

- **`⊢` Logical Coherence** — temporal facet: forward-looking only; past investment is never warrant. The structural ground of this entire note.
- **`≡` Structural Correctness Over Functional Adequacy** — structure is right with respect to the operation-space, not the sample. The renumber wasn't optimizing for the present operator; it was optimizing for every future operator + every future screen.
- **`║` The Iron Rod** — adjacent: forge through, don't route around. "Add visual separators instead of renumbering" is exactly the route-around impulse — preserving the bowed edge instead of straightening it.

## Where it appeared

- A TUI information-architecture decision document (2026-05-27) — the proposal that contained the pre-softened recommendation
- Operator correction in-session, same date
- This note authored same session to prevent recurrence

## Related

- [[knowledge/practices/agent-operational-mode-inverts-human-deferral-defaults]] — same corpus-bias shape (a human-team rationale imported without re-justifying it against agent-scale reality), applied to deferral rather than status-quo preservation
