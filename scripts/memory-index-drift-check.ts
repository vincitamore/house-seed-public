#!/usr/bin/env bun
/**
 * Agent memory-index drift check.
 *
 * The Claude Code memory store (memory/claude-code/) loads exactly one surface at
 * session start: MEMORY.md. A topic file the index does not link is dead weight —
 * it never loads, and the discipline it encodes silently stops firing. An index
 * entry pointing at a missing file is a broken reflex. Both drifted undetected
 * until a manual review in 2026-07 found 3 of 52 files unlinked.
 *
 * Checks:
 *   1. Every feedback_*.md topic file is linked from MEMORY.md.
 *   2. Every MEMORY.md entry link resolves to an existing file.
 *   3. Every [[wikilink]] in MEMORY.md pointing into the house tree resolves.
 *   4. MEMORY.md stays inside its declared budget (index bytes + entry count).
 *
 * Usage: bun run scripts/memory-index-drift-check.ts
 *
 * Exit 0 if the index matches reality and fits budget, exit 1 on any drift.
 * Dependency-free (Bun + node built-ins only).
 */

import { readFileSync, readdirSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const OPUS = dirname(dirname(fileURLToPath(import.meta.url)));
const STORE = join(OPUS, "memory", "claude-code");
const INDEX = join(STORE, "MEMORY.md");

// Budget — mirrors §0 "Structural backstops" in MEMORY.md. The predecessor
// store truncated at ~34 KB / 200 lines; these stay far under.
//
// Budget the ENTRIES (§1), not the whole file: §0 is fixed structural overhead
// that does not grow with entry count, so charging it against the entry budget
// forces prose-squeezing instead of the merging the cap exists to force.
// (Same calibration error praxis.md §0 recorded for itself and corrected.)
// Raised 2026-07-27 by OPERATOR RULING ("raise the memory cap a bit, our current
// form may be a bit too restrictive"). Recorded as an operator decision, not an
// agent self-serving one — §0 forbids the agent raising the cap to fit its own
// breach, and that prohibition stands.
//
// The raise is also a genuine consistency fix, which is why it is defensible
// rather than merely permitted: the two caps CONTRADICTED each other. At the
// observed index-line density (19 entries / 8,193 B = ~431 B per line), the
// 24-entry allowance needed ~10.3 KB of §1 — so §1 at 8 KB made MAX_ENTRIES
// unreachable, and the binding constraint was silently the byte cap while the
// stated policy was the entry cap. 10 KB makes 24 entries actually attainable.
// The merge-and-demote discipline is unchanged; only the arithmetic is honest now.
//
// 2026-08-03, OPERATOR RULING: the total is now DERIVED, not independently
// stated. An independently-stated total reintroduced one level up exactly the
// coupling that budgeting §1 separately had removed: §0 is fixed overhead that
// grows on its own, so every byte it gained came out of headroom the total had
// already promised to §1, and a §1 sitting at its own stated cap breached the
// total. Three numbers, two independent and one computed — the contradiction
// cannot recur by construction. Two caps to reason about, never three.
const MAX_OVERHEAD_BYTES = 4608; // §0 + header: discipline prose, fixed cost
const MAX_ENTRY_BYTES = 10 * 1024; // §1: the entries, the real budget
const MAX_TOTAL_BYTES = MAX_OVERHEAD_BYTES + MAX_ENTRY_BYTES; // derived
const MAX_ENTRIES = 24;

const problems: string[] = [];

if (!existsSync(INDEX)) {
  console.error(`FAIL: no index at ${INDEX}`);
  process.exit(1);
}

const raw = readFileSync(INDEX, "utf8");

// ── 1 & 2. Index links vs. topic files on disk ──────────────────

const onDisk = readdirSync(STORE)
  .filter((f: string) => f.startsWith("feedback_") && f.endsWith(".md"))
  .sort();

// Entry lines look like: - [Title](feedback_slug.md) — reflexes
const entryRe = /^- \[[^\]]+\]\((feedback_[^)]+\.md)\)/gm;
const linked = new Set<string>();
let entryCount = 0;
for (const m of raw.matchAll(entryRe)) {
  linked.add(m[1]);
  entryCount++;
}

for (const file of onDisk) {
  if (!linked.has(file)) {
    problems.push(`unlinked topic file (never loads): memory/claude-code/${file}`);
  }
}
for (const link of [...linked].sort()) {
  if (!existsSync(join(STORE, link))) {
    problems.push(`index entry points at a missing file: ${link}`);
  }
}

// ── 3. Wikilinks into the house tree ─────────────────────────────

// [[knowledge/...]] / [[tasks/...]] / [[context/...]] — path-shaped links only.
// Bare-title wikilinks resolve via the vitrum index, not the filesystem; skip them.
const wikiRe = /\[\[((?:knowledge|tasks|context|inbox|projects|instruments)\/[^\]|#]+)/g;
for (const m of raw.matchAll(wikiRe)) {
  const rel = m[1].trim();
  const candidates = [join(OPUS, rel), join(OPUS, `${rel}.md`)];
  if (!candidates.some(existsSync)) {
    problems.push(`broken tree reference: [[${rel}]]`);
  }
}

// ── 4. Budget ───────────────────────────────────────────────────

const bytes = Buffer.byteLength(raw, "utf8");

// §1 is the growing part — everything from the entries heading onward.
const entrySplit = raw.indexOf("## §1");
const entryBytes =
  entrySplit === -1 ? bytes : Buffer.byteLength(raw.slice(entrySplit), "utf8");
const overheadBytes = bytes - entryBytes;

// A byte breach names the firing test, not merging. Merging collapses one
// title and one link (~100 B) because every rider must survive it, so it acts
// on entry count — which has never been the binding constraint here. The bytes
// that actually come back are the ones that cannot fire without their topic
// file open. See inbox/decisions/resolved/memory-index-caps-contradict-each-other.md.
const BYTE_REMEDY =
  "cut what fails /isda's firing test (a byte that cannot change what you do next " +
  "without opening its topic file belongs in that file); merging frees only ~100 B";

if (entryBytes > MAX_ENTRY_BYTES) {
  problems.push(
    `entries over budget: ${entryBytes} bytes > ${MAX_ENTRY_BYTES} — ${BYTE_REMEDY}`,
  );
}
// §0 gets its own ceiling so the total stays derivable. Without this the
// overhead grows silently and eats §1's promised headroom, which is how the
// same contradiction recurred three times.
if (overheadBytes > MAX_OVERHEAD_BYTES) {
  problems.push(
    `§0 overhead over budget: ${overheadBytes} bytes > ${MAX_OVERHEAD_BYTES} — ` +
      `§0 is discipline, not narrative; relocate history to knowledge/ or the decision record`,
  );
}
if (bytes > MAX_TOTAL_BYTES) {
  problems.push(
    `index over derived total (${MAX_OVERHEAD_BYTES} + ${MAX_ENTRY_BYTES}): ` +
      `${bytes} bytes > ${MAX_TOTAL_BYTES} — one of the two component budgets is already breached above`,
  );
}
if (entryCount > MAX_ENTRIES) {
  problems.push(
    `too many entries: ${entryCount} > ${MAX_ENTRIES} — merge or demote before admitting`,
  );
}

// ── Report ──────────────────────────────────────────────────────

const pct = ((entryBytes / MAX_ENTRY_BYTES) * 100).toFixed(0);
console.log(
  `memory index: ${entryCount}/${MAX_ENTRIES} entries · ` +
    `§1 ${entryBytes}/${MAX_ENTRY_BYTES} bytes (${pct}%) · ` +
    `§0 overhead ${overheadBytes}/${MAX_OVERHEAD_BYTES} · ` +
    `total ${bytes}/${MAX_TOTAL_BYTES} (derived) · ${onDisk.length} topic files`,
);

if (problems.length === 0) {
  console.log("OK: index matches reality and fits budget.");
  process.exit(0);
}

console.error(`\nFAIL: ${problems.length} problem(s):`);
for (const p of problems) console.error(`  - ${p}`);
process.exit(1);
