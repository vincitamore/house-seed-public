import { spawnSync } from 'child_process';
import { lstatSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'fs';
import { join } from 'path';
import { RegulaError } from './errors';
import { relPath } from './util';

/**
 * Link-preserving moves. A lifecycle move (task complete, inbox resolve, proposal apply,
 * reminder complete) changes a document's org-relative path; every inbound path-form
 * reference to the old location dangles unless it is rewritten in the same operation.
 *
 * Rewritten forms (the old path's `.md`-less stem S, org-relative):
 *   [[S]] · [[S|alias]] · [[S#anchor]] · [[S.md]] · `S.md` · bare S.md · ../../S (relative
 *   prefix chains of ./ and ../ are kept verbatim — the stem is replaced, the form is not).
 * Bounds: the character after the match must not be [A-Za-z0-9_-] (tasks/foo never matches
 * inside tasks/foo-bar); before it, after any ./ ../ chain, must not be [A-Za-z0-9_-./]
 * (so archive/tasks/foo — a DIFFERENT file whose path merely ends in S — is left alone).
 *
 * Scope: *.md under the org root, excluding projects/ (independent repos), node_modules,
 * .git, .pnpm-store, and anything reached through a symlink or junction (a linked skill's
 * canonical lives in another repo). ripgrep does the candidate scan (it never follows links
 * and honors .gitignore, which also keeps gitignored worktrees out); an fs walk that skips
 * links and nested repos is the fallback when rg is absent.
 */

const ROOT_EXCLUDES = new Set(['projects', '.git', 'node_modules', '.pnpm-store']);
const ANY_EXCLUDES = new Set(['.git', 'node_modules']);

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stem(rel: string): string {
  return rel.replace(/\\/g, '/').replace(/^\.?\//, '').replace(/\.md$/i, '');
}

/** Rewrite every bounded occurrence of the old stem in `text`. Returns [newText, count]. */
export function rewriteLinks(text: string, fromRel: string, toRel: string): [string, number] {
  const from = stem(fromRel);
  const to = stem(toRel);
  if (!from || from === to || !text.includes(from)) return [text, 0];
  const re = new RegExp(
    `(?<=(?:^|[^A-Za-z0-9_\\-./])(?:\\.{1,2}/)*)${escapeRe(from)}(?![A-Za-z0-9_-])`,
    'gm'
  );
  let n = 0;
  const out = text.replace(re, () => {
    n++;
    return to;
  });
  return [out, n];
}

/** Top-level scan roots: every org-root entry except the excluded names and links. */
function scanRoots(orgRoot: string): string[] {
  const roots: string[] = [];
  for (const d of readdirSync(orgRoot, { withFileTypes: true })) {
    if (ROOT_EXCLUDES.has(d.name)) continue;
    const p = join(orgRoot, d.name);
    const st = lstatSync(p);
    if (st.isSymbolicLink()) continue;
    if (st.isDirectory() || (st.isFile() && d.name.endsWith('.md'))) roots.push(d.name);
  }
  return roots;
}

/** Candidate files containing `needle` via ripgrep; null when rg is unavailable. */
function rgCandidates(orgRoot: string, needle: string): string[] | null {
  const roots = scanRoots(orgRoot);
  if (roots.length === 0) return [];
  const r = spawnSync(
    'rg',
    ['-l', '-F', '--hidden', '--no-messages', '-g', '*.md', '-g', '!node_modules', '-g', '!.git', '--', needle, ...roots],
    { cwd: orgRoot, encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024, windowsHide: true }
  );
  if (r.error) return null; // ENOENT: rg not installed → fall back to the walk
  if (r.status !== 0 && r.status !== 1) return null; // 1 = no matches; anything else = unreliable
  return r.stdout
    .split(/\r?\n/)
    .filter(Boolean)
    .map((p) => join(orgRoot, p));
}

/** Fallback: fs walk that never follows links and never enters a nested repo/worktree. */
function walkCandidates(orgRoot: string, needle: string): string[] {
  const out: string[] = [];
  const visit = (dir: string, top: boolean) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    if (!top && entries.some((e) => e.name === '.git')) return; // independent repo / worktree
    for (const d of entries) {
      if (ANY_EXCLUDES.has(d.name) || (top && ROOT_EXCLUDES.has(d.name))) continue;
      const p = join(dir, d.name);
      const st = lstatSync(p);
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) visit(p, false);
      else if (st.isFile() && d.name.endsWith('.md') && readFileSync(p, 'utf-8').includes(needle)) out.push(p);
    }
  };
  visit(orgRoot, true);
  return out;
}

/** True when any path segment between orgRoot and `abs` is a link (never edit through one). */
function throughLink(orgRoot: string, abs: string): boolean {
  const segs = relPath(orgRoot, abs).split('/');
  let cur = orgRoot;
  for (const s of segs) {
    cur = join(cur, s);
    try {
      if (lstatSync(cur).isSymbolicLink()) return true;
    } catch {
      return true;
    }
  }
  return false;
}

export interface RelinkOptions {
  /** Force the candidate scanner (tests); default: rg, falling back to the walk. */
  engine?: 'rg' | 'walk';
}

/**
 * Rewrite inbound references from `fromRel` to `toRel` (org-relative, with or without .md)
 * across the org tree. Returns the org-relative paths of the files it rewrote. Does NOT move
 * anything — `regula relink` exposes this half alone to repair links broken by past moves.
 */
export function relinkReferences(
  orgRoot: string,
  fromRel: string,
  toRel: string,
  opts: RelinkOptions = {}
): string[] {
  const from = stem(fromRel);
  const to = stem(toRel);
  if (!from || !to) throw new RegulaError('USAGE', 'relink requires non-empty <from> and <to> paths');
  if (from === to) return [];
  const candidates =
    (opts.engine === 'walk' ? null : rgCandidates(orgRoot, from)) ?? walkCandidates(orgRoot, from);
  const rewritten: string[] = [];
  for (const abs of candidates.sort()) {
    const rel = relPath(orgRoot, abs);
    if (rel.startsWith('projects/') || rel.split('/').some((s) => ANY_EXCLUDES.has(s))) continue;
    if (throughLink(orgRoot, abs)) continue;
    const text = readFileSync(abs, 'utf-8');
    const [next, n] = rewriteLinks(text, from, to);
    if (n > 0 && next !== text) {
      writeFileSync(abs, next, 'utf-8');
      rewritten.push(rel);
    }
  }
  return rewritten;
}

export interface MoveWithRelinkResult {
  /** Org-relative paths of files whose inbound references were rewritten. */
  relinked: string[];
  /** Set when the rename landed but the relink pass failed (the moved file is safe). */
  relinkError?: string;
}

/**
 * Rename `fromAbs` → `toAbs`, then rewrite inbound references to the old location. The
 * rename always happens first and alone decides success: a relink failure is reported in
 * `relinkError`, never thrown, so the moved file is never lost to a scan error.
 */
export function moveWithRelink(orgRoot: string, fromAbs: string, toAbs: string): MoveWithRelinkResult {
  renameSync(fromAbs, toAbs); // throws → nothing moved, nothing rewritten
  try {
    return { relinked: relinkReferences(orgRoot, relPath(orgRoot, fromAbs), relPath(orgRoot, toAbs)) };
  } catch (e) {
    return { relinked: [], relinkError: e instanceof Error ? e.message : String(e) };
  }
}
