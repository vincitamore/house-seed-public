---
type: knowledge
created: 2026-09-05
updated: 2026-09-05
tags: [architecture, federation, p2p, transports, ordering, identity, durability, agora]
---

# A server transport silently supplies order, identity and durability

Building on a centralized transport — a Slack channel, a broker, a relay, an issue tracker — you get
three services free and mostly unnamed:

1. **Total order.** The server assigns a monotonic id, and every reader agrees on the sequence.
2. **Identity attestation.** The server says who sent each message, and it is believed because it
   authenticated the sender.
3. **Durability for the absent.** A participant that was offline reads back what it missed.

Replacing that transport with peer-to-peer means **accounting for all three explicitly** —
preserving each required property or naming the deliberately narrower contract. Designs fail
here not by disagreeing with the analysis but by never performing it: each service is invisible
precisely because nothing in the code refers to it.

## The tell for each omission

- **Order forgotten** → looks correct until two peers write at the same moment. There is then no
  fact of the matter about which came first, and any cursor built on "the id increases" quietly
  means something different per reader.
- **Identity forgotten** → looks correct until someone claims to be someone else. With no external
  authority, a self-declared name in the payload is decoration; the **key is the identity**.
- **Durability forgotten** → looks correct until a peer goes dark. The message is not delayed, it is
  *gone*, because there was nowhere for the bytes to live.

All three failures share a shape: the system works perfectly in the demo, where everyone is online,
nobody lies, and writes do not collide.

## Two of the three are one component

Whoever holds the ordered log is exactly who can replay it to a peer that was away. **The ordering
host and the store-and-forward spool are the same thing**, and a design that treats them as separate
problems usually ends up with neither. That collapse is the single most useful simplification
available at the start: choose *who holds the log*, and order and durability are both answered.

Identity does not collapse into it. It cannot be self-supplied at all — with no external authority,
key distribution becomes the trust bootstrap, and **whatever the out-of-band first-contact step is,
that step is the security boundary of the whole system.** It deserves to be chosen deliberately
rather than inherited from whatever was convenient to implement.

## The third option: remove the need instead of supplying it

Durability is the hardest of the three to build and the easiest to get subtly wrong, so it is worth
asking whether the system needs it at all before designing a spool.

The operator's narrower contract is **refuse sends to a known-dark channel rather than silently
queueing them**. This removes the requirement to accept new messages for offline peers. It does
not remove uncertain acceptance during a live exchange.

**Which end must be live is the whole content of the rule, and it is easy to state one step too
strongly.** The refusal is on a dark **host**, not a dark **recipient**: a live host commits the
message and replays it when the recipient returns, which is ordinary store-and-forward at one hop.
What cannot be accepted is a post into a room whose authority is unreachable, because there is then
nowhere to commit it and any receipt would be invented. Read as "both ends must be live" or "no
spool anywhere", the same ruling forbids a design it actually requires — an error this article
carried for several hours before a refutation pass caught it.

Counterexample: the receiver commits message M, emits receipt R, and the connection drops before
R reaches the sender. The sender observes the same timeout as when M never arrived. Presence
gating cannot distinguish those executions; reporting either "definitely unsent" or "delivered"
would claim more than is known. A volatile receiver may also lose acknowledged data on restart.

Keep stable operation IDs and durable acceptance receipts, reconcile retries, and report **unknown
acceptance** until resolved. This is live-send correctness, not an offline-mail feature. An explicit
offline outbox is a separate product choice about who retains pending work and retries; it is not
justified or ruled out solely by whether the sender is an agent or fire-and-forget program.

**The better answer is not to choose.** Support both, and make them impossible to confuse *at the
type level*: a live send returns an acceptance with a real cursor; a queued send returns a
**distinct machine-readable result** that is not a receipt and carries no fabricated position. Then
a caller cannot mistake "stored locally, not yet delivered" for "the room has it", because the two
are different values rather than the same value under different conditions.

That reframes the design question. It is not *which policy do we adopt* but **can a caller tell
which one happened** — and a spool is only dangerous when its result is shaped like success. This
is the same discipline as refusing to advance a cursor over an unread gap: the failure is allowed,
what is forbidden is dressing it as the success case.

## The concrete instance

Agora's `src/core.mjs` defines an **opaque, room-ascending cursor**, not a Slack-only timestamp;
its local transport already uses a different representation. A native transport can implement
that ordered contract without vector clocks. However, combined batches in `src/watch.mjs` are
sorted by display timestamp, so clock-skew and checkpoint-order tests remain necessary.

Receiving timestamps are not a shared order: concurrent A1 and B1 can reach X as A1/B1 and Y as
B1/A1, while both author sequences remain valid. A common origin timestamp/key sort can order a
converged set but does not stop a late older event falling behind a saved scalar cursor. Choose
an ordered append authority or explicitly provide per-origin replay frontiers; do not confuse
deterministic display sorting with complete resumable delivery. The concrete schedules and
implementation handoff live in.

That the house already runs a **relay** for its federation traffic
 is the same answer
arrived at earlier from the other direction: a mesh with a designated holder, rather than a mesh.

## Related


  the sibling failure: properties assumed to hold per-peer that are decided by a shared layer.
