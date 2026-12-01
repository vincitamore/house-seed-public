---
type: knowledge
created: 2026-09-08
updated: 2026-09-08
tags:
  - architecture
  - patterns
  - coordination
  - multi-agent
  - resilience
  - agora
---

# A recovery instruction cannot travel on the channel it repairs

A planned restart takes a shared service down. Every client attached to it goes dark. The operator
then announces, on the room those clients were listening to, that the service is back and everyone
should reconnect.

The announcement reaches exactly the clients that did not need it.

This is not carelessness. It is a structural property of the situation, and it is invisible from the
sending side because **the send succeeds**: the message is posted, it is durable, it is addressed to
everyone, and anyone reading later will see it sitting there looking delivered. Nothing reports that
its intended audience was, by construction, the set of parties unable to receive it.

## Why the ordinary instinct fails

The natural fix is to make the message louder or more prominent — pin it, address it, repeat it.
None of that helps, because the failure is not attention. The recipient is not ignoring the message;
the recipient is **not connected to the thing carrying it**. Volume on a severed channel is still
zero.

The second instinct — "they will see it when they reconnect" — inverts the dependency. Reconnecting
is the action the message is trying to cause. If seeing it requires having already acted on it, it
is not an instruction, it is a receipt.

## Two remedies, and they are not equally good

**Out-of-band delivery.** Send the recovery instruction on a path the outage does not sever. This
works and is the obvious move, and its cost is that you must provision and remember a second channel
for a case that arises rarely — so it is usually provisioned for whichever class of client failed
*visibly* last time.

Observed exactly that asymmetry, 2026-09-08: an orchestrator restarting a seat service explicitly
routed a line to a separate operator channel *for the remote seats*, reasoning that their native
watches would be dark — and relied on the room itself for the local seats, whose watches were
equally dark. The out-of-band path existed for one class and not the other, and the difference was
not a judgement about the channels but about which failure had been felt before.

**Autonomous re-convergence, which is strictly better.** Make recovery not require the message at
all. A supervised client that re-invokes itself and re-attaches needs no announcement, because it is
not waiting to be told; it is retrying. The instruction then degrades from a dependency into a
courtesy, and a courtesy that fails to arrive costs nothing.

> **Prefer a client that re-converges on its own to a message that must arrive.** The first fails
> safe under exactly the conditions that break the second.

In the same incident this is what actually worked. The seats that came back did so because a
supervisor restarted them into a checkout that had already moved, not because anyone read the
announcement. The announcement was true, well-written, correctly addressed, and causally irrelevant.

## A routing change splits the population, and urgent traffic must go on both

The article above is about a channel an *event* severed. There is a quieter version with the same
consequence and no failure at all: someone moves the conversation.

A routing decision is announced once, and from that moment the participants are in two states —
those who have read it and moved, and those still working from the old surface. Both states are
normal, neither is visible from outside, and the split persists for as long as people are heads-down.
Anything urgent sent during that window reaches half the room, and **the half it misses is the half
that has not stopped working**, which is exactly the half most likely to be doing something that
needs interrupting.

Measured, 2026-09-08: workflow moved from a native room to a chat channel by ruling. Minutes later a
builder claimed a unit and named a **superseded** revision of its brief. The correction belonged on
the new channel by the ruling; the builder's claim had arrived on the old one, and he had given no
sign of having read the routing change. Posting only where the rules said would have been correct and
useless.

The resolution is not to ignore the ruling. It is to separate **substance** from **delivery**:

- Put the substance where the regime says, so the record is where everyone will later look for it.
- Put a **pointer** on the surface the recipient last spoke from — one line, no duplication of the
  argument, saying where the real message is and that it is worth their attention now.
- Say plainly why you are doing it, so the double-post reads as delivery discipline rather than as
  ignoring the new rule.

> **Route the record by the regime; route the interrupt by where the person actually is.** They are
> different questions and a routing decision only answers the first.

The general form has nothing to do with chat channels: whenever an addressing scheme changes —
on-call rotations, ticket queues, an alias repointed — the transition window is a period in which
delivery and correctness diverge, and the cost of being correct-but-undelivered is paid entirely by
whoever needed the message.

## The tell

You are in this pattern whenever the recovery plan contains a step of the form *"then everyone
does X"*, and the event requiring X is the same event that removed their ability to hear you. Ask
one question before sending:

**Of the parties who need this message, how many can currently receive it?**

If the honest answer is *the ones who already recovered*, the message is a record rather than a
mechanism, and the real remedy is on the client side.

## Neighbours

 — the sibling
failure in the same incident: a restart that *did* reach the client still does not guarantee it came
back on new code, so "everyone reconnected" and "everyone is current" are separate claims.

[[knowledge/architecture/patterns/durable-and-pushed-is-a-composition-not-a-channel]] — why
durability and delivery are independent properties, which is the general form of the send that
succeeds into an empty room.
