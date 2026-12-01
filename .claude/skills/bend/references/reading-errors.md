# Reading the checker

## TWO SHAPES

Checker errors carry the goal:

```
Error:
- expected : {1n+Nat.add(p, 0n) == 1n+p : Nat}
- observed : ?goal
Context:
- p : Nat
Location: add_zero
11 |     case 1n+p:
12>|       ?goal
```

`expected` is the goal or required type, `observed` what was written or inferred, `Context`
the live binders with types, `Location` the def and a three-line window. A rule violation
has no pair and reads `- message : …`; the message text is the rule and names its own
workaround. Exit 1.

Parser errors use the same envelope with tokens in the fields, and the window points where
the parser gave up, often one to three lines above the fault (a destructuring bind in a `do`
block reports at the previous statement).

## THE TABLE

| Text | Cause | Fix |
|---|---|---|
| `a parameter or field scrutinee (a match cannot scrutinize a computed value: give it its own def)` | `match f(x):`, or a destructuring let `(a, b) = f(x)` anywhere | pass the value to a helper def and match its parameter; in proofs, pass the computed Bool `c` beside `{==} : {c == expr}` and match `c` |
| `match scrutinees in binder order (this variable is unbound, consumed, or out of order: reorder the match)` | a nested match on a parameter earlier in the telescope than the outer scrutinee | reorder parameters, or use one multi-scrutinee `match a b:` |
| `a decreasing self-call (arguments are read left to right: each passed unchanged until one shrinks)` | the shrinking argument is not the first changed one | put the shrinking parameter first; folds are `f(xs, acc)`; counters are `Nat` with `1n+p` |
| `X (consumed more than once)` | an affine value used twice; both arms of `Bool.pick` count; two continuation lambdas both count | `+x` if the type is `Data`; otherwise split inside `match` arms (exclusive) or thread the value; `Array.clone` for arrays |
| `expected : Data` after adding `+` | the type is `Type`-kinded (function, array, handle) | cannot be made reusable; restructure |
| `expected : a defined name / observed : foo` | (a) `foo` is declared below the caller; (b) mutual recursion; (c) `p.x` field access; (d) a `do` bind without `: T`; (e) an unqualified imported name (`Ev` for `M.Ev`); (f) a typo | check in that order; the error distinguishes none of them |
| `expected : an annotated term (cannot infer)` | a let of a literal, lambda or bare constructor | `x = {3 : U32}`; `f = {x => … : A -> B}` |
| `expected : Nat / observed : U32` | `a + b` without `: T` resolves to `Nat` | `(a + b : U32)` |
| `expected : ')' / observed : '>'` | a `>`-headed operator glued to its left operand (`a>b`, `a>>1n`) is read as a closing type bracket | space every operator |
| `expected : '=' / observed : ':'` at an `if` | there is no `if` | `match b:` on `True{}` / `False{}` |
| `expected : a pattern (a binder or a constructor)` inside `do` | destructuring binds do not exist in `do` blocks | bind `x : T <- e` then call a helper that destructures its parameter |
| `expected : 'def', 'type' or 'law' / observed : 'w'` | `where` clauses do not exist on defs | — |
| `expected : <T at &1> / observed : <T at &2>` | the Base quantity gap | hand-write the helper at `Data` |
| `expected : -n / observed : n` | an erased binder used live | erased values appear only in types and proofs |
| `a filled definition (an unfilled law is a dead claim: live code cannot use it)` | live code calls a `law` with no `def` | fill it; only Base's unfilled laws are native |
| `Error: N TODOs found.` | a `?TODO` hole **or** an open law with no def; the message does not distinguish | fill; the countdown is the progress bar |
| `N terms annotated as unsafe. …` at exit 0 | an `@unsafe` def anywhere in the closure | the gate is red; find it with grep |
| `bend: a Nat past the largest immediate 2^48-1` | runtime abort, JS or native | a `Nat` counter overflowed; not a type error |

## `?name`

Replace any proof step with `?g` and run: the checker prints the refined goal and the
context, including the normal forms you cannot guess (`Nat.is_le(a, b)` unfolds to
`Cmp.is_le(Nat.cmp(a, b))`, `&&` to `Bool.and`). The printed `expected` line is the motive:
copy it and replace the rewritten subterm with `_`. `?name` halts at the first hole, so park
every unfinished law on `?TODO` (which checks at any goal) and open one `?g` at a time.

## THE TEST CORPUS IS THE SPEC

`tests/<ns>/*.bend` end in `#|` lines holding the expected stdout verbatim, error text
included, and each header comment says why the rule exists. `tests/halt/` (35 files) is the
complete termination spec; `tests/check/` and `tests/parse/` hold the error surface;
`tests/proof/` is a kit catalogue (equality, discrimination motives, existentials, the four
rewrite shapes, the computed-match workarounds, `no_funext_000` for the absence of function
extensionality).
