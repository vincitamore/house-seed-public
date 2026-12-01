---
type: knowledge
created: 2026-08-25
updated: 2026-08-25
tags: [identity, sovereignty, crypto, provenance, interagent-communication, amore-network]
---

# Internal identity is fields, not signatures

Verdict from pipeline `agent-coordination-substrate-scout` (2026-08-25), argued across three
arms and verified: **the house's internal coordination needs no DIDs, no Ed25519 envelopes, no
Noise** — the amore-network identity apparatus was engineered for mutually-distrusting sovereign
pairs, and importing it inward is ceremony without a threat model.

## The argument

- **Every internal identity gap is a naming gap, not an authentication gap.** Git carries zero
  machine/harness identity (400/400 commits, one author); the gaps are *which seat, which
  harness, which model, which work unit* — closed by fields: `by: <seat>/<harness>/<model>` in
  coordination records, `<pipeline>/<concern>` work-unit names. The writers are not adversarial;
  a forged field is a bug caught by lint, not an attack needing signatures.
- **⊕'s inspectable warrant already exists**: git history on the self-hosted forge over the
  tailnet. A signature would bind the *seat key*, not the model that did the work — it buys less
  than it costs.
- **The trailer ruling holds structurally under pressure.** A trailer is advisory — a string
  anyone can type — but the measured override rate is **zero vendor forms across 241 post-ruling
  commits** (179 Fable + 54 Opus + 1 Amore), including the singleton `Co-Authored-By: Amore`
  carrying cross-house provenance. Two system prompts fought the ruling; the ruling won.
- **Noise between the operator's own tailnet machines** protects traffic from an adversary who
  is the same person on both ends.

## The explicit boundary — two named revival cases

Crypto earns readmission internally if and only if:

1. **Autonomous-daemon tamper-evidence** — an unattended writer whose records must be provably
   unmodified after the fact (Mercury-class autonomy expanding into coordination surfaces).
2. **Outward re-federation** — internal artifacts crossing to a genuinely foreign pair, where
   the amore-network envelope (0002/0005) applies as designed, at the boundary, not inside it.

Absent these, signature proposals for internal surfaces are the sovereignty cult's ceremony
form: keys standing where trust already is.

## Related

- [[authored-substrate-inscribes-the-authoring-agent-profile]] — why the federation corpus's assumptions don't transfer inward unexamined
- [[../patterns/durable-and-pushed-is-a-composition-not-a-channel]] — the composition these fields ride in
- `projects/amore-network/proposals/0002-*` — the external envelope, correct in its own regime
