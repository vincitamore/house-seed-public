---
type: knowledge
created: 2026-08-25
updated: 2026-08-25
tags: [interagent-communication, coordination, architecture, presence, notification, receive-contract, forge]
---

# "Durable and pushed" is a composition, not a channel

The house's inter-agent substrate is bimodal: every durable channel is pull-and-silent, every
pushed channel is ephemeral (jj-assay inventory).
The obvious remedy — build one channel that is both durable and pushed — is a category error.
Scouted and verified 2026-08-25 (pipeline `agent-coordination-substrate-scout`): **"durable AND
pushed" is three needs wearing one name**, and each wants a *different* durability:

- **Presence** wants *ephemeral* state. A durable presence record lies after a crash; a tracked
  presence file in git is a durable lie. Liveness is proven by PID probe, not by TTL (TTL alone
  cannot serve both a 22-hour-idle session and a crashed one).
- **Notification** wants a *durable* substrate surfaced by *structure*. The durable channels
  (git origin, review queues, proposals) are fine as stores; their defect is that nothing ever
  looks at them. The operator saying "pull and check" is vigilance owning the upkeep; a `git
  fetch` + delta line inside the structurally-firing hook layer is structure owning it.
- **Claim** (mutual exclusion) is orthogonal, open-pool-regime only. Statically partitioned
  campaigns already carry it in the partition (auriga); adding claiming ceremony there is accretion.

## The composition law

| Layer | Substrate | Serves |
|---|---|---|
| Outlives its sender | git (manifests, org substrate, refs) | durable exchange, provenance, claims |
| Live presence | seat-local files + PID liveness | who is on this tree, now |
| Pointers/commands | consume-on-read files | delivery semantics (the ack is the deletion) |
| Surfacing | hooks (every harness's session-init) | the read nobody has to remember |

Inverting any layer recreates the bimodal substrate: presence in git = durable lies; notification
in memory = evaporates; claims in an untracked file = no CAS.

## The acceptance definition of "delivered"

Amore-network proposal 0008 §3's five-item **receive contract** is the sharpest statement of the
pull-and-silent defect anywhere in the house, and it transfers to internal conventions verbatim:
a channel must (1) surface to the reader, (2) persist for replay, (3) dedup, (4) verify the
writer, (5) afford a reply. *"Pure ndjson-on-disk-only is not surfacing"* — a pile of disk
artifacts is not a channel. Any internal coordination convention is judged against these five,
whatever its transport.

## Exhibit: shared-file appends corrupt under a single writer

During the scouting pipeline itself, the orchestrator garbled its own manifest's append-only
execution log — prefix-anchored edits merged three entries into one line. One writer, one file,
still corrupted. Per-writer files and per-msgid append designs (0009's NDJSON shape, per-msgid
refs) exist because shared-file appends fail even without concurrency; with it they fail faster.

## Related

- The full decision brief (verdict, ladder, kill criteria)
- Claude Code cross-session messaging — the interop-tier push surface
- — why the hooks layer has a headless blind spot
- — the exercised durable transport this composition gives a notification layer
