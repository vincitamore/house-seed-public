---
type: knowledge
created: 2026-07-30
updated: 2026-07-30
tags: [bundling, esbuild, esm, node, packaging, gotcha, path-resolution, testing]
---

# A bundle collapses every module to one directory

Bundling rewrites the one fact every `import.meta.url`-derived path depends on: **where the
module is.** Fifty source files at five different depths become one file at one depth, so every
path that was computed by counting `..` now resolves somewhere else — and, unlike the virtual-FS
case, it resolves to a **real directory**. No ENOENT. No stack trace. Just the wrong data.

```ts
// src/cli/verbs/status.ts — correct from source, wrong in the bundle
const HERE = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(HERE, '../../..');
```

From source, `HERE` is `<root>/src/cli/verbs` and three levels up is the root. Bundled into
`<root>/dist/app.mjs`, `HERE` becomes `<root>/dist` and three levels up is **two directories
above the project**.

The failure compounds when different files assumed different depths, which is the normal state
of a codebase that grew — nobody writes them all at once. Measured in iron-rod (2026-07-30): 17
sites, `'../../..'` in `cli/verbs/`, `'..','..'` in `core`/`daemon`/`keystore`/`harden`. Every
one correct from source. Bundled, the verbs resolved to one wrong directory and the core to a
*different* wrong directory. The CLI reported `ok: true` with 0 records against a database
holding 238,000, having created an empty SQLite file outside the repo.

## Fix: discover the root by marker, never by counting

```ts
function findProjectRoot(startDir: string): string {
  let dir = startDir;
  for (;;) {
    const manifest = join(dir, 'package.json');
    if (existsSync(manifest)) {
      try {
        if (JSON.parse(readFileSync(manifest, 'utf8')).name === PACKAGE_NAME) return dir;
      } catch { /* someone else's package.json; keep walking */ }
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error(`could not locate the project root walking up from ${startDir}`);
}

export const PROJECT_ROOT =
  process.env.APP_ROOT ?? findProjectRoot(dirname(fileURLToPath(import.meta.url)));
```

Identical behaviour from `src/**` at any nesting depth, from `dist/`, and from
`node_modules/<pkg>/` in a global install (the package's own manifest is found before anything
above it). Adding or moving a source directory can no longer invalidate a path constant in a
file nobody edited.

Three properties worth keeping:

- **Match the marker on identity, not existence.** `package.json` alone is not enough — walking
  up from `node_modules/foo/dist` hits `node_modules/foo/package.json` (right) but a bare
  existence check elsewhere can land on a workspace root (wrong). Check the `name`.
- **Throw when not found.** A wrong root is silent; a missing root should not be.
- **One module owns it.** Export a single `PROJECT_ROOT` and import it everywhere. The bug is
  not that the arithmetic was wrong, it is that the arithmetic existed in 17 places. An env
  override then works uniformly — in iron-rod only 4 of 17 sites honored `IRON_ROD_ROOT`, so
  setting it moved some paths and not others, which is its own trap.

## Test the artifact, not just the source

None of the above is caught by a normal suite, because **every test imports from `src/`**. The
bundle can be arbitrarily broken — or subtly mis-rooted — with a fully green run, while
`package.json`'s `bin` points at exactly the broken file. That is how the documented entrypoint
becomes the only path nobody exercises.

Add one test that runs the built artifact as a child process and asserts (a) it loads at all,
(b) no `ReferenceError` / `ERR_AMBIGUOUS_MODULE_SYNTAX` / `Cannot find package` in the output,
(c) a real command returns the expected envelope, and (d) an error path still fails *through*
the program's error handling rather than crashing. Skip when the artifact is absent so a fresh
clone stays green; build it in CI.

## `ERR_AMBIGUOUS_MODULE_SYNTAX` usually means a missing `__dirname` — read the caret

A related trap when diagnosing a broken ESM bundle. Node 22 reports:

```
ReferenceError: Cannot determine intended module format because both require() and
top-level await are present. If the code is intended to be CommonJS, wrap await in an
async function...   [code: ERR_AMBIGUOUS_MODULE_SYNTAX]
```

This message frequently describes the wrong problem. When a ReferenceError for a CJS-shaped
global (`__dirname`, `__filename`, `require`, `module`, `exports`) fires inside an ESM file that
*also* contains top-level await, Node substitutes this hint. **The caret in the stack trace
points at the real identifier**; the prose does not. Trust the caret.

The underlying cause is usually a bundled dependency that reads its own files at import time:

```js
// jsdom, inlined into an ESM bundle that has no __dirname
fs.readFileSync(path.resolve(__dirname, '../../../browser/default-stylesheet.css'))
```

**Any package that resolves paths relative to its own source layout must stay `external`** —
bundling relocates it away from the files it expects. Do *not* patch this by shimming
`__dirname` in the bundle banner: it would resolve against `dist/` and convert a loud
ReferenceError into a confusing ENOENT, which is the worse of the two.

## Related

- — the
  sibling case. There `import.meta.url` resolves into Bun's **virtual** FS and fails loudly with
  `ENOENT B:\~BUN\root\…`; the fix is an env override. Here the path is real and merely wrong,
  so nothing fails — which is why marker-discovery beats an override that only helps when
  someone remembers to set it.
- — same family: the built output
  diverging from the source you are reading.
- [[knowledge/epistemics/a-recorded-claim-absorbs-the-recorders-inference]] — the misleading
  Node message is a live case of recording a diagnosis you did not verify.
