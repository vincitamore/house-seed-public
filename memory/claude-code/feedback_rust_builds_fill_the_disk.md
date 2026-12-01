# Rust build artifacts fill the disk — clean as you go, not at the end

*Why:* I cloned a large Rust workspace beside its equally large sibling, ran `cargo check --workspace`, then
several `cargo test -p …` runs. The disk went to **0.2 GB free of 930 GB**; `rustc` died with "no space on
device", and **the operator's Docker crashed** — my build took down a service unrelated to my task. Two
`target/` trees for one harness came to 54.6 GB and 26.8 GB; one `cargo check` plus a handful of `--lib`
test runs produced 26.8 GB on its own.

## The reflexes

- **Check headroom before a big build, not after it fails** (`df -h`, one cheap call). A workspace build
  is a *resource-consuming* operation like any destructive one — look before you leap.
- **Never leave two full `target/` trees for the same workspace.** Cloning a Rust repo to fork it doubles
  the build cost on disk. Clean the one you are not iterating on, immediately — it is pure cache.
- **Clean at phase boundaries, not at the end of the session.** The session may not reach the end.
- **`cargo check` over `cargo test` when only compile-validity is in question.** The test profile links
  binaries and is far larger.
- **`cargo clean` (or `cargo clean -p <pkg>`), never a hand-rolled recursive delete** of a path you
  assembled. Target one verified path.
- **The blast radius is the whole machine.** Disk exhaustion takes down containers, other builds, and
  anything mid-write. Treat "will this fill the disk" as a shared-state question.
- **Headroom is a RATE question, not a level — divide free GB by burn GB/min while writers run.** *Why:*
  second bite, with the first in context: watched 39G → 16G → 6G under two parallel builds, armed a
  threshold monitor instead of acting; the disk touched 20 MB free before the operator forced the clean.
  Under ~15 min of runway: **STOP the writers FIRST, reclaim second, investigate never** — resumable
  builders cost one resume message; a full disk is the machine. An explicit operator vigilance instruction
  moves the default from monitor-and-thresholds to act-early — a passive watch is not vigilance.
- **No probes mid-burn.** When headroom is short and writers are running, do not start measuring (du,
  find, a build probe) before the writers are stopped; every probe spends runway the stop has not secured.
- **Measure by KNOWN paths, backgrounded — never a blocking recursive `find`/`du` over a home tree.**
  *Why:* third bite: a `find ~ -name target | du` ran 5+ minutes across every `node_modules` and the
  operator cancelled it. The target dirs are enumerable; `du -sm` each in a background job with a log,
  read the log. When I already KNOW what I wrote today, `cargo clean` it first and measure afterwards — the
  measurement is for the residue, not permission to reclaim my own artifacts.

## An unlocked `cargo test` rewrites the lock and blocks the next checkout

`cargo test` without `--locked` on a head whose `Cargo.lock` lags `Cargo.toml` rewrites the lock in the
working tree; the next `git checkout <branch>` refuses ("local changes would be overwritten") and a chain
aborts mid-way. Restore the lock (`git checkout -- <path>/Cargo.lock`) before switching, or run the
unlocked discriminator in a throwaway copy. When a gate must be `--locked` and the base refuses it, the
refusal is the finding, not a reason to drop the flag.

## Falsification

Stale if builds move to a dedicated large volume, a CI box, or a centralized `CARGO_TARGET_DIR` with
automatic GC — then headroom stops being the binding constraint and this becomes a note about that
mechanism. Until then the constraint binds on every Rust project in the tree.

## On Windows

- `Get-PSDrive C` is the one-call headroom check.
- **Heavy local CPU work starts at idle priority with an affinity cap.** *Why:* three parallel x264 encodes at
  normal priority pegged all 32 threads of the operator's desktop and the machine lagged. Start any long CPU-bound
  job (encodes, bulk builds) as `start "" /low /affinity FF ...`; children inherit both. A Chocolatey `ffmpeg.exe`
  is a shim: the encoder is its CHILD process, so stopping the shim leaves the real ffmpeg running; stop by the
  child's PID, found by parent chain.
