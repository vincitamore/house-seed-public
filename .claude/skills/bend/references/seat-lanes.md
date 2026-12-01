# Lanes per seat

Measured on the Windows primary 2026-09-17 (Bend 2.0.4, bun 1.3.14 native, WSL Ubuntu-22.04
with bun 1.4.2 + LLVM 19.1.7 user-space). Re-measure a row when its seat or the upstream
version changes; the other seats are inferred from the toolchain requirements until run.

## WHAT RUNS WHERE

| Lane | Windows primary, native | Windows primary, WSL | Mac / NixOS / Deck |
|---|---|---|---|
| check, prove, normalize a pure `main`, `bend base`, `bend guide` | yes (`bun projects/bend-src/bend2/main.ts <file>`) | yes | yes (bun) |
| `.bend` module from JS — bun `preload`, Node `--import` | yes (forward-slash paths; the loader as a `file://` URL under Node) | yes | yes |
| `main : IO(_)` on the JS lane; `-o x.js` | only from cwd `bend2/`; otherwise `ENOENT …\effs` | yes | yes |
| `-o x.c` | only from cwd `bend2/` | yes | yes |
| `-o bin` (native, CPU threads) | no (POSIX runtime) | yes, clang 19.1.7 at `~/.local/llvm/bin` | yes with clang 14+ |
| `!` on a GPU | no | hand build only (see GPU): correct, slower than the 32-thread CPU | Mac: Metal with clang 19+ / Apple clang 17 (unmeasured) |
| `bend page.html -o dist` | untested | untested | bun |

## THE WSL SEAT

```
export PATH=$HOME/.local/llvm/bin:$HOME/.bun/bin:$PATH
cd /mnt/c/<path-to-house>/projects/bend-src
bun bend2/main.ts <file.bend> [-o out]
```

Installed without sudo (the box has no unzip and `sudo -n` fails): bun from the release zip
via `python3 -m zipfile -e`; LLVM from the 19.1.7 release tarball into `~/.local/llvm`.
Preconditions that held: libc headers (`/usr/include/stdio.h`) and `xz`. A fresh WSL image
missing either needs `sudo apt install libc6-dev xz-utils`.

## MEASURED THROUGHPUT ON THE PRIMARY (Ryzen 9 7950X, 16C/32T)

| bench | native compile | `--threads 1` | `--threads 16` | default (32) | C twin | JS lane |
|---|---|---|---|---|---|---|
| nbody | 1.25 s | 5.04 s | 0.35 s | 0.26 s | 5.31 s | 101 s |
| bfs | 1.02 s | 4.04 s | 0.32 s | 0.25 s | 3.58 s | 348 s |

Checker benches natively on Windows: `defs_12800` 0.66 s, `generics_3200` 0.84 s,
`proofs_3200` 1.69 s, `trees_400` 1.15 s, `compute_1600` 1.05 s — about 2× the author's
M4 Max pins, same shape. Lean was not timed on this seat (not installed).

The JS lane is a check/prove/import lane; on compute it is 20–90× slower than one native
core. Speed claims are made from `-o bin`, never from `bun bend2/main.ts`.

## GPU

Measured 2026-09-17 on the Windows primary's WSL2 (RTX 3060, sm_86, driver 596.49 / CUDA 13.2).

The Windows CUDA 13.2 toolkit (`C:\Program Files\NVIDIA GPU Computing Toolkit\CUDA\v13.2`)
does not serve Bend: the native runtime is POSIX-only. Inside WSL2 the driver library is at
`/usr/lib/wsl/lib/libcuda.so.1`; the Linux toolkit pieces Bend links (`cuda.h`, `nvrtc.h`,
`libnvrtc`) were installed user-space from the NVIDIA redist tarballs (~62 MB, no sudo):

```
B=https://developer.download.nvidia.com/compute/cuda/redist
for c in cuda_nvrtc cuda_cudart cuda_cccl; do
  curl -fsSL -o $c.tar.xz $B/$c/linux-x86_64/$c-linux-x86_64-13.2.86-archive.tar.xz
  tar -xJf $c.tar.xz && cp -r $c-linux-x86_64-13.2.86-archive/{include,lib} ~/.local/cuda/
done
export LD_LIBRARY_PATH=$HOME/.local/cuda/lib:/usr/lib/wsl/lib
```

Two things stand between that and `bend main.bend -o bin` on the GPU:

1. `cli_build` looks for `/usr/local/cuda/include/nvrtc.h` (hardcoded) and otherwise builds
   CPU-only. Bypass by emitting the C and building by hand:
   ```
   bun bend2/main.ts main.bend -o out.c
   clang -std=c11 -O3 -DBEND_CUDA=1 -I$HOME/.local/cuda/include \
     -L$HOME/.local/cuda/lib -L/usr/lib/wsl/lib out.c -lpthread -lm -lcuda -lnvrtc -o out
   ./out --gpu-build     # writes out.gpu beside the binary
   ```
2. `gpu_probe` in the emitted runtime requires `CU_DEVICE_ATTRIBUTE_CONCURRENT_MANAGED_ACCESS`
   and WSL2 reports 0 for it (managed memory is supported, concurrent CPU/GPU access is not).
   With the stock check the binary says `--gpu on, but this binary found no GPU device`. The
   runtime never computes on CPU and GPU at the same time, so relaxing that one condition in
   the emitted C (`sed -i 's/return managed != 0/return true \&\& (managed >= 0)/' out.c`,
   never in the repo) produces correct results: pure_par_sum, nbody, mandelbrot and gameoflife
   all match their pinned checksums.

What it costs: managed-span setup scales at roughly 0.75 s of `sys` per GB on WSL2, and the
smallest span the runtime accepts is 512 MB (256 MB: "the GPU span is under the rings,
stacks and a page per lane"). The default span is the whole card (12 GB, ~10 s).

| bench | GPU `--gpu 512MB` | GPU `--gpu 1GB` | CPU 32 threads | CPU 1 thread | M4 Max pin (GPU) |
|---|---|---|---|---|---|
| nbody | 0.487 s | 0.783 s | 0.209 s | 5.04 s | 0.059 s |
| mandelbrot | 0.573 s | 0.874 s | 0.218 s | 4.22 s | 0.057 s |
| gameoflife | 0.503 s | 0.796 s | 0.541 s | 8.65 s | 0.063 s |

So on this seat the GPU lane is correct, reachable only by a hand build with a relaxed probe,
and never faster than the 32-thread CPU: the WSL2 managed-memory tax (~0.37 s at 512 MB) is
larger than the kernels. A native Linux seat with concurrent managed access (the NixOS seats,
if given the card) is where `!` would pay; unmeasured.
