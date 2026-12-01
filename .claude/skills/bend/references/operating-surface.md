# Bend operating surface

Every verb, flag, variable and file the toolchain touches. Cites are into `projects/bend-src`
at 2.0.10 (first written at 2.0.4; the `--help` text re-measured at 2.0.10 gained `bend update`). Verify against `bun bend2/main.ts --help` after any upstream pull.

## THE CLI (`bend2/main.ts` HELP :34-47, parser :84-160)

Invoked as `bun projects/bend-src/bend2/main.ts <args>` from the pinned clone. There is no
installed `bend` binary on any house seat and the installer is never run.

| Invocation | Effect |
|---|---|
| `--version` | `bend 2.0.10` |
| `--help` / `-h` | the HELP text |
| `guide` | prints `guide/GUIDE.md` |
| `base` | prints `bend2/base.bend` |
| `base --types` | type declarations and kind-valued laws only |
| `base <Name>` | the blocks declaring `<Name>` and every `<Name>.x` under it (`base Map`) |
| `<file.bend>` | load + check the import closure; then: no `main` → report; `main : IO(_)` → run on the JS lane; pure `main` → normalize with the checker and print |
| `<file.bend> -o <out>` | repeatable. `.c` emits C; `.js` emits JS; anything else builds a native binary via clang |
| `<file.bend> --checkup` | check + run each `import ./x.bend as M` alone (no `-o`) |
| `<file.bend> --publish` | POST the file and its imports to the hub with proof-of-work; prints the `import 0x…` line. Never used in the house |
| `<page.html> -o <dir>` | `Bun.build` a browser bundle whose JS imports `.bend` modules |

Fails: an unknown `-*`, `-o` naming a file the program reads or a directory, `--checkup`
with `-o`, `--publish` with anything.

The report on a file without a runnable `main` is one of two strings (`main.ts:394-400`),
both at **exit 0**:

```
All terms check.
N terms annotated as unsafe.
The code is well-typed, but may contain logical paradoxes.
```

With an IO `main` present the report is never printed at all (`book_run` branches to
`io_run` first, `main.ts:458`). A hole or an open law fails loudly at exit 1:
`Error: N TODOs found.`

## ENVIRONMENT VARIABLES

| Var | Read at | Role |
|---|---|---|
| `CC` | `main.ts:229` | the C compiler; else `clang` then every `clang-NN` on PATH, newest first |
| `BEND_LIB` | `bend.ts:983` | hub package cache, default `~/.bend/lib` |
| `BEND_HUB` | `bend.ts:984` | hub URL, default `https://hub.bend-lang.com`; pin to `http://127.0.0.1:1` in any gate |
| `SITE_REPO` | `gates/_lib.ts:25` | the private site repo, gates only; not read by `bend2/` |

`BEND_METAL` / `BEND_CUDA` are `-D` compile macros, not env vars. `BEND_HOME`,
`BEND_NO_TELEMETRY`, `BEND_ORIGIN` belong to the launcher in the private site repo and do
nothing here.

## NETWORK CALLS IN `bend2/`

Exactly two sites. No telemetry, ping, version check or analytics exists in the clone.

| Site | When |
|---|---|
| `bend.ts:987` `hub_get` | during an ordinary check, when any file in the closure imports `0x<hash>/…` not yet in `BEND_LIB` (SHA-256 verified) |
| `main.ts:333` | `--publish` only |

## THE BUILT BINARY (`comp.ts:3473-3479`)

| Flag | Meaning |
|---|---|
| `--threads N` | worker threads 1–128; default the CPU count (cgroup-aware) |
| `--gpu on` | run `!` calls on the GPU; if the binary has bangs and finds no device it prints `bend: --gpu on, but this binary found no GPU device` |
| `--gpu off` | never GPU |
| `--gpu 4GB` / `--gpu 512MB` | GPU on, over that span |
| `--gpu-build` | write `<bin>.gpu` and exit |

A `-o x.js` program accepts only `--help`; anything else is "unknown option (a JS program
runs one thread and no GPU)".

## BUILD REQUIREMENTS (`main.ts:213-273`)

- CPU lane: clang 14+, `-std=c11 -O3 -lpthread -lm`; `-lX11` / `-lasound` when the C
  includes those headers (Window / Audio).
- GPU lane: clang 19+ (Apple clang 17) for `#embed`; macOS `-DBEND_METAL=1` (Objective-C
  when bangs or `#import`); Linux `-DBEND_CUDA=1` only if `/usr/local/cuda/include/nvrtc.h`
  exists — the path is hardcoded, `CUDA_HOME` is not read. Without it the build is
  CPU-only and every `!` is inert, with no warning.
- The emitted C hard-includes pthread, mman, poll, socket headers with no `_WIN32` guard:
  the native lane is POSIX only.
- The runtime's `gpu_probe` also requires `CU_DEVICE_ATTRIBUTE_CONCURRENT_MANAGED_ACCESS`,
  which WSL2 reports as 0; a user-prefix toolkit plus a hand build around both checks is in
  `seat-lanes.md` § GPU.

## FILES READ

| Path | When |
|---|---|
| the entry `.bend` and every `import` | `book_load` |
| `bend2/base.bend` | every `import Base` (realpath beside `bend.ts`) |
| foreign `./x.c` / `./x.js` | at C/JS emit (`comp.ts:1166`), not at check |
| `$BEND_LIB/0x…/*` | hashed imports; fetched on a miss |
| `clang --version` | `cc_find` |
| `/usr/local/cuda/include/nvrtc.h` | decides the GPU build on Linux |
| `/proc/self/exe` | locating `<bin>.gpu` at run |

## FILES WRITTEN

| Path | When |
|---|---|
| `-o out`, `out.c`, `out.js` | `cli_emit` |
| `$TMPDIR/bend-*/<name>.c` | native `-o`, deleted after clang |
| `<bin>.gpu` | `--gpu-build`, or the first GPU launch if stale |
| `$BEND_LIB/0x…/` | hub cache |

## THE WINDOWS PATH DEFECT

`book_load` derives a module's directory with `file.slice(0, file.lastIndexOf("/") + 1)`
(`bend.ts:1022`). `BASE_BEND` is realpathed at module init (`bend.ts:982`) and comes back
with backslashes, so Base's directory is `""`, so its 68 foreign-effect paths are stored
cwd-relative (`bend.ts:2520`) and `eff_src` (`comp.ts:1166`) throws
`ENOENT lstat '<cwd>\effs'` at emit time. Consequences:

- checking, proving, normalizing a pure `main`, and the `.bend` module loader work
  natively on Windows — they never reach the emitter;
- a `main` that performs IO fails natively unless cwd is `bend2/`;
- a user file given as a backslash argv path loses its own relative imports
  (`no such file: lib.bend`) — pass forward slashes or a bare filename;
- `pkg_files` (`main.ts:352`) has the same slice.

A `path.dirname` fix is a one-liner in a file upstream asks contributors not to edit;
report it upstream rather than carrying a patch.
