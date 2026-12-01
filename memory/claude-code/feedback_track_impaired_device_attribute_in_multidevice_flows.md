# Track the load-bearing per-device attribute in multi-device flows

*Why:* during a long tablet recovery juggling two similar devices — a dead-screen **source** (being
recovered) and a working-screen **target** (the replacement) — I told the operator to navigate Settings
menus on the *dead-screen* source. The operator: "How am I supposed to do that when I can't even see the
screen?" The step belonged on the working-screen target; I'd swapped the two in my head after many turns.

**Discipline**: when juggling ≥2 similar entities that differ by a load-bearing attribute (which one has the
dead screen, which VM is prod, which fleet device is the one down, which directory object is protected),
re-anchor the roles *before every instruction that depends on that attribute*. Don't let the attribute
drift under context load. An instruction that violates a device's stated/known constraint reads as
not-listening, even mid-otherwise-correct troubleshooting.

Generalizes beyond hardware: any multi-device/multi-entity operational flow (network fleet, VMs, directory
objects) where issuing an action against the wrong member — or an action impossible for the intended
member — is the error class.
