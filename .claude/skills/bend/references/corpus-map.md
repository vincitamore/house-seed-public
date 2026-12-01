# The shipped corpus, mapped

Where to look in `projects/bend-src` for a working example of a shape, before writing one.

## DEMOS (`demos/`, sixteen; fifteen carry `LAWS.bend` + `PROOF.bend`)

| Demo | Laws | Shape | PROOF lines | Read it for |
|---|---:|---|---:|---|
| `io_hello_world` | 1 | closed equational | 7 | the minimal LAWS/PROOF pair |
| `io_tcp_echos` | 2 | closed equational over the pure step | 10 | claiming only the pure part of a server; `@unsafe` accept loop |
| `app_triangle_2d` | 3 | hypothesis-gated | 17 | `%hyp : …` rewriting with a `{True{} == …}` hypothesis |
| `app_ray_tracer_3d` | 2 | round-trip (get∘set) | 19 | disclaiming the F32 scene in the LAWS header |
| `io_http_server` | 2 | existential witness + injectivity | 25 | `exs`, `Equal.cong`; the destructure-behind-a-def IO rhythm |
| `io_http_fetch` | 2 | equational + witness | 37 | HTTP over TCP in Bend; a walker's state induction |
| `pure_par_sum` | 1 | fork/join = sequential loop | 41 | proving a parallel let equals its sequential form |
| `app_pong_game_2d` | 2 | idempotent last-press | 57 | the combinatorial tax: 16 Bool cases by hand (`press4`) |
| `proof_typed_eval` | 2 | GADT soundness/completeness | 59 | Ford equations, the named rewrite `%E@eq :` |
| `proof_insertion_sort` | 2 | `Sorted` relation + permutation by counts | 83 | evidence-returning compare (`le_case -> Or(...)`), the `.fin` idiom |
| `pure_par_sort` | 2 | equational over indexed trees | 102 | induction on depth |
| `app_slash_boss_3d` | 7 | invariant over ticks + closed sanity laws | 128 | closed "sanity" laws as one-line unit tests |
| `proof_numerics` | 5 | divmod: existential + bound + equation | 155 | pass-the-verdict-as-parameter (`:145`), the `BD` motive refuting `True == False` |
| `pure_hvm5_mini` | 8 | round-trip, witness, sanity | 212 | an interpreter with laws about its lexer/printer |
| `app_win_is_bug_2d` | 2 | invariant over traces | 484 | the full kit: `T(b)` reflection, a computed finite certificate (`chk_all`) and its indexing lemmas, spelled-out eliminators, dependent-pair openers, the replay engine |
| `io_rollback_netcode` | 0 | — | — | UDP netcode library + relay; no laws |

Demos whose `main.bend` carries `@unsafe` (their `bend PROOF.bend` prints the unsafe
warning, not `All terms check.`): `pure_hvm5_mini` (6), `io_tcp_echos` (2),
`io_http_server` (1), `app_slash_boss_3d` (1).

`demos/app_win_is_bug_2d/web/` is the reference for a JS front importing a `.bend` module
(`bunfig.toml` preload, `import Game from "../main.bend"`, `{$: "Name", …}` constructors,
`Nat` as BigInt).

## EVALS (`evals/`, twenty, the author's model arena)

Tier separation is auxiliary-construction burden, not law count. Each file has a
`# solution` marker: spec above, proof below. The five names sort alphabetically into
difficulty order.

| Tier | Helpers | Rewrites | Solution lines | The demand |
|---|---|---|---|---|
| `cake` | 0–1 | 0–2 | 8–25 | the recursive call is the proof |
| `easy` | 0–5 | 1–6 | 47–56 | invent one auxiliary predicate (the stated invariant rarely inducts as stated) |
| `firm` | 4–16 | 8–9 | 64–105 | strengthen the law first: conjunction, generalized accumulator, or a lemma ladder |
| `hard` | 16–37 | 10–51 | 159–287 | build an auxiliary theory; a decision procedure that exhibits a separating witness |
| `hell` | 31–107 | 6–48 | 270–747 | the technique is the contribution (parallel reduction, a 7×6 impossibility matrix) |

Some evals state a law with a *type* body — an implementation obligation ("write a function
of this type") rather than an equation. That is the mechanism for specifying code, not
only checking it.

## HOUSE PAIRS

| Pair | code / laws / proof (non-blank lines) | round-trips | tier | shape |
|---|---|---|---|---|
| `projects/singulis/spec/` (settlement ledger, 2026-09-18; extended the same day to five laws with `Assert{fact, member}` and a `Standing` read: 105 / 58 / 118, +3 round-trips, both new laws by three rewrites each) | 47 / 20 / 67 | 8 | cake/easy | two `{==}`-by-conversion laws over a parameter-matching kernel, one list induction with a `Bool.pick` split behind a def; six kit defs (`T`, `F`, two clash motives, `keep`, `unpick`) |
| `projects/agora/spec/` (native read plan, 2026-09-18) | 33 / 39 / 96 | 2 | cake/easy | four `{==}`-by-rewrite laws plus two over `Nat.min`/`Nat.cmp`: the verdict-as-parameter idiom (`min_le_r.go(c, a, b, e: {c == Nat.cmp(a, b)})`) splits on a computed comparison; `le_refl`, `le_step` by induction. Shipped as generated JS (`js_lib`) imported by the store |
| `projects/agora/spec/board.bend` (native board admission, 2026-09-18) | 74 / 100 / 40 | 2 | cake | nine laws, each one or two rewrites of a `{True/False == pred}` hypothesis into a `Bool.pick` or a `judge.owned` verdict then `{==}`; the model keeps every branch on a parameter (`judge.owned(ok, fenced, after)`) so no computed match appears in a proof |
| `projects/agora/spec/settlement.bend` (carry standing set, 2026-09-18) | 47 / 20 / 67 (the singulis pair, copied) | 0 | free | the first kernel with two consumers: the copy is byte-identical and the builder refuses drift, so the proof cost was paid once in singulis and the second host paid only its JS wiring (a newest-first `Con`/`Nil` ledger built by the fold, `standing()` per verdict) |
| a monitoring app's `laws/deviation-alarm/` (deviation alarm, 2026-09-18; not in this house) | 74 / 32 / 17 | 4 | cake | five one-step laws with the `Nat.is_gt(d, Nat.sub(limit, deadband))` comparison inside the claim; each proof is one `%hyp : {... _ ...}` rewrite then `{==}`; no kit. The comparison hypothesis is stated `{True{} == Nat.is_gt(...)}` so the rewrite lands the literal |

## TESTS (`tests/`, ~1,400 files by namespace)

Largest: `flatten` 240, `check` 201, `parse` 140, `io` 126, `compile` 101, `reg` 93,
`proof` 75, `run` 67, `halt` 35, `stuck` 25. Namespaces `rfc`, `spec`, `grade`, `cost`,
`state`, `stats`, `reg` are regression witnesses with the reason in the header comment.

Kits to lift from `tests/proof/`: `equality_kit`, `transitivity`, `function_congruence`,
`hypothetical_equality` (Equal layer); `constructor_discriminate`, `gadt_refutation`
(the `disc(_)` motive); `division_algorithm`, `nat_le_trans`, `ackermann_lower_bound`
(arithmetic); `dependent_pair`, `exists_witness`, `exists_where`, `nested_exists`;
`rewrite_explicit_motive`, `rewrite_type_family`, `context_rewrite_hypothesis`,
`context_rewrite_value` (the four `%e : P` shapes); `literal_case_wnf`, `shared_scrutinee`,
`multi_column_match`, `match_as_binding` (computed-match workarounds); `no_funext_000`.

## BENCHES (`bench/`)

`bench/runtime/<name>/` = `main.bend` + 1:1 single-threaded twins in C, TS, Lean; sixteen
compute kernels that fold a checksum. `bench/checker/<name>/` = generated bulk
(12,800 defs, 3,200 generics, 3,200 shallow proofs, 400 trees) with Agda/Lean/Rocq/Isabelle
twins. Pins under `_pin_/` are the author's M4 Max medians; `gates/perf.ts` passes at
≤1.15× the `apple_m4` pin. What the pins do not measure: IO, strings beyond `lexer`,
allocation churn, unbalanced parallelism, compile time, a hard proof.

## PAPERS AND FORMALIZATION

`paper/BendTT.pdf` (the affine dependent type theory; the usage wall replacing universes
and positivity), `paper/BendRT.pdf` (the runtime: the 128×128 cube of rings, one corpus,
no GC). Typst sources under `bend2/docs/`. `bend2/bend.lean` (~21K lines, zero axioms,
zero `sorry`, ends in `consistency_holds`) models the core and says in its header that it
does not yet fully match `bend.ts`.
