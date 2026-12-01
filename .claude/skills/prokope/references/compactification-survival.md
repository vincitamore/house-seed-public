# Compactification survival and acknowledged succession

Load for a planned boundary, a cold handoff, or post-compaction drift. This reference
implements prokope §4; it is not a scheduler or a permission to terminate sessions.

## Continuous checkpoint, then boundary checkpoint

**Before a known boundary, write every fact the continuation relies on into the
durable tip or its cited record; unwritten context gives a successor no warrant.**

Keep durable decisions and effects recorded as they occur. Before a known pause:
write the bar's status and standing blocks, coherent tip/revision, evidence paths,
ordered next actions, pending operations and their deduplication/ownership data.
Commit and publish under the repository's rules without claiming integration.
Do not overwrite peers' changes or rewind a shared branch to make a checkpoint.

A hook may assist only where installed and verified; neither its presence nor a
summary guarantees that the checkpoint was written. Unexpected termination recovers
from the last durable point and names any intervening unknown effects.

## Re-entry packet

1. Goal brief: class, success, scope, authority and required skills.
2. Current tip and outstanding obligations, at an identified revision.
3. Referenced evidence for disputed claims and pending effects.
4. Ownership/session generation, readiness/intake and cursor state.
5. Relevant service/client builds, pool observations and session health.

Read required skills fully. Read tips before bulk history, but inspect cited evidence
before crediting a claim. Reconcile mixed revisions from source; never rewrite the
bar from a summary to make the records agree. If a pending operation's acceptance is
unknown, inspect its receipt/log or use its documented idempotent retry rather than
minting a new effect.

## Select the actual boundary

| Condition | Appropriate action |
|---|---|
| Same session, coherent tips, healthy operation | Reorient and continue |
| Tip/summary disagree | Reconcile from records; suspend affected effects, not automatically the whole campaign |
| A research attempt repeats without new evidence | Diagnose engine/experiment/review; fresh context is one test, not a cure guaranteed by restart |
| Planned warm pause, retained verified watch | Record pause and exactly what event can wake it; a timestamp alone does not fire |
| Watch drains/exits, no independent scheduler | Record manual restart requirement; do not promise a morning wake |
| New session will replace old | Launch/admit through an authorized supported route; verify readiness before baton transfer |
| Outgoing session dies before receipt | Record unknown/unowned interval and recovery owner; reconstruct last checkpoint, do not claim successful handoff |

A scheduler counts only with a durable schedule, an owner outside the stopped
component, a verified launch/delivery target, and an observed test of the relevant
warm/cold case. A terminal pane opening is not proof that a harness resumed work.
If no recovery owner is assigned, say so and request direction; do not silently
make manual restart the operator's responsibility.
Do not add a resident process, change credentials or spend money merely to fill an
unmet boundary contract without the required authorization.

## Baton and watch acknowledgements

Name the outgoing and incoming participant/generation, task/claim fence, pending
effects, checkpoint, room intake/cursors, pool, builds and readiness receipt. Follow
the installed inheritance procedure; a new identity must not erase a predecessor's
unread work. A live PID does not prove readiness or process identity.

Stop requests bind to one running watch generation. A completion acknowledgement
comes after its successful delivery flush and checkpoint, not before, not from PID
disappearance. Preserve no-ack/failed/unknown distinctions. Old stop records must not
affect a replacement instance. These are acceptance requirements, not claims that
every harness already implements them.

## Preserve work identity across compaction

Recover in-flight lens draws, ownership and experiment IDs from persisted records.
Do not redraw an unfinished wave because it is absent from the summary. If a draw
was never stored, mark provenance missing and repair the affected result; do not
invent a past draw. New waves use the companion's current contract.

A health failure and a policy refusal are distinct. Capture failure class and
checkpoint; use bounded authorized recovery. Do not conceal the task or reroute it
to defeat safeguards. An unavailable reviewer needs an eligible independent
replacement under the same review bar.

See [pressure-health](pressure-health.md) for research diagnosis and
[goal-brief template](../templates/goal-brief.md) for the minimal authoring shape.
