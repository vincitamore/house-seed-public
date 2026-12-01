# Native-crash forensics — the OpenTUI Zig renderer (vitrum TUI)

Offloaded from `SKILL.md §5.3` (progressive disclosure): the operational runbook for debugging a native segfault in the Vitrum TUI. The `SKILL.md` body keeps the one-paragraph fact + the three re-render mitigation patterns; this file is the how-to for a live crash; the full discovery narrative + dumps live in the investigation articles cited at the end.

A native crash in OpenTUI's Zig core bypasses Bun's JS handlers (no `uncaughtException`), so a JS try/catch can never see it. Debug it through the three surfaces below, in order of narrowing power. Surfaces 1 and 2 work on any OS; surface 3 and the self-built dll are Windows-specific (on macOS a native crash shows as a signal exit, and the system crash reporter's log takes the minidump's place).

## 1 · `~/.vitrum/tui-debug.log` — always-on breadcrumbs

Synchronous breadcrumbs (`dlog`, `tickRender`). Each line is flushed before the next op, so **the LAST line is what the TUI was doing when it died.** Key brackets:

- `docview read <path>` (before a doc renders) → `docview shown <path> kind=md/code/plain` (after it commits). **A `read X` with no following `shown X` = the native render of X crashed** — inspect that file (long lines? pathological tables?).
- Forge adds `forge expand/loaded/detail -> …`.
- `render <area> N/s` + a `RENDER-BURST` flag surface runaway re-render loops (a prime crash cause).

## 2 · `~/.vitrum/tui-crash.log` — captured stderr + exit code

The `dash` launcher redirects the TUI's **stderr** here (the alt-screen reset would otherwise eat it). Bun's own crash handler prints a stack trace + a symbolicated remap URL to stderr on a native fault; the launcher also records the **exit code** (a huge code like `3221225477` = Windows access violation = a native crash).

## 3 · Full minidump — procdump attached FIRST-CHANCE

**WER LocalDumps does NOT work for `bun.exe`** (live-exhibited): Bun's in-process panic handler catches the AV and exits before Windows Error Reporting sees an unhandled exception, so a LocalDumps registry key never fires and no documented env var disables Bun's handler. The working instrument is **procdump attached first-chance** so the debugger intercepts the AV before the in-process handler:

```
~/.vitrum/tools/procdump64.exe -ma -e 1 -f C0000005 <bun pid>
```

Find the TUI pid via `Get-CimInstance Win32_Process -Filter "Name='bun.exe'"` filtered on the `tui/index.tsx` command line. Caveat: JSC can throw benign first-chance AVs (guard pages) — if a false dump fires immediately on attach, tighten the filter and retry. Analyze the `.dmp` with WinDbg/cdb `!analyze -v` (no OpenTUI PDB ships, but instruction context + the faulted object neighborhood are recoverable; the self-built PDB below matches the patched dll).

## The in-tree patch — what is fixed and how

The OpenTUI 0.4.2 native use-after-free is patched IN-TREE (pnpm `patchedDependencies` → `instruments/vitrum/patches/@opentui__core@0.4.2.patch`). Two JS rounds plus a self-built native dll, and the residual mechanism relocated to Bun:

- **Round 1**: `TextBufferRenderable.destroy()` super-first reorder + the PR-#882 lifecycle guard.
- **Round 2 (the real JS fix)**: `closeMeasureCallback`/`closeDirtiedCallback` null the callbacks WITHOUT calling `.close()` (`index-x7n320jr.js`). Closing frees the Bun JSCallback trampoline slot, whose ADDRESS Bun reuses for a new node while stale native yoga `CallbackContext`s still hold the raw pointer → EXECUTE-after-free during layout (slot-reuse ABA, dump-proven — same freed address in three contexts). Leaking the thunks (single-digit MB/session) is the safe trade; the proper fix is upstream/native.
- **Round 3 — load-proof BEACON**: the patched bundle writes `beacon opentui-core PATCHED bundle loaded` to `tui-debug.log` at import. Absence when diagnosing a crash = the process was NOT running the patched code (comments are transpiler-stripped, so only an executable beacon proves load).
- **Self-built `opentui.dll`** (v0.4.2 + deferred-frees-during-walk + contexts-never-destroyed fixes in `yoga.zig`, deployed over the store prebuilt): real hazards closed, but a full-PDB procdump dump RELOCATED the residual fault to **Bun** — an intact JSCallback trampoline whose heap-backed page had lost executability (Bun's TinyCC trampolines live in segment-heap memory; sub-page RX protection churn — new-trampoline compilation the prime suspect — flips live neighbors RW). Nothing OpenTUI-side dangles.
- **Guard (v4, shipped + tripped live)**: `internalMeasureFunc`/`internalDirtiedFunc` `VirtualQuery` the trampoline page before calling; a dead trampoline is skipped with a `[opentui-guard]` note (+ prot/allocBase/regionSize) in `tui-crash.log` and the node's **cached last measure size replayed** (v3's NaN-return made Yoga spam "invalid dimension" to stdout, corrupting the screen). A `[opentui-guard]` line = the mechanism fired non-fatally (expected rare; each is upstream-exhibit material — a live trip caught six distinct dead trampolines in one event across ~28 pages = range-wide Bun allocator deprotection).

## Two maintenance gotchas (these are also flagged inline in SKILL.md §5.3)

- **On a Windows seat running the self-built dll, any `pnpm install` in `instruments/vitrum` may restore the prebuilt dll** — re-run the dll's deploy script after installs, then re-verify the beacon + drive the graph.
- **On any `@opentui` version bump the patch MUST be revisited** — pnpm refuses to apply a patch across versions; check whether the new version fixes the slot lifecycle before dropping either half.

## Locations

- The JS patch ships in this tree: `instruments/vitrum/patches/@opentui__core@0.4.2.patch`.
- The self-built dll, its redeploy script (`patches/opentui-dll-native-fix*`) and the Bun-trampoline repro were built on a Windows seat from a local clone of the opentui repository at v0.4.2 and are not in this tree; a Windows seat that needs them rebuilds from that tag with the `yoga.zig` fixes above. cdb needs the patched PDB copied to `opentui.pdb` to match.

## Evidence (the discovery narrative + dumps)



