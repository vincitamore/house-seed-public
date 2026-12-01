# Base and the value model

`bend2/base.bend` at 2.0.10: 374 defs, 72 laws, 22 type declarations (2.0.4 had 373 defs). `bend base <Name>`
prints any namespace; this file is the map, not the text.

## PRIMITIVES

| Type | Declared as | At runtime | Notes |
|---|---|---|---|
| `Nat` | `Zero{} / Succ{pred}` (base.bend:28) | machine word | `1n+p` pattern hands back the predecessor; **aborts past 2^48-1** (runtime, not checked) |
| `U32` | `U32{data: Word(32n)}` (:54) | 32-bit word | unsigned only; subtraction wraps silently (`(3 - 5 : U32)` = 4294967294) |
| `F32` | `F32{data: Word(32n)}` (:57) | 32-bit float | **34 native postulates, nothing provable**; no `F32.cmp` |
| `Char` | `Chr{code: U32}` (:60) | boxed U32 | |
| `String` | `SNil{} / SCon{head, tail}` (:63) | linked list | O(n) everything; the slowest lane (lexer bench 2.07× C) |
| `List<a, A>` | `Nil{} / Con{head, tail}` (:40) | cons list | kind = element kind; `List<A>` is `List<&1, A>` |
| `Array<-T: Type>` | `ALeaf / ANode` (:67) | perfect binary tree | **`Type`, single owner**; 2^d slots; **index wraps** (`i & (n-1)`, :2231) |
| `Map<a, -V>` | radix trie on key bits (:81) | | **String keys only** |
| `Sigma` / `A & B` / `(a, b)` | `Tuple{fst, snd: B(fst)}` (:25) | | dependent pair |
| `Either`, `Maybe`, `Result`, `Bool`, `Cmp`, `Unit`, `Empty` | :7-38 | | |
| `File`, `Socket`, `Listener`, `Window`, `Audio` | bodiless `law X: Type` (:91-105) | opaque handle | affine, unforgeable |
| `Chan<-A>` | `law Chan: … Data` (:107) | | copyable: each computation holds a copy |
| `IO<-A>` | `law IO: … Type` (:120) | | a continuation over `IO.OP` |

No `U64`, `I64`, `F64`. No records with field access (`p.x` is a parse error); use `match`
or a destructuring let on a parameter.

## THE SURFACE BY NAMESPACE

| Namespace | Defs | Has | Lacks |
|---|---:|---|---|
| `Map` | 52 | `new set get has del keys values size to_list from_list union pop` | non-String keys, `map`, fold, merge-with, ordered iteration |
| `U32` | 45 | `inc add sub mul not and or xor shl shr cmp is_eq..is_ge is_zero is_even to_nat from_nat divmod div mod min max clamp pow show read` | `sqrt`, anything signed |
| `String` | 40 | `append cmp eq length is_empty reverse starts_with ends_with contains take drop get to_list from_list concat join split lines repeat to_upper to_lower trim*` | `replace`, `index_of`, padding, formatting, range slicing; `split` takes one `Char` |
| `List` | 37 | `map length append concat reverse is_empty head tail last get set take drop zip range replicate filter foldl foldr any all find contains sort for_each show` | `unzip flat_map enumerate partition dedup group_by sum zip_with split_at chunk` |
| `Nat` | 29 | `add sub mul divmod cmp is_lt..is_ge min max div mod pow show read double` | bit ops (U32 only) |
| `Array` | 20 | `new get set swap clone size to_list map` | fold, slice, sort, concat, resize |
| `IO` | 16 | `pure bind print write print_err get_env die pass try spawn sleep now fork join` | |
| `Char` | 12 | `cmp to_u32 from_u32 is_eq is_digit is_upper is_lower is_alpha is_space to_upper to_lower show` | |
| `F32` | 10 defs + 30 postulate laws | `min max clamp lerp square hypot round pi from_nat to_nat` | proofs |
| `Bool` | 9 | `not and or xor cmp full_add pick to_u32 show` | (`pick` is strict in both arms) |
| `Maybe` / `Result` | 8 / 6 | `pure bind default is_* map` | `Result.show`, `map_err` |
| `Set` | 8 | String-keyed, over `Map` | |
| `Equal` | 3 | `cong sym trans` | everything else (`T(b)` reflection, `and_split`, discrimination motives) — see `kit.bend` |
| `App` / `Image` / `Window` / `Audio` | 9 / 4 / 4 / 3 | the pure-graphics app loop | |
| `TCP` / `UDP` / `File` / `Chan` / `Socket` / `Listener` | 5 / 4 / 5 / 4 / 1 / 1 | the effect surface | TLS, HTTP, DNS, JSON, regex (JSON is on upstream's do-not-add list, `tests/base/json.bend`) |

## QUANTITY COMPOSITION GAP

Base does not compose on quantities. `List.sort` returns `List<&2, A>`, `List.map` takes
`List<&1, A>`, `String.join` takes `List<&2, String>`: `sort → map → join` cannot be written
from Base alone (`expected : List<&1, U32> / observed : List<&2, U32>`). Hand-write the
`Data`-quantity `map` you need (seven lines). `List.length` and `List.show` are
quantity-polymorphic; `List.map`, `List.filter`, `Array.map` are not.

## HIGHER-ORDER CODE

Closures are affine (called at most once, even when everything captured is `Data`). The
only freely reusable abstraction is a template parameter `~f`, substituted as syntax at
compile time; `List.map`, `List.filter`, `List.sort`, `Array.map` are all templates. A
template argument must be closed (top-level defs only, no caller locals) and a template
may call only templates declared above it.

## FOREIGN EFFECTS

A def whose body is two imports is a host function (`base.bend:174-176`):

```
def IO.print(text: String) -> IO(Unit):
  import "./effs/print.c"
  import "./effs/print.js"
```

Host name = the def name lowercased, dots to underscores (`TCP.recv` → `tcp_recv`). C twin:
`Term <eff>_run(Env e, Term* f, IoWork* w)` registered by a constructor-attribute
`io_eff(CID_<NAME>, <eff>_run, need)`; JS twin: `function <eff>(...liveArgs, k)` plus an
optional `<eff>_need`. Both twins are required at emit. Everything through this door is
outside the proofs. HTTP is already TCP-in-Bend (`demos/io_http_fetch`, no DNS); keep JSON
and HTTP on the host side of a `.bend`-module boundary rather than adding effects.
