#!/usr/bin/env bun
/**
 * link-agent-memory.ts — make this device's Claude Code agent-memory store a
 * link into the house tree, so it syncs across devices via the git forge.
 *
 * Claude Code keeps per-project agent memory at
 *   ~/.claude/projects/<slug>/memory/   (MEMORY.md + feedback_*.md)
 * where <slug> is the project's absolute path with every / \ : replaced by -.
 * That path is machine-specific and lives outside git, so a fresh node starts
 * amnesiac. This tool points the live dir at a TRACKED dir in the house tree
 *   opus/memory/claude-code/
 * via a directory junction (Windows, no admin) / symlink (macOS/Linux). After
 * linking, the live memory IS the tracked files — `git pull`/`push` on master
 * does all the syncing; there is no per-session copy step.
 *
 * Idempotent + safe: if the live dir is already the correct link it no-ops; if
 * it's a real directory it is backed up (renamed) before linking, and any
 * device-local files absent from the tree are merged in first so nothing is lost.
 *
 *   bun scripts/link-agent-memory.ts            # set up (or verify) the link
 *   bun scripts/link-agent-memory.ts --check    # report state, change nothing
 *   bun scripts/link-agent-memory.ts --force    # relink even if it points elsewhere
 */
import {
  existsSync, lstatSync, mkdirSync, readdirSync, copyFileSync,
  renameSync, symlinkSync, realpathSync, rmSync,
} from 'node:fs';
import { homedir, platform } from 'node:os';
import { join, resolve, basename } from 'node:path';

const argv = new Set(process.argv.slice(2));
const CHECK = argv.has('--check');
const FORCE = argv.has('--force');

const opusRoot = resolve(import.meta.dir, '..');
// Claude Code's project slug: absolute path, every / \ : . -> -
const slug = opusRoot.replace(/[\\/:.]/g, '-');
const liveParent = join(homedir(), '.claude', 'projects', slug);
const livePath = join(liveParent, 'memory');
const treeTarget = join(opusRoot, 'memory', 'claude-code');
const linkType = platform() === 'win32' ? 'junction' : 'dir';

const log = (m: string) => console.log(m);
const die = (m: string): never => { console.error(`ERROR: ${m}`); process.exit(1); };

log(`opus root   : ${opusRoot}`);
log(`project slug: ${slug}`);
log(`tree target : ${treeTarget}`);
log(`live path   : ${livePath}`);
log('');

if (!existsSync(treeTarget)) {
  die(`tree target missing: ${treeTarget}\n  (run a git pull first — the canonical memory rides opus master)`);
}

function isLink(p: string): boolean {
  try { return lstatSync(p).isSymbolicLink(); } catch { return false; }
}
function pointsAtTree(p: string): boolean {
  try { return realpathSync(p) === realpathSync(treeTarget); } catch { return false; }
}

// Already linked correctly?
if (isLink(livePath)) {
  if (pointsAtTree(livePath)) {
    log('✓ already linked to the tree — nothing to do.');
    const n = readdirSync(livePath).length;
    log(`  ${n} file(s) visible through the link.`);
    process.exit(0);
  }
  let dest = '(unresolved)';
  try { dest = realpathSync(livePath); } catch {}
  if (!FORCE) die(`live path is a link but points elsewhere:\n  ${dest}\n  re-run with --force to relink to the tree.`);
  log(`live path links elsewhere (${dest}); --force given, relinking.`);
  if (CHECK) { log('[--check] would remove the stale link and relink.'); process.exit(0); }
  rmSync(livePath, { recursive: false, force: true });
}

if (CHECK) {
  if (!existsSync(livePath)) log('[--check] live path absent — would create the link directly.');
  else log('[--check] live path is a real directory — would merge new files into the tree, back it up, then link.');
  process.exit(0);
}

// Real directory present: merge device-local-only files into the tree, then back up.
if (existsSync(livePath) && !isLink(livePath)) {
  const treeFiles = new Set(readdirSync(treeTarget));
  let merged = 0;
  for (const name of readdirSync(livePath)) {
    if (!treeFiles.has(name)) {
      const s = lstatSync(join(livePath, name));
      if (s.isFile()) { copyFileSync(join(livePath, name), join(treeTarget, name)); merged++; }
    }
  }
  if (merged) log(`merged ${merged} device-local file(s) into the tree (absent there before).`);
  const stamp = new Date().toISOString().slice(0, 10);
  let bak = `${livePath}.pre-junction-bak-${stamp}`;
  let i = 1; while (existsSync(bak)) bak = `${livePath}.pre-junction-bak-${stamp}-${i++}`;
  renameSync(livePath, bak);
  log(`backed up the real directory -> ${basename(bak)}`);
}

// Ensure the parent exists (fresh node may not have it yet), then link.
mkdirSync(liveParent, { recursive: true });
symlinkSync(treeTarget, livePath, linkType as 'junction' | 'dir');

if (!isLink(livePath) || !pointsAtTree(livePath)) die('link creation did not verify — inspect manually.');
log('');
log(`✓ linked: ${livePath}`);
log(`       -> ${realpathSync(livePath)}`);
log(`  ${readdirSync(livePath).length} file(s) now shared through the house tree.`);
log('  commit memory/ changes on master and push — other nodes get them on pull.');
