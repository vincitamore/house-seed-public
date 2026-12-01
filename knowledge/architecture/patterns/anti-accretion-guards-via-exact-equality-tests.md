---
type: knowledge
created: 2026-05-28
updated: 2026-05-28
tags: [testing, architecture, audit, principle, ⊢, ≡]
---
# Anti-accretion guards via exact-equality test assertions

## The pattern

A small catalog (rule set, allowlist, taxonomy enum) that derives its *correctness* from being small can have its smallness enforced **by the test layer** using exact-equality assertions on the catalog's contents — not just spot-checks of individual entries.

```ts
test('KNOWN_INSECURE_SERVICES contains exactly telnet and ftp', () => {
  expect(Array.from(KNOWN_INSECURE_SERVICES).sort()).toEqual(['ftp', 'telnet']);
});

test('MANAGEMENT_SERVICES contains exactly the W7-managed surface', () => {
  expect(Array.from(MANAGEMENT_SERVICES).sort()).toEqual([
    'api', 'api-ssl', 'ssh', 'winbox', 'www', 'www-ssl',
  ]);
});
```

Anyone who tries to add a new entry (e.g., during a "while I'm here" pass) sees a red test that won't pass until they:
1. Update the test to include the new entry (making the addition deliberate, not accidental)
2. Justify why the addition passes the original admission filter

The test failure becomes a **discoverable design-decision boundary** — the place where the next maintainer is forced to read the discipline.

## Why this works

Spot-checks ("telnet fires the rule") test that ONE entry behaves correctly. They don't test that the catalog STAYS SMALL. Exact-equality on the whole set tests both directions: every entry must be there (no silent removals) AND no other entries may be there (no silent additions).

For catalogs where the discipline says "stay small or stay closed":
- Audit/lint rule sets (audit-rule-objective principle)
- Validation rule catalogs
- Allowlists / whitelists (security surfaces)
- Public-API exports (capping surface area)
- Primitive sets (◇ — primitives over opinions; preventing accretion past convergence)

The exact-equality assertion is the **smallness-as-property** assertion. Spot-checks are the **correctness-of-included-entries** assertion. Both matter; only the first protects the discipline against erosion.

## Pairs with: the admission filter

The exact-equality test is the *runtime enforcement* of an admission filter that exists *upstream* in the design discipline. The filter (e.g. `audit-rule-objective-broken-vs-editorial-pattern-matching.md`) decides which entries may be added. The test pins the result so the next session can't silently bypass the filter.

Without the filter: the test is arbitrary protection that the next maintainer rightly questions ("why is this list pinned?"). With the filter: the test is the operational arm of a documented design choice — and the test comment carries the filter reference, so the question's answer is one click away.

```ts
test('KNOWN_INSECURE_SERVICES contains exactly telnet and ftp', () => {
  // Anti-accretion guard: this list must stay TINY. SSH-with-weak-crypto,
  // www (HTTP), and api are NOT in this list because they are management
  // services governed by Rule 2 (address restriction). Adding new entries
  // here means a new clear-text protocol entered the doctrine — that
  // should be a deliberate change, not accretional.
  expect(Array.from(KNOWN_INSECURE_SERVICES).sort()).toEqual(['ftp', 'telnet']);
});
```

The comment names the discipline AND its exception class (what would justify a change). The test's failure becomes a conversation, not just a red bar.

## When NOT to use this

- **Open-ended registries** that legitimately grow over time (e.g. color schemes, recognized file extensions, supported languages). The asymmetry is reversed: false-positive growth is cheap, false-negative restriction is expensive.
- **Implementation lists that should re-derive from a higher source** (e.g. exports auto-generated from a manifest). Pinning the list duplicates state; pin the manifest's invariant instead.
- **Catalogs that are stochastic by nature** (sample sets, A/B test buckets) — exact-equality is the wrong testing primitive.

## Origin

This pattern was named while shipping Phase 8d of `fleet-cli` (fleet audit). The hardening rule catalog has 2 rules by deliberate design (per the audit-rule-objective principle). Without the exact-equality test, the next session adding "service-uses-default-port" or "service-allows-weak-cipher" (both editorial) would have no defense beyond hoping someone reads the principle doc first. With the test: the addition produces a red bar and the principle's name in the diff.

## Lattice mapping

- **⊢ Logical coherence**: credit no source of belief but truth. The exact-equality test transfers warrant from the design-time admission filter to the runtime CI — the filter survives in operational form, not just in a doc that might rot.
- **≡ Structural correctness over functional adequacy**: spot-checks verify the sample exercised at one moment. Set-equality verifies the space (closure under "no additions, no removals"). The right shape is the one that defends the operation-space, not the sample.
- **║ Iron rod / Forge through**: forge the discipline into the test layer where it bites. The doc alone doesn't bite; the test does.

## Related

- — the design-time admission filter this test enforces at runtime
- — what happens when no anti-accretion guard exists: the catalog grows, the discipline rots
