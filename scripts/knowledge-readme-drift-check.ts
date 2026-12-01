#!/usr/bin/env bun
/**
 * Knowledge README drift check.
 *
 * Verifies EVERY numeric claim in knowledge/README.md against the filesystem:
 *
 *   1. Top-level sections   "### `folder/` (N)" / "(N across M subfolders + K at root)"
 *   2. Subfolder tables     "| `name/` | N | ... |"  (scoped to the heading above them)
 *   3. Nested-table headers "#### `a/b/` subfolders (A of B)"
 *   4. Root-file callouts   "**`folder/` root (N files)**"
 *   5. Grand total          "**Total: N articles across M top-level folders**"
 *
 * Checks 2-4 were added 2026-07-24: the `patterns/` row had drifted 223 -> 262
 * (it gained subfolders and its count stopped being updated) and nothing measured
 * it, because the checker only ever verified top-level sections. A gauge that
 * doesn't measure a claim is why that claim drifts.
 *
 * Usage: bun run scripts/knowledge-readme-drift-check.ts
 *
 * Exit 0 if README matches reality, exit 1 if any drift exists.
 * Dependency-free (Bun + node built-ins only).
 */

import { readFileSync, readdirSync, statSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const OPUS = dirname(dirname(fileURLToPath(import.meta.url)));
const KNOWLEDGE = join(OPUS, "knowledge");
const README = join(KNOWLEDGE, "README.md");

// ── Filesystem measurement ──────────────────────────────────────

function countMd(dir: string): number {
  let count = 0;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) count += countMd(full);
    else if (st.isFile() && entry.endsWith(".md")) count++;
  }
  return count;
}

/** *.md directly in dir, not recursing. */
function countMdShallow(dir: string): number {
  return readdirSync(dir).filter(
    (e: string) => e.endsWith(".md") && statSync(join(dir, e)).isFile()
  ).length;
}

function countSubdirs(dir: string): number {
  return readdirSync(dir).filter((e: string) =>
    statSync(join(dir, e)).isDirectory()
  ).length;
}

const actual = new Map<string, number>(); // top-level folder -> recursive count
let actualRootFiles = 0;
for (const entry of readdirSync(KNOWLEDGE)) {
  const full = join(KNOWLEDGE, entry);
  const st = statSync(full);
  if (st.isDirectory()) actual.set(entry, countMd(full));
  else if (st.isFile() && entry.endsWith(".md") && entry !== "README.md")
    actualRootFiles++;
}
const actualTotal =
  [...actual.values()].reduce((a, b) => a + b, 0) + actualRootFiles;
const actualFolders = actual.size;

// ── Claimed counts (parse README) ───────────────────────────────

const readme = readFileSync(README, "utf-8");
const lines = readme.split("\n");

const totalMatch = readme.match(
  /\*\*Total: (\d+) articles across (\d+) top-level folders/
);
const claimedTotal = totalMatch ? parseInt(totalMatch[1], 10) : null;
const claimedFolders = totalMatch ? parseInt(totalMatch[2], 10) : null;

// Section headers: "### `folder/` (N)" or "### `folder/` (N across ...)"
const claimed = new Map<string, number>();
const sectionRe = /^### `([^`/]+)\/` \((\d+)(?: across [^)]*)?\)/gm;
for (const m of readme.matchAll(sectionRe)) {
  claimed.set(m[1], parseInt(m[2], 10));
}

// ── Extra claims: subfolder rows, nested headers, root callouts ──

type Extra = { label: string; claimed: number; actual: number };
const extras: Extra[] = [];
const missingPaths: string[] = [];

/** Tracks which directory the table rows currently belong to. */
let scope: string | null = null;

// Parse the parenthetical as free text, then pull pieces out of it. A rigid
// single regex silently fails on variants like "(497 across 16 subfolders +
// cross-cutting at root)" — no digits before "at root" — and a non-matching
// header does not just skip its own claims, it leaves `scope` pointing at the
// PREVIOUS section, so every row below is checked against the wrong directory.
const H3 = /^### `([^`]+?)\/` \(([^)]*)\)/;
const H4 = /^#### `([^`]+?)\/` subfolders \((\d+) of (\d+)\)/;
const ROW = /^\| `([a-z0-9-]+)\/` \| (\d+) \|/;
const ROOT = /^\*\*`([^`]+?)\/` root \((\d+) files?\)\*\*/;

/** Rows accumulated under the current scope, for "(A of B)" sums. */
let pendingSum: { header: string; declared: number; sum: number } | null = null;
function flushSum() {
  if (pendingSum) {
    extras.push({
      label: `${pendingSum.header} (sum of listed subfolders)`,
      claimed: pendingSum.declared,
      actual: pendingSum.sum,
    });
    pendingSum = null;
  }
}

for (const line of lines) {
  let m: RegExpMatchArray | null;

  if ((m = line.match(H3))) {
    flushSum();
    scope = m[1];
    const dir = join(KNOWLEDGE, m[1]);
    const inner = m[2];
    if (existsSync(dir)) {
      const subs = inner.match(/across (\d+) subfolders?/);
      if (subs)
        extras.push({
          label: `### \`${m[1]}/\` — "across N subfolders"`,
          claimed: parseInt(subs[1], 10),
          actual: countSubdirs(dir),
        });
      const root = inner.match(/\+ (\d+) at root/);
      if (root)
        extras.push({
          label: `### \`${m[1]}/\` — "+ N at root"`,
          claimed: parseInt(root[1], 10),
          actual: countMdShallow(dir),
        });
    }
    continue;
  }

  if ((m = line.match(H4))) {
    flushSum();
    scope = m[1]; // e.g. "architecture/patterns"
    const dir = join(KNOWLEDGE, m[1]);
    if (existsSync(dir)) {
      extras.push({
        label: `#### \`${m[1]}/\` — total "of N"`,
        claimed: parseInt(m[3], 10),
        actual: countMd(dir),
      });
      pendingSum = { header: `#### \`${m[1]}/\``, declared: parseInt(m[2], 10), sum: 0 };
    }
    continue;
  }

  if ((m = line.match(ROOT))) {
    const dir = join(KNOWLEDGE, m[1]);
    if (existsSync(dir))
      extras.push({
        label: `\`${m[1]}/\` root callout`,
        claimed: parseInt(m[2], 10),
        actual: countMdShallow(dir),
      });
    continue;
  }

  if ((m = line.match(ROW)) && scope) {
    const rel = join(scope, m[1]);
    const dir = join(KNOWLEDGE, rel);
    const c = parseInt(m[2], 10);
    if (!existsSync(dir)) {
      missingPaths.push(`${rel}/ (listed in README, absent on disk)`);
      continue;
    }
    const a = countMd(dir);
    extras.push({ label: `  ${rel}/`, claimed: c, actual: a });
    if (pendingSum) pendingSum.sum += a;
  }
}
flushSum();

// ── Drift table ─────────────────────────────────────────────────

const folders = [...new Set([...actual.keys(), ...claimed.keys()])].sort();
const rows: [string, string, string, string][] = [];
let drift = false;

for (const folder of folders) {
  const a = actual.get(folder);
  const c = claimed.get(folder);
  const aStr = a === undefined ? "missing" : String(a);
  const cStr = c === undefined ? "unlisted" : String(c);
  const delta =
    a !== undefined && c !== undefined
      ? a - c === 0
        ? "0"
        : (a - c > 0 ? "+" : "") + (a - c)
      : "—";
  if (a !== c) drift = true;
  rows.push([folder, cStr, aStr, delta]);
}

const totalRow: [string, string, string, string] = [
  "TOTAL",
  claimedTotal === null ? "unparsed" : String(claimedTotal),
  String(actualTotal),
  claimedTotal === null
    ? "—"
    : (actualTotal - claimedTotal > 0 ? "+" : "") + (actualTotal - claimedTotal),
];
if (claimedTotal !== actualTotal) drift = true;

const folderCountRow: [string, string, string, string] = [
  "(folder count)",
  claimedFolders === null ? "unparsed" : String(claimedFolders),
  String(actualFolders),
  claimedFolders === null
    ? "—"
    : (actualFolders - claimedFolders > 0 ? "+" : "") +
      (actualFolders - claimedFolders),
];
if (claimedFolders !== actualFolders) drift = true;

rows.push(totalRow, folderCountRow);

const header = ["folder", "claimed", "actual", "delta"];
const widths = header.map((h, i) =>
  Math.max(h.length, ...rows.map((r) => r[i].length))
);
const fmt = (r: string[]) =>
  r.map((cell, i) => cell.padEnd(widths[i])).join("  ");

console.log(fmt(header));
console.log(widths.map((w) => "-".repeat(w)).join("  "));
for (const row of rows) console.log(fmt(row));

if (actualRootFiles > 0)
  console.log(
    `\n(${actualRootFiles} root-level article${actualRootFiles === 1 ? "" : "s"} included in TOTAL but not in any folder row)`
  );

// ── Detail claims ───────────────────────────────────────────────

const badExtras = extras.filter((e) => e.claimed !== e.actual);
console.log(
  `\ndetail claims checked: ${extras.length} (subfolder rows, nested headers, root callouts)`
);
if (badExtras.length) {
  drift = true;
  console.log("drifted:");
  for (const e of badExtras)
    console.log(
      `  ${e.label.padEnd(46)} claimed ${e.claimed}  actual ${e.actual}  ` +
        `(${e.actual - e.claimed > 0 ? "+" : ""}${e.actual - e.claimed})`
    );
}
if (missingPaths.length) {
  drift = true;
  console.log("listed but absent on disk:");
  for (const p of missingPaths) console.log(`  ${p}`);
}

if (drift) {
  console.log("\nDRIFT DETECTED — knowledge/README.md is out of sync.");
  process.exit(1);
}
console.log("\nClean — README counts match reality.");
process.exit(0);
