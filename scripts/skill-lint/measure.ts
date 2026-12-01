#!/usr/bin/env bun
/**
 * The fixtures' red corpus: how many of the 2026-09-23 prompt-audit findings the lint
 * lands on, measured against the tree the findings were written about.
 *
 *   bun scripts/skill-lint/measure.ts [--json]
 *
 * A finding counts as caught when any lint finding sits in the same skill within two
 * lines of a cited line range. Findings are classed by their Pattern text (a finding may
 * carry several classes). Pre-registered bars (tasks/prompt-surface-fixtures.md):
 *   dangling + lag classes   recall >= 80%
 *   residue + history        recall >= 50%
 *   the seven clean skills   zero errors
 * Every lint rule in any class counts toward the catch; a lint hit is a pointer to the
 * line, and the reader fixes what the finding says.
 *
 * It measures the WORKING TREE. The recorded results (tasks/prompt-surface-fixtures.md,
 * L0 measurement) were taken on the unfixed tree; once the fix wave lands, the findings
 * it counts are gone and recall reads near zero, which is the fix working, not a
 * regression. Re-measure a revised rule set against the audit commit's skills.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { OPUS, lintFile, type Finding } from "./lint";

const REPORT = join(OPUS, "archive", "reports", "prompt-audit-2026-09-23");
const CLEAN = ["prokope", "sentinel-defense", "tailcat", "slopcannon-hq", "qui-vincit", "ludus", "taildown"];

interface AuditFinding { batch: string; tag: string; level: "H" | "M" | "L"; refs: { skill: string; a: number; b: number }[]; pattern: string; classes: string[] }

function refsIn(s: string): { skill: string; a: number; b: number }[] {
  const out: { skill: string; a: number; b: number }[] = [];
  let last: string | null = null;
  for (const m of s.matchAll(/(?:([a-z0-9-]+)\/SKILL\.md)?:(\d+)(?:-(\d+))?/g)) {
    if (m[1]) last = m[1];
    if (!last) continue;
    const a = +m[2], b = m[3] ? +m[3] : a;
    out.push({ skill: last, a, b });
  }
  return out;
}

function classify(p: string): string[] {
  const t = p.toLowerCase();
  const c: string[] = [];
  if (/volatile|dangling|cross-ref|cross ref|wrong-harness|retired|pinned|model name|nonexist|renamed|stale (skill )?(link|reference)/.test(t)) c.push("dangling+lag");
  if (/disagree|contradict|duplicat|supersed/.test(t)) c.push("residue");
  if (/history|migration-relative|changelog|archaeolog|narrative|past tense|time-sensitive|fossil/.test(t)) c.push("history");
  if (!c.length) c.push("other");
  return c;
}

function parse(batch: string): AuditFinding[] {
  const text = readFileSync(join(REPORT, `batch-${batch}.md`), "utf8");
  const lines = text.split(/\r?\n/);
  const out: AuditFinding[] = [];
  let section: "H" | "M" | "L" | null = null;
  let cur: AuditFinding | null = null;
  const flush = () => { if (cur && cur.refs.length) out.push(cur); cur = null; };
  for (const l of lines) {
    const sec = l.match(/^##\s+(HIGH|MEDIUM|LOW|High|Medium|Low)\b/);
    if (sec) { flush(); section = sec[1][0].toUpperCase() as "H" | "M" | "L"; continue; }
    const head = l.match(/^(?:###\s+|\*\*)([HML])(\d+)\b/);
    if (head) {
      flush();
      cur = { batch, tag: head[1] + head[2], level: head[1] as "H" | "M" | "L", refs: [], pattern: "", classes: [] };
      if (!/^###/.test(l)) cur.refs.push(...refsIn(l)); // batch A carries the location on the head line
      continue;
    }
    if (cur) {
      if (/\*\*Location:\*\*/.test(l)) cur.refs.push(...refsIn(l));
      if (/\*\*Pattern:\*\*/.test(l)) { cur.pattern = l; cur.classes = classify(l); }
      continue;
    }
    // batch C: table rows under a section
    if (section && /^\|\s*[a-z0-9-]+\/SKILL\.md:/.test(l)) {
      const cells = l.split("|").map((c) => c.trim());
      const f: AuditFinding = { batch, tag: `${section}row`, level: section, refs: refsIn(cells[1]), pattern: cells[3] ?? "", classes: classify(cells[3] ?? "") };
      if (f.refs.length) out.push(f);
    }
  }
  flush();
  for (const f of out) if (!f.classes.length) f.classes = classify(f.pattern);
  return out;
}

// --holdout measures the Low findings instead: the rules were tuned while reading the
// High+Medium misses, so High+Medium recall is in-sample and the Lows are the held-out check.
const HOLDOUT = process.argv.includes("--holdout");
const findings = ["A", "B", "C", "D", "E"].flatMap(parse).filter((f) => (HOLDOUT ? f.level === "L" : f.level !== "L"));
const lintBySkill = new Map<string, Finding[]>();
const lintOf = (skill: string) => {
  if (!lintBySkill.has(skill)) {
    try { lintBySkill.set(skill, lintFile(join(OPUS, ".claude", "skills", skill, "SKILL.md"))); }
    catch { lintBySkill.set(skill, []); }
  }
  return lintBySkill.get(skill)!;
};

const caught = (f: AuditFinding) =>
  f.refs.some((r) => lintOf(r.skill).some((x) => x.line >= r.a - 2 && x.line <= r.b + 2));

const byClass = new Map<string, { n: number; hit: number }>();
let hitAll = 0;
const rows: { tag: string; batch: string; classes: string; caught: boolean }[] = [];
for (const f of findings) {
  const c = caught(f);
  if (c) hitAll++;
  rows.push({ tag: f.tag, batch: f.batch, classes: f.classes.join(","), caught: c });
  for (const k of f.classes) {
    const e = byClass.get(k) ?? { n: 0, hit: 0 };
    e.n++; if (c) e.hit++;
    byClass.set(k, e);
  }
}
const cleanErrors = CLEAN.flatMap((s) => lintOf(s).filter((x) => x.severity === "error"));

const pct = (h: number, n: number) => (n ? ((100 * h) / n).toFixed(0) + "%" : "n/a");
if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ findings: findings.length, caught: hitAll, byClass: Object.fromEntries(byClass), cleanErrors, rows }, null, 1));
} else {
  console.log(`${HOLDOUT ? "Low (held-out)" : "High+Medium"} findings parsed: ${findings.length} (batches A-E)`);
  console.log(`caught by the lint: ${hitAll} (${pct(hitAll, findings.length)})`);
  for (const [k, e] of [...byClass].sort()) console.log(`  ${k.padEnd(14)} ${String(e.hit).padStart(3)}/${String(e.n).padEnd(3)} ${pct(e.hit, e.n)}`);
  const dl = byClass.get("dangling+lag") ?? { n: 0, hit: 0 };
  const rh = ["residue", "history"].map((k) => byClass.get(k) ?? { n: 0, hit: 0 }).reduce((a, b) => ({ n: a.n + b.n, hit: a.hit + b.hit }));
  console.log(`\nbar 1  dangling+lag >= 80%: ${pct(dl.hit, dl.n)}  ${dl.n && dl.hit / dl.n >= 0.8 ? "PASS" : "FAIL"}`);
  console.log(`bar 2  residue+history >= 50%: ${pct(rh.hit, rh.n)}  ${rh.n && rh.hit / rh.n >= 0.5 ? "PASS" : "FAIL"}`);
  console.log(`bar 3  errors on the seven clean skills = 0: ${cleanErrors.length}  ${cleanErrors.length === 0 ? "PASS" : "FAIL"}`);
  for (const e of cleanErrors) console.log(`    ${e.file}:${e.line} [${e.rule}] ${e.message}`);
}
