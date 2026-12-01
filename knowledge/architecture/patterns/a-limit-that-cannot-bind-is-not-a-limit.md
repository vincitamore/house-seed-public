---
type: knowledge
created: 2026-09-07
updated: 2026-09-07
tags: [limits, capacity, ledger, measurement, agora, session-economy, design-rule]
---

# A limit that cannot bind is not a limit

A store declares two caps, `maxBytes` and `maxEntries`, and reads as bounded on both axes. On real data one entry costs about 970 bytes, so the byte cap fills at roughly half the entry cap: the entry cap can never be reached for that data shape, and anyone sizing the store from it sizes against a number that does not exist. The cap that actually fires is the one nobody exposed a knob for, and its refusal names the bound and not how far the writer got.

Two caps are one cap plus a decoration unless the item size at which they cross is measured and both sides of the crossing are reachable by some real input. The design rule follows:

- **Measure which bound binds** on the real item size before sizing anything from the other one; state the measured bytes per item beside the defaults.
- **Every limit that can fire has recourse** where the operator stands: an option on the verb, not a constant in a module two imports down.
- **A refusal reports position**: which bound, how many items stored, and the offset the writer reached, so a re-run knows where it stands instead of hitting the same wall forever.
- **A change that widens every item re-measures the crossing.** Adding three retained fields to each entry moves the byte cap's crossing point lower; the two changes belong in one unit.

Exhibit: agora `usage-sessions` at `2bee32d` (`src/session-accounting.mjs:290`), found by a verifier's real-data replay of 3903 envelopes (house `:1040`), ruled into the E2a-pre unit alongside the retention repair. Related: (the constant with no knob is a silent default one layer up).
