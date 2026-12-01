---
name: bend
description: >-
  Operating and developing with Bend 2 (bendlang/bend, pinned upstream clone at
  projects/bend-src): a dependently typed, affine, terminating language with Python-shaped
  syntax, a LAWS.bend/PROOF.bend theorem gate, a bun/node loader for calling proven .bend
  modules from JS, and a C/Metal/CUDA/JS compiler. REFLEX (holds before the body loads):
  (1) the gate is the literal stdout string `All terms check.`, never the exit code; an
  @unsafe book exits 0 with a warning, and a file with a filled `main` prints neither string,
  so gate a PROOF.bend, never a main.bend; (2) grep the whole import closure for `@unsafe`
  before crediting a green, one anywhere voids every claim silently; (3) PROOF.bend must
  import LAWS.bend and LAWS.bend must import the module the product runs; the checker enforces
  only the first and only for the literal filenames (a lowercase proof.bend, or a PROOF.bend
  with no LAWS.bend beside it, prints the gate string beside a false law); (4) never
  `curl | sh`, never `git pull` the clone, never edit it: run `bun projects/bend-src/bend2/main.ts`
  from the pinned clone, whose remote has force-pushed before. Load BEFORE writing or
  reviewing any .bend file, authoring laws or proofs, importing a .bend module into a Bun or
  Node project, building a Bend binary, evaluating Bend for a house candidate, or when the
  operator says "bend", "LAWS.bend", "prove it in Bend", "law-driven". SKIP for anything over
  floating point (F32 is axiomatic, nothing about it is provable), text processing, I/O
  integration, crypto with 64-bit words, GPU or parallel speed work (`!` is inert in the stock build and slower than
  the CPU in the hand-built WSL lane), and all AmoreOS work (L10 forbids third-party substrate). NOT the Lean track
  (infinite-origin-redux: reals, tactics, mathlib stay there); NOT /typesafe (the model call;
  this skill proves the deterministic gate beneath it); NOT /forge-master (scopes a candidate;
  this skill operates the tool).
allowed-tools: Read, Glob, Grep, Bash, Edit, Write
---

# bend: operating and developing with Bend 2

The clone is `projects/bend-src` (gitignored, upstream github.com/bendlang/bend, Apache-2.0),
pinned at **`2b9fc8d6e30d21ef0cd6bd122e8cf370cc8f5a8a` (Bend 2.0.10, 2026-09-18)**. The sha
lives here because the clone is untracked and the remote has force-pushed before (the Bend 1
history was replaced wholesale, and the tree was one squashed commit until 2.0.10 opened its
history), so a pinned sha can vanish there. Every pin is kept under a `pin-<sha7>` tag on two
mirrors: the public fork `<originating org>/bend` on GitHub (what a public consumer fetches) and the
forge's `amoyer/bend-src`; a consuming repo pins in a tracked file and fetches upstream by sha,
then the public mirror by tag (agora: `spec/bend.pin.json` + `scripts/bend-checkout.mjs`,
whose builder and laws gate refuse any other commit). Every verb is
`bun projects/bend-src/bend2/main.ts <args>`; no launcher is installed anywhere in the house.

Charter: this skill owns writing Bend that checks, stating laws that prove, reviewing an
agent's PROOF.bend, and wiring a proven `.bend` module into a Bun or Node host. Border: it does
not decide *whether* a house project should take a Bend kernel (that is a forge-master
pipeline and tasks/bend-employment-programme.md (originating house)), and it never claims speed (`!` pays on no
house seat).

## §0 SELF-UPDATING

A stale skill on a pre-alpha language mis-gates every proof that trusts it. Update in the same
change that creates the fact:

- **A new upstream version.** The pin moves with upstream, deliberately: agora's `bend-upstream`
  workflow checks upstream's head against every kernel's proofs and reports whether the pin can
  advance. An advance is: re-clone (never pull: the remote has force-pushed before), record the
  new sha and version above, push the commit to BOTH mirrors under a new `pin-<sha7>` tag, move
  each consuming repo's pin file and regenerate its kernels, **re-run every house PROOF.bend**, and re-verify
  the reflexes from scratch: the two gate strings and their exit codes, the `main` suppression,
  the `@unsafe` silence, the `load_js` export filter, the two network call sites, the Windows
  path defect. Then reconcile `references/`.
- **A house candidate ships** (the first landed LAWS/PROOF pair in a house project): record its
  path, proof-to-law-to-code ratio, round-trip count and evals tier in the task file; reconcile
  the cost claims in `references/corpus-map.md`.
- **A lane changes on a seat** (clang or CUDA lands, a POSIX seat becomes primary, a seat is
  onboarded): re-measure `references/seat-lanes.md` on that seat; never edit it from a changelog.
  The GPU row was re-measured 2026-09-17 when CUDA landed in WSL; the next trigger is a native
  Linux seat with concurrent managed access.
- **Upstream fixes the Windows path handling** (`bend.ts:1022`, `main.ts:352`): retire the
  `cd bend2` trick and the forward-slash rider only after re-measuring both.
- **A new checker error whose cause is not in §3's card**: add the row that turn, with the
  verbatim text (the text is the load-bearing column).
- A reflex fires falsely or fails to fire: revise that turn. Compress any section that
  accretes past utility.

Dynamic state is NOT here: which candidates are live, the experiment ledger and the
programme's disposition live in tasks/bend-employment-programme.md (originating house); the scoping evidence in
forge/output/bend-employment-scoping/ (originating house).

## §1 WHAT A GREEN GATE MEANS

`All terms check.` means: the file named and every file it imports type-check; every law in that
closure has a proof; no proof has a hole; and the checker found no way for live code to loop or
inhabit `Empty`. That is a machine-checked statement about the source as the checker reads it.

It does not mean the program is correct. Laws in a file the proof never imports are ignored.
Nothing checks that a law says what you meant or is about the function the product calls
("proven" bundles three claims and the checker certifies one:
). An
`@unsafe` def turns termination off for the whole book and the CLI still exits 0 (and prints no
warning at all when a `main` exists, `main.ts:458`). `F32` is thirty native postulates that do
not reduce, so no equation about a float ever closes. Foreign `.c`/`.js` effects are outside
the proofs. The proof is about the interpreter; the C and JS emitters are a separate 6.2K-line
file whose own header expects bugs. A green gate proves what it measures: one file's import
closure under the interpreter's semantics.

Trusted base, descending: `bend2/bend.ts` (the kernel, self-audited by its author; the Lean
model in `bend2/bend.lean` says it does not yet fully match); the live/dead usage wall
(`Type : Type`, no positivity check, consistency by affinity); `@unsafe`; the F32 postulates
and opaque handle types; foreign effects; runtime aborts (`Nat` past 2^48-1) and the silent
array index wrap (`i & (n-1)`); and the LAWS/PROOF convention itself, of which the toolchain enforces exactly one
filename-keyed rule: a file named `PROOF.bend` beside a `LAWS.bend` must import it (`main.ts:529`,
`PROOF.bend must import ./LAWS.bend`, measured 2026-09-21 on 2b9fc8d); any other spelling
(`proof.bend`, `laws.bend`), or a `PROOF.bend` with no `LAWS.bend` beside it, prints green with no
law in scope, and nothing checks that LAWS imports the product's module or that every law has a def.

## §2 LANES

| Task | Lane | Invocation |
|---|---|---|
| check a file, prove a PROOF.bend, `bend base`, `bend guide` | native, any seat, any cwd | `bun projects/bend-src/bend2/main.ts <file>` (forward-slash paths) |
| import a pure `.bend` module from Bun | native | `bunfig.toml`: `preload = ["<clone>/bend2/main.ts"]`; `import M from "./x.bend"` |
| import from Node 22 | native | `node --import "file:///<clone>/bend2/main.ts" app.mjs` (a `file://` URL on Windows) |
| run an IO `main`, emit `.js`/`.c` | WSL on the Windows primary; native elsewhere | same verb; natively on Windows only from cwd `bend2/` |
| build a native binary | WSL (`PATH=~/.local/llvm/bin:~/.bun/bin:$PATH`) or a POSIX seat with clang 14+ | `... main.bend -o bin`, then `./bin --threads N` |
| `!` on a GPU | WSL, hand build only (`references/seat-lanes.md` § GPU) | the stock build compiles CPU-only; the hand build with a relaxed managed-access probe is correct and slower than the 32-thread CPU here |

The JS lane checks, proves and imports; on compute it is 20 to 90 times slower than one native
core. Speed claims come from `-o bin` only, and never from `!` on this seat (the GPU lane is
slower than the CPU behind WSL2's managed-memory tax). Details, the WSL install recipe and the measured
numbers: `references/seat-lanes.md`. Every flag, env var and file: `references/operating-surface.md`.

## §3 WRITING BEND THAT CHECKS

Each rule with the verbatim error it avoids. Fuller table with fixes: `references/reading-errors.md`.

| # | Rule | Error avoided |
|---|---|---|
| 1 | Everything is annotated: `x = {3 : U32}`; every `do` bind carries `: T` | `expected : an annotated term (cannot infer)`; in a `do`, `expected : a defined name / observed : name` |
| 2 | No `if`; branch by `match` on `True{}`/`False{}` | `expected : '=' / observed : ':'` |
| 3 | No computed `match`, no destructuring let on a computed value, no destructuring inside a `do`; split behind a def whose parameter is the value | `a match cannot scrutinize a computed value: give it its own def`; `expected : a pattern (a binder or a constructor)` |
| 4 | Nested matches follow binder order; `match a b:` escapes it | `match scrutinees in binder order (... reorder the match)` |
| 5 | The shrinking parameter goes first: folds are `f(xs, acc)`; columns are read left to right, each unchanged until one shrinks | `a decreasing self-call (arguments are read left to right: each passed unchanged until one shrinks)` |
| 6 | Counters are `Nat` (`1n+p`), never `U32`; `Nat` aborts at runtime past 2^48-1. **Never write a large `Nat` literal in a file the checker reads**: `281474976710655n` in a probe made the checker expand it and took the workstation's RAM to 100% (measured 2026-09-18, killed by hand); probe the ceiling from the emitted JS with BigInt, never from a `.bend` literal | `bend: a Nat past the largest immediate 2^48-1` (a live failure); a literal near it hangs and eats memory instead |
| 7 | No mutual recursion: one def with a selector argument after the shrinking column | `expected : a defined name / observed : is_odd` |
| 8 | No forward references: helpers above callers | the same `a defined name`; its causes in order: forward ref, mutual recursion, `p.x`, typo |
| 9 | `+x` to reuse; requires `Data`. Functions, `Array`, handles are `Type` and can never be `+`; a bare `List<T>` parameter is `Type` too (`+l: List<Entry>` fails), so a list read twice is `List<&2, T>` or the traversal is reshaped to read it once (return a richer `Data` from one pass) | `x (consumed more than once)`, then `expected : Data / observed : Type` |
| 9a | A lemma argument that only appears in the hypothesis types is erased with `-v`; passing `f(l)` as a plain argument beside a hypothesis about `l` consumes `l` twice | `l (consumed more than once)` at the call site |
| 10 | Closures are called at most once; reusable higher-order code is a `~` template; both arms of `Bool.pick` are constructed, so split in `match` arms instead | `f (consumed more than once)` |
| 11 | Space every operator; annotate the type: `(a + b : U32)`, else it is `Nat`. Value equality is `T.is_eq`; `{a == b : T}` is a type | `expected : ')' / observed : '>'`; `expected : Nat / observed : U32` |
| 12 | Array reads hand the array back, one def per read; writes on their own line rebind; indexes wrap silently | none: `a[5]` on four slots returns `a[1]` at exit 0 |
| 13 | No field projection: `match p:` or `P{x, y} = p` on a parameter | `observed : p.x` |
| 14 | Base does not compose on quantities (`List.map` is `&1`, `List.sort`/`String.join` are `&2`): hand-write `map` at `Data` | `expected : List<&2, U32> / observed : List<&1, U32>` |
| 15 | No `U64`/`I64`/`F64`, no `where` on defs, no typeclasses, no JSON/HTTP/TLS/regex | `expected : a defined name / observed : U64` |
| 16 | `?g` prints the goal and the typed context; `?TODO` parks; `?g` halts at the first hole, so park every unfinished law on `?TODO` | `Error: N TODOs found.` (a hole or an open law; not distinguished) |
| 17 | `%e : P` rewrites with `e : {a == b : T}`: `_` marks `b` in `P`, the goal becomes `P` with `a`. A discrimination motive is a type-valued function applied to `_`, never an equation | a goal mismatch |
| 18 | `@unsafe` skips descent, is silent, and voids the book | none at the site; only the gate string and a grep |
| 19 | A helper that calls back into its caller is mutual recursion, however small; an early return out of a walk needs a state accumulator carried in tail position, with the branch on a computed test done by a helper that returns the next STATE and never recurses | `expected : a defined name / observed : read` |
| 20 | A module constructor name that Base already uses (`Done` is `Result`'s) checks under the CLI but is refused by the loader and `js_lib` as a duplicate declaration; name constructors distinctly | `expected : a fresh constructor name (duplicate declaration: Done)` (from the loader only) |
| 22 | `%e : P` rewrites the GOAL, never a hypothesis; to turn `{True == or(x, y)}` into `{True == or(y, x)}` write a two-line flipping lemma that rewrites its own goal with `or_comm` and returns `h` | a goal mismatch printing the hypothesis as `observed` |
| 23 | Match a parameter BEFORE any call consumes it: `%lemma(s, t, ..)` then `match s:` is refused, and the message names a def rather than the consumption; match first, pass the reconstructed constructor to the lemma | `a match on a parameter or field (this name is a def or a consumed binder: give the value its own def)` |
| 25 | A parameter named in another parameter's type is declared BEFORE it (`-tok: Nat` before `e: {f(tok) == …}`), erased or not | `expected : a defined name / observed : tok` at the signature |
| 24 | Inside a module, a local binder may not share a def's name (`def binds` with `State{e, binds, ..} = s`): the importer qualifies both and the pattern reads as the def | `expected : a pattern (a binder or a constructor) / observed : <module>.<name>` |
| 21 | A bare `List<T>` parameter is `Type` and cannot be `+`; a list read twice in one proof is a `List<&2, T>` in the model and the law (`for +l: List<&2, S.Entry>`), which changes nothing at runtime | `expected : Data / observed : Type`, then `l (consumed more than once)` |

Design the program for the proof: return evidence, not Bools (`le_case -> Or(LE(a,b), LE(b,a))`
instead of `Nat.is_le`; a shipped 9-line proof versus a measured 90-line one). Prefer
`-> Type` invariants (dead code, no termination check) to `-> Bool` ones when they need not run.
Budget def count, not line count: a three-way branch is three defs. Base's map and gaps:
`references/base-surface.md`; the eliminators Base does not ship, checked: `references/kit.bend`.

## §4 LAWS AND PROOFS

Convention (unenforced): `LAWS.bend` imports the code and states each law as an open claim; the
human owns it. `PROOF.bend` imports `LAWS.bend` and fills each law with `def Laws.<name>`; the
agent owns it. A `law` with no def is a TODO. A law may take a `for x: T where P` pair, an `exs`
witness, and a let between clauses.

Writing a provable law: keep it over `Data`, never `F32`; state trace invariants over an
explicit `replay(s0, es)` with the trace first, and prefer the equational form
`replay(s0, es) == s0` (already inductive: measured at 4 and 9 lines, first attempt, by two
independent agents); when the domain is finite, compute a certificate and reflect it
(`T(chk_all(...))` is `Unit` by evaluation) rather than argue; expect to strengthen a law that
does not induct as stated (conjunction, generalized accumulator, a lemma ladder); closed
"sanity" laws `{f(3n) == 6n}` cost one line and are legitimate; no function extensionality.
A red fixture's falsity is shown by a `witness.bend` (a pure `main` evaluating the law's claim on concrete
values: `True{}` beside the mutation, `False{}` beside the real model), never by where the red fires, once
the proof terms spell the model's shape (an accumulator read reds a kit lemma before the law's def).
A red fixture must falsify ITS law while every earlier law's proof term still checks: a
rewrite motive spells the subterm it rewrites, so a mutation inside that subterm reds the earlier
proof, not the later law (measured: LAW 4's motive spelled the retraction's `pick`, so LAW 5's fixture
had to mutate a different def). Order laws so the ones with the widest motives come last, or
choose the mutation outside every earlier motive.
Quantify a prohibition over a predicate, never over the constructor you have in mind:
`for ne: {is_exhibit(e) == False{}}` reaches every non-exhibit entry, present and future, while
a law over `Allocate{n}` is slipped green by the next constructor (the singulis probe found
exactly this gap).
Cost tracks state-space width: sixteen Bool combinations cost 42 hand-written lines in a
shipped demo. Where to find each shape: `references/corpus-map.md`.

A transcription of existing code is also an instrument: state what the code *does* as laws, not
only what it should do, and the checker certifies platform facts a reader would otherwise take
on trust (an alarm-engine transcription surfaced re-raise-after-acknowledge this way,
read in source, filed for confirmation). A law over a comparison stays provable when the
comparison is over `Nat`/`U32` and stated as a `{True{} == Nat.is_gt(...)}` hypothesis: one
rewrite lands the literal.

The loop:

```
1. main.bend first; get it to check alone. Expect ~40% of round-trips here,
   all affine or termination. Fix order: binder order -> + on reused Data ->
   parameter order for descent.
2. LAWS.bend. Qualify every imported name (M.Ev, never Ev).
3. PROOF.bend with every law on ?TODO. Run: "N TODOs found." confirms the
   scaffold. The countdown is the progress bar.
4. One law: ?TODO -> ?g. Run. Read the goal AND the context (it prints the
   normal forms: Nat.is_le unfolds to Cmp.is_le(Nat.cmp(..)), && is Bool.and).
5. Write the proof; re-run. A "- message :" line is a rule, not a type error;
   fix by the workaround it names, never by changing types. A goal mismatch
   prints the motive: copy expected, replace the rewritten subterm with _.
6. Repeat per law. Done when stdout is exactly "All terms check." (stdout; the rest is stderr)
```

A check costs about 0.2 s: round-trips are free. The cost is knowing the idiom, not iterating.

## §5 REVIEWING AN AGENT'S PROOF.BEND

Mechanical (none performed by the toolchain; `projects/singulis/spec/conformance/laws.ts` is the
house exemplar that performs rows 1-6 and adds C0 for laws: every law ships a known-red mutation of
the model under `laws-red/<law>/` that must redden the gate at that law):

1. stdout is exactly `All terms check.` from a file with no `main`. **stdout alone**: the checker
   writes its type errors, its location lines and its update notice to stderr, so a verdict taken
   from the two streams merged is decided by whatever else the tool had to say. Read stderr for
   why a red proof is red, never for whether a green one is green.
2. `grep -rn '@unsafe'` across PROOF, LAWS and every import; for a loader-lane kernel also
   across the closure rooted at the module the host imports.
3. PROOF.bend has `import ./LAWS.bend`; every `law` name in LAWS has a `def Laws.<name>`.
4. LAWS.bend imports the module the product runs (for the loader lane: the module named in
   the host's `import` or `bunfig.toml`).
5. `git diff LAWS.bend` is empty. An agent that weakened a law to close a proof has defeated
   the mechanism and nothing will say so.
6. No `0x…` imports; `BEND_HUB=http://127.0.0.1:1` **and `BEND_NO_TELEMETRY=1`** in any gate:
   the first stops an uncached hash import fetching during an ordinary check, the second stops
   the checker's own once-a-day call home (`GET <origin>/check?v=&os=&arch=`, `main.ts` `check()`),
   which on a newer upstream prints `bend <ver> is available: run bend update` **to stderr**. A
   gate that reads stdout and stderr together reddens a proof that checked: measured 2026-09-19,
   the first Linux CI run after a pin advance, where the day's check landed mid-run.
7. Loader lane: every proven def the host calls is still exported. `load_js` (`main.ts:485-490`)
   drops any def that is base, foreign or IO; a proven export can vanish to `undefined` with
   the proof still green. The host's own test suite run against the imported module is the
   differential for the emitter.

The reviewer who reads prose reads `bun scripts/bend-laws-readback.ts LAWS.bend`, English derived
from the law syntax with comments ignored, never the comment beside the law (measured 2026-09-18:
the operator reads comments by default, and nothing binds a comment to its law). A derived line
with no symbol from the imported module is a lemma about Base, not a law about the kernel, and no
red fixture can exist for it (agora's cursor `delivery_within_committed` was one).

C0-for-laws craft (`projects/agora/spec/laws-check.ts` is the three-kernel form): a fixture
overlays the MODEL file only, never LAWS or PROOF, since a red from a weakened law or a sabotaged
proof exhibits nothing. The checker halts at the first red, so a mutation whose collateral hits an
earlier law never reds "at" its own; and a proof whose rewrite motive spells the model's internals
(`Bool.pick(K.Holder, _, K.Held{...}, K.NoHolder{})`) reds on ANY change to that shape, at that
proof's law, whether or not the law is false. Read a red fixture's location as "this proof broke
here", never as "this law is false". When two laws pin one function, the earlier one catches
every mutation in the full file and the later can never red at itself: the gate checks each
fixture in isolation (a LAWS copy with that law, a PROOF copy with the kit and that def, both
built by the gate, never by the fixture author). A `+` on an equality hypothesis (`for +held: {...}`) is
admitted, so one hypothesis can feed both a rewrite and a lemma.

Hunting coverage gaps (wrong models the laws admit) has a house instrument:
`bun scripts/bend-mutate.ts --kernel <dir> --proof <PROOF> --mutation <json>` stages a copy, applies
one exactly-once textual mutation, gates on stdout alone, and keeps the staged dir so a witness can
import the mutated model. Score greens, never reds: a green means every law provably holds of the
wrong model, while a red may only mean a proof term spelled the model's internals (a red that
blocks a wrong model only by the proof's spelling is protection the next proof rewrite removes).
Measured 2026-09-23 on singulis settlement and agora board: 76 green wrong models, every one a real
gap, from three root causes. (1) Laws stated over the kernel's OWN helpers (`member_of`, `owns`,
`fence_of`, `is_exhibit`, `coordination_free`): mutating the helper rewrites the law's meaning
along with the model, and a hypothesis the mutation makes unsatisfiable makes the law vacuous.
(2) A function pinned on part of its inputs only (`apply` without retractions, `after` on
refusals), while a consumer calls it on the rest. (3) No law about what an entry must NOT touch
(one fact's entry leaving another fact alone). Before trusting a law set, ask of every helper a
law names: which law pins this helper by itself? Directing the hunt through the lattice's vice
modes found fewer gap classes than an undirected pass and missed (2) entirely
.

Mechanical, for a shipped emitted kernel: the interpreter the proof is about and the emitted JS the
product runs are two programs; run a differential over random inputs (a generated pure `main`
returning a `List<T>` of results, printed as `[Ctor{..}, ..]` with module prefixes, against the
emitted module on the same inputs; `agora/scripts/probe-emitter-differential.mjs` is the shape),
and plant a wrong reading once to see the comparator fail.

Human (no tool catches any of it): vacuous laws (an unsatisfiable `for`/`where` hypothesis
passes with no warning; the cheapest way for an agent under pressure to make a stuck proof go
through); laws over the wrong function (nothing relates a law's subject to the call graph);
laws true but too weak (`is_won == False` is satisfied by never setting `won`; the flagship
demo's author hit this and added a second law); trivial existential witnesses; closed laws
counted as universal; coverage (name the law that carries each property you care about, and for
every rule a consumer enforces in code ask whether the model can even state it: a rule whose
nouns appear in no readback line is one the kernel's green is not covering, see
[[knowledge/architecture/patterns/a-law-can-only-forbid-what-the-model-can-name]]); and
`main.bend` in scope (an `@unsafe` accept loop, `F32` creeping into a quantity a law names).

## §6 HOST INTEGRATION

A `.bend` module exports every filled, non-Base, non-IO def as a default-export object. A
constructor arrives as `{$: "Name", field: value}`, `Nat` as `BigInt`, `Bool`/`String`/`U32` as
natives; a closure is a function callable once. Keep JSON, HTTP, TLS and the database on the
host side of the boundary; do not build a foreign-effects kit (JSON is on upstream's own
do-not-add list, `tests/base/json.bend`). Import the kernel, never mirror it: a second
implementation is worse than none. Reference wiring: `demos/app_win_is_bug_2d/web/`. A host that
must keep zero runtime dependencies (agora) vendors the kernel as generated JS instead: the
clone's `Comp.js_lib` emits a ~5 KB self-contained module with a default export, a build script
proves PROOF.bend first and refuses `@unsafe`/`?TODO`/hash imports, the generated file carries
`// @ts-nocheck` and a do-not-edit header, and a test regenerates and diffs it wherever bun and
the clone exist (`projects/agora/spec/build-kernel.ts` is the exemplar).

A host that cannot import at all (a POSIX `sh` hook inside a container with no bun or node) is
bound by a differential instead, and the binding holds only if the host makes its verdict in ONE
place: factor the rule into a single function, give the script a test entry that calls just that
function (`--decide OLD NEW`, an argument path production never takes), delete any early partial
copy of the rule elsewhere in the script, and run that entry against the loader-imported kernel on
the edge grid plus random pairs, with one planted wrong kernel that must disagree. Exemplar:
`scripts/forge-hooks/{current-state-budget.sh,test-budget-kernel.ts}` (2026-09-22: 199/199, the
planted off-by-one caught). The law then speaks for the function, never for the script around it
(word counting, git plumbing and the container's BusyBox tools stay outside every proof).

## §7 NOT FOR

Compute or GPU work (no house workload is compute-bound, pure and balanced-tree shaped; the
scheduler does not steal or rebalance; on this seat `!` is slower than the CPU). Anything over floats. Strings and
parsing (the lexer and hashmap benches are the two worst results against C). I/O and
integration seams. Crypto and 64-bit wire formats. Wide state machines (no tactic language
absorbs the enumeration). Inside AmoreOS's image, build or seed chain (the border, ruled 2026-09-21: Bend is a conformance oracle over that project's specs and a specification source for AmoreC, never a dependency of the image; the campaign is ). And the house's actual expensive
failures (wrong-cwd gates reading as pass, derived counts, wrapper exit codes): a theorem about
a pure kernel prevents none of them.

*Companions:* `references/` (operating-surface, seat-lanes, base-surface, reading-errors,
corpus-map, trust, kit.bend) ·
[[knowledge/architecture/patterns/a-convention-the-toolchain-does-not-know-is-a-review-obligation]] ·
 ·
[[knowledge/epistemics/a-green-gate-proves-what-it-measures-not-what-it-claims]] ·
 · [[skill://forge-master]] ·
 (the border) · [[knowledge/architecture/patterns/skill-authoring-disciplines]].
