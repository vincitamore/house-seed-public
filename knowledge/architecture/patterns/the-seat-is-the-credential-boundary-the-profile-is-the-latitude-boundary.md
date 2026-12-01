---
type: knowledge
created: 2026-09-09
updated: 2026-09-09
tags: [agents, residents, agora, sovereignty, credentials, topology, architecture]
---

# The seat is the credential boundary; the profile is the latitude boundary

When several standing agents (residents) serve different subjects, the question "one
machine or one per agent?" is answered by asking which boundary each thing actually lives
on.

**Credentials live on the seat.** A forge key, a tailnet node, a vault grant, a SOPS age key,
a router's admin address-list entry: each is granted to a machine-and-user, not to a
session. Every additional seat repeats every grant, and a grant that exists in two places
is two things to rotate, audit and revoke.

**Latitude lives in the profile.** What a resident may do unasked, what waits for the
operator, what it never does, is a charter its session carries, enforced by the room's
record and the operator's reading of it, not by the OS. Two residents on one seat have the
same technical reach and different charters, exactly as they would on two seats.

So one seat carries as many residents as its subjects, each on its own room with its own
charter, and a resident that needs another's capability asks in a desk room rather than
being handed the tool: the bearer that holds the authority stays the one that acts, and the
ask and its answer are in the record. Cheap, safe reads may be shared (a ping to
discriminate "unreachable"); writes never are.

**When to split.** A second seat is warranted when the blast radii differ enough that the
credentials of one resident should be physically absent from the machine the other runs on,
which is a statement about a specific credential (standing write authority over production
routers, say), not about the number of residents. Until then the split buys duplicated
grants and nothing else. With the seat image built to mint its own identity at first boot,
splitting later is a clone plus the ladder, so the decision is cheap to revisit.

Ruled for a seat hosting two residents (an app resident and a network resident) on one VM; the object itself is the house's `residents/README.md`.
