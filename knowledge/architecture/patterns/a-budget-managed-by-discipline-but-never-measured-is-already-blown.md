---
type: knowledge
created: 2026-06-09
updated: 2026-08-03
tags: [instrumentation, budgets, visibility, lint, gauges, stele, discipline]
---

# A budget managed by discipline but never measured is already blown

When a system carries a resource budget enforced only by convention — "keep heavy
deps out of the dylib," "keep the bundle small," "don't let the table grow" — the
first actual measurement tends to be the finding. Discipline without a gauge has
no feedback edge: each individual decision looks locally fine, the aggregate
drifts monotonically, and nothing fires until the hard limit does.

Exhibit: Stele managed its game-dylib symbol count against Windows' 65,535-export
cap purely by discipline (heavy deps in sibling crates, documented in three
places). The first run of a measuring gauge (`cargo xtask symbols`, 2026-06-09)
found the dylib at **64,691 exports — 98.7% of the hard cap**, far past the
intended 50K comfort line, with no one having noticed because every link had
succeeded. The discipline was real, applied, and insufficient — the transitive
growth of one large dependency (a script interpreter) didn't route through any
decision the discipline governed.

Operational form:

1. **If a budget matters enough to have a rule, it matters enough to have a
   gauge.** The rule governs decisions; the gauge catches what no decision
   routed through (transitive deps, generated code, accretion).

   The same holds for any *published number*, not just budgets: a claim nobody
   measures drifts, and the drift is invisible precisely because the claim looks
   authoritative. `knowledge/README.md` carried a drift-check that verified its 35
   top-level folder counts and its grand total — so those stayed honest for months
   while the subfolder rows beside them rotted. Extending the gauge to every numeric
   claim in the file (44 detail claims: subfolder rows, nested-table headers,
   root-file callouts) found **7 wrong on first run**, including one folder claiming
   both 27 and 22 root files in two different places. **A partially-measured document
   is not partially honest — it is honest exactly where the gauge reaches, and
   unfalsified everywhere else.**
2. **Expect the first measurement to fail.** Build the gauge with a reporting
   mode before wiring it as a hard gate; the initial finding usually needs a
   judgment call, not an automatic red build.
3. **When the finding is too big to fix in the same change, pin a ratchet** —
   a test asserting "no worse than measured today" — and open the remediation
   as named work. The ratchet converts a future crisis (hard-limit failure at
   the worst moment) into a present chore. Softening the gauge's threshold to
   make the finding disappear is the failure mode.

This is ∮ (engineering flame: un-instrumented state is structurally unreliable)
specialized to budgets: the un-instrumented budget is not merely unreliable, it
is *biased* — drift only ever accumulates toward the limit, so the prior should
be that it is near or past the comfort line by the time anyone looks.

## Corollary: budget the *growing* part, and distinguish re-scoping from softening

Rule 3 forbids softening a threshold to make a finding disappear. But a breach can
also mean the metric was mis-specified — and the two look identical from inside the
moment, because both end with "I changed the number and now it passes." The
discriminator is **what** the gauge measures, not **how big** the number is:

- **Softening (the failure mode):** the measured quantity was right, the limit was
  raised so the current value fits. The corrective action the cap existed to force
  is now not taken.
- **Re-scoping (legitimate):** the gauge was charging *fixed overhead* against a
  budget meant to govern the *growing* part, so it forced the wrong corrective. Fix
  by measuring the growing component separately; the corrective the cap exists to
  force is now actually reachable.

Test: after the change, does the cap still fire on the thing it was built to catch?
If accretion in the governed component would still breach it, the metric was
re-scoped. If nothing can breach it anymore, it was softened.

Exhibit (2026-07-24, agent memory index): a 10 KB cap on `MEMORY.md` breached on
authoring day. It charged the file's fixed maintenance-discipline section (~3.5 KB,
which does not grow with entries) against the entry budget — so the only way to pass
was squeezing entry prose, when the corrective the cap existed to force was *merging
redundant entries*. Split into an 8 KB entry budget plus a 12 KB total ceiling; entry
accretion still breaches it, which is the point. `context/praxis.md` §0 records making
and correcting this same error independently, on its own cap. **Two independent
instances on agent-authored caps suggests the error is structural, not incidental** —
when an agent sets a round-number cap on a file it also authors, the file's fixed
scaffolding is the thing most likely to go unbudgeted.

Corollary to the corollary: an author-set cap is worth setting *because* it fires on
its author. The 10 KB cap failing immediately was the gauge working, not the gauge
being wrong.

## Corollary: state the parts, derive the whole

Splitting a budget into a fixed part and a growing part fixes the mis-specification
above — and then quietly reintroduces it one level up, if the *total* is also stated
as its own number. A stated total is a third independent constraint over two
components that already sum. The fixed part grows on its own (documentation accretes,
scaffolding gains a section), and every byte it gains spends headroom the total had
already promised the growing part. Eventually the growing part sitting exactly at its
own stated cap breaches the total: the two limits cannot both be satisfied, so the
total is silently the binding constraint while the *stated* policy names the part.
That is precisely the error the split was made to remove.

Same exhibit, continued. The 2026-07-24 split (entries budgeted separately, plus a
total ceiling) recurred as the same contradiction twice more, and by 2026-08-03 the
arithmetic was flatly impossible — §0 overhead 4,217 B plus a 10,240 B entry cap
summed to 14,457 B against a 14,336 B ceiling, a 121 B shortfall — with the store
refusing admissions that cleared its own filter. Ruling: **`total = §0 cap + §1 cap`,
derived and never independently stated**, with §0 given its own enforced ceiling.
Three numbers become two independent and one computed, and the contradiction cannot
recur by construction rather than by vigilance.

Two riders, both learned the hard way:

- **Every component needs its own gauge, not just the whole.** An uncapped component
  grows until it breaks the total, and the breach then surfaces on the wrong axis —
  the message says "tighten the whole" when one specific part is over.
- **A remedy must act on the binding constraint, and check which one that is.** The
  same store's prescribed remedy at a breach was *merge entries*. But merging frees
  one title and one link (~100 B) because every rider must survive it, so it acts on
  entry count — which had 25% headroom while bytes had 0.04%. Three cycles of
  correctly following the discipline never touched the constraint that was binding.
  An ISDA pass measured it: 96.5% of entries fired, so there was no bloat for merging
  to find. *Optimizing the constraint that is not binding* is a distinct failure from
  softening a cap, and it looks like diligence while it happens.

Related: [[../../architecture/patterns/agent-authored-disciplines-should-be-structural-not-vigilance-dependent]]
(same shape one level up — what only vigilance keeps true is already drifting);
the decision this exhibit opened:
;
and — the gauge
named in this article (`cargo xtask symbols`) is what let the switch from `dylib`
to `cdylib` be measured (62,525 → 4 exports) instead of asserted.
