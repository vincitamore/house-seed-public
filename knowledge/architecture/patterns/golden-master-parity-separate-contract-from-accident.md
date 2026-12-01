---
type: knowledge
created: 2026-07-02
updated: 2026-07-02
tags: [golden-master, parity, migration, testing, determinism, vitrum, rewrite]
---
# Golden-master parity must separate the reference's contract from its accidents

When a rewrite is gated on replaying a recorded legacy surface ("the old implementation IS the spec"), the recording captures two different things fused together: the **contract** — behavior the reference's *code* determines — and the **accident** — behavior its *process state* determines. A parity gate that doesn't separate them either fails forever on noise or gets loosened until it stops gating.

**The discriminator: does the behavior reproduce across the reference's own restarts?** Code-determined behavior does; process-determined behavior doesn't. Everything found on one migration (Vitrum legacy Rust daemon → Bun daemon, Workstream C, 2026-07-02) fell cleanly on one side or the other

**Contract — replicate even when it looks like a bug:**
- serde's all-or-nothing frontmatter deserialization (one type-mismatched field voids the whole struct → type falls back to path inference). Clients see the blindness; the rewrite must be blind identically.
- Raw-scalar text semantics (unquoted YAML timestamps served verbatim at nanosecond precision — the rewrite's parser normalized to ms-precision Dates and had to re-read raw text).
- Truncation caps, filter composition, error-body bytes, header sets.

**Accident — canonicalize, ignore, or clean before recording; never chase:**
- **Hash-order**: Rust `HashMap` iteration order is per-process random. Array order in most responses was hash-order — stable in-run (so the harness's *self*-replay never exposed it), reseeded on restart, unreproducible by any rewrite. Fix: sort-canonicalize both golden AND target before diffing (content still fully compared).
- **Tie-sliced truncations**: top-N cut through an exact-score or same-date tie makes the *membership itself* random. No canonicalization fixes a membership lottery — re-pick the probe queries to tie-safe ones, or ignore the array, documented.
- **Runtime index residue**: the reference's live state contained entries its own code would never admit (watcher bypassing the walk filter; mtime-cache serving stale fields). Recording that freezes the accident as spec. Fix: clean-restart the reference before recording (delete its cache — restart alone reuses mtime-matched entries).

Two operational corollaries. **Self-replay is a floor, not a proof** — replaying the reference against itself validates the harness plumbing but exercises zero cross-implementation variance; every accident class above passed self-replay. **The ratified-divergence list is part of the spec** — each canonicalization/ignore entry carries its evidence in-repo (why the order/membership is non-contractual), so the gate stays exact everywhere else. Implementation: `instruments/vitrum/packages/parity/` (`canon.ts`, `cases.ts` IGNORE/CANON tables, README doctrine).

Related: [[knowledge/architecture/patterns/agent-authored-disciplines-should-be-structural-not-vigilance-dependent]] (the gate is mechanical, not judgment-per-run); the regula charter (two encoders of one schema drift — the watcher's stale filter fork was the same class at the filter layer).
