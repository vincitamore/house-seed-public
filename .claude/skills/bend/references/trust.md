# Trust, benchmarks, and the offline posture

## TRUSTED COMPUTING BASE

| # | Component | Trusted for | The project's own words |
|---|---|---|---|
| 1 | `bend2/bend.ts` (3,734 lines) | parser, theory, checker, interpreter | "99% human-designed and audited... a bit of AI slop, but it is the most robust file in the repo" (`bend.ts:1-3`) |
| 2 | the live/dead wall | the sole consistency argument (`Type : Type`, negative recursive types, no positivity check, no universes) | "the gate is the wall" (`bend.ts:204-206`) |
| 3 | `bend2/bend.lean` (20,981 lines, zero axioms, zero `sorry`, ends in `consistency_holds`) | the model of the core | "doesn't fully match the implementation (bend.ts) yet. Bugs in the implementation COULD result in inconsistencies. Independent audits are needed" (`bend.lean:4-7`); Part II proofs "were written by AI" |
| 4 | `bend2/comp.ts` (6,232 lines) | the C, Metal, CUDA and JS emitters and the runtime | "mostly written by AI's... bugs ARE expected" (`comp.ts:1-3`) |
| 5 | `F32` | 30 unfilled laws, native, non-reducing (`base.bend:1449-1606`, `bend.ts:3266`) | "F32 is axiomatic: nothing about floating point can be proven" (README) |
| 6 | `@unsafe` | opts out of descent and the Data gate | "the claims above do not cover a book that uses one" (`bend.ts:226-229`); `bend.lean:96-99` refuses any book containing one |
| 7 | foreign `.c`/`.js` (68 in Base) | every effect | outside the type theory by construction |
| 8 | runtime aborts and wraps | `Nat` past 2^48-1 fail-stops; array index `i & (n-1)` wraps silently (`base.bend:2231`) | undocumented in README and GUIDE |
| 9 | the LAWS/PROOF convention | that laws are about the shipped code | "By convention" (`GUIDE.md:313`); the CLI refuses a literal `PROOF.bend` beside a `LAWS.bend` it does not import (`main.ts:529`, measured 2026-09-21 on 2b9fc8d); every other spelling and every other half of the convention is unenforced |

Measured probes (scratch at forge/output/bend-employment-scoping/scratch/trust-boundary/ (originating house)):
a negative-datatype Curry and Hurkens are refused at the affine wall; `?TODO` fails at exit 1;
`@unsafe` proving `{0n == 1n}` is accepted at exit 0 (warning on stdout; none when a `main`
exists); a vacuous law passes silently; a PROOF.bend that never imports LAWS.bend was accepted on
2.0.4 and is refused on 2.0.10 (`PROOF.bend must import ./LAWS.bend`), while `proof.bend` in
lowercase, or a PROOF.bend with no LAWS.bend beside it, still prints `All terms check.` beside
a false law (measured 2026-09-21); 336/336 of `tests/{proof,check,stuck,halt}` match on
the interpreter lane (the C and JS lanes were not exercised).

Four of the fifteen law-bearing demos print the unsafe warning rather than the gate string
because their `main.bend` carries `@unsafe` (`io_http_server`, `io_tcp_echos`,
`app_slash_boss_3d`, `pure_hvm5_mini`). The verdict is book-wide.

## BENCHMARKS, READ AGAINST THEMSELVES

`bench/runtime/_pin_/apple_m4_max.txt` (the author's machine). Every C and TS twin is
single-threaded (zero `pthread_create`, zero `Worker`), so only the SEQ-CPU column is a
contest; the 16-core and GPU columns have no rival baseline.

SEQ-CPU over C: geomean 1.30× slower, median 1.23×, one win of sixteen (tree-matmul 0.70×),
worst hashmap 4.41× and lexer 2.07× (the two pointer-chasing/string benches). PAR-CPU over
SEQ-CPU: 7.6 to 12.1× on 16 cores. GPU loses to the 16-core CPU on 5 of 16 (lexer 5.4×
slower, queens, hashmap, symreg, tree-matmul).

Checker pins (`bench/checker/_pin_/`): generated bulk (12,800 defs, 3,200 generics, 3,200
shallow proofs, 400 trees) with idiomatic Agda/Lean/Rocq/Isabelle twins; 7 of 20 rival cells
are `>300s` timeouts; the Isabelle column is carried forward unmeasured (disclosed in the pin
header). Where every rival finishes (`trees_400`) Bend is 2.2× to 14× faster. Nothing
measures a hard proof, IO, allocation churn, unbalanced parallelism or compile time.

Reproduced on the house: see `seat-lanes.md` (nbody/bfs within ±15% of the C twins single
core; the five checker benches at about 2× the M4 Max pins, Lean twin untimed).

## OFFLINE POSTURE

- License Apache-2.0 (patent grant included).
- `bend2/` has exactly two network call sites: `hub_get` (`bend.ts:987`, during an ordinary
  check on an uncached `0x…` import, SHA-256 verified) and the `--publish` POST
  (`main.ts:333`). No telemetry, ping, version check or analytics.
- The installer and launcher (`bend-lang.com/install.sh`) live in a private sibling repo:
  they mint a stable machine id, POST `{id, ver, os, arch, cmd, exit, ms}` per run, and
  auto-update the compiler by default (`BEND_NO_TELEMETRY=1` disables both). The house never
  installs them.
- The remote is one squashed commit; the repo was transferred from HigherOrderCO and
  force-pushed over Bend 1's history (its ~20K stars are Bend 1's). Bus factor one. An upgrade
  is a fresh clone plus a re-run of every house PROOF.bend.
- Reception as of 2026-09-17: no third-party project, benchmark or production use found; the
  one informed external tracker (`bend2.dev`) notes nobody had reproduced the timings.
