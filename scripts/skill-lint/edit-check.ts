#!/usr/bin/env bun
/**
 * Edit-time check for the prompt surface (L1). Reads a PostToolUse hook payload on stdin
 * ({tool_name, tool_input}) and prints advisory text for the editing session, or nothing.
 *
 * Two checks:
 *  1. Lint the edited file: every error in the file, and the warnings on the lines the edit
 *     touched (a whole-file warning list on every edit is noise nobody reads).
 *  2. Superseded tokens, aimed at the audit's dominant defect (a correction written beside
 *     the claim it replaces): each distinctive token the edit REMOVED (a backticked span, a
 *     version, a number with a unit, a path) is searched for in the rest of this file and in
 *     every other prompt surface. A survivor is printed with its location, because the same
 *     claim still standing elsewhere is exactly how two contradictory rules come to coexist.
 *
 * Old text comes from the hook's old_string (Edit, MultiEdit) or from `git show HEAD:<file>`
 * (Write), so a full rewrite is checked the same way.
 */
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { allSurfaces, displayFor, isSurface, lintFile } from "./lint";

interface Payload { tool_name?: string; tool_input?: { file_path?: string; old_string?: string; new_string?: string; content?: string; edits?: { old_string: string; new_string: string }[] } }

const TOKEN_RES = [
  /`([^`\n]{3,80})`/g, // backticked spans
  /(?<![\w.])(\d+\.\d+(?:\.\d+)?)(?![\w.])/g, // versions / decimals
  /(?<![\w.])(\d+(?:\.\d+)?\s?(?:ms|s|sec|min|h|GB|MB|KB|TB|%|x|×|px|words|lines|tokens|days))(?![\w])/g,
];

export function tokens(s: string): Set<string> {
  const out = new Set<string>();
  for (const re of TOKEN_RES) for (const m of s.matchAll(re)) {
    const t = m[1].trim();
    if (t.length >= 3 && !/^[\d.]+$/.test(t) || /\d+\.\d+/.test(t)) out.add(t);
  }
  return out;
}

function oldNewPairs(p: Payload, file: string): { old: string; neu: string }[] {
  const ti = p.tool_input ?? {};
  if (ti.edits?.length) return ti.edits.map((e) => ({ old: e.old_string ?? "", neu: e.new_string ?? "" }));
  if (ti.old_string !== undefined) return [{ old: ti.old_string, neu: ti.new_string ?? "" }];
  if (ti.content !== undefined) {
    const r = spawnSync("git", ["-C", dirname(file), "show", `HEAD:./${file.split(/[\\/]/).pop()}`], { encoding: "utf8" });
    return r.status === 0 ? [{ old: r.stdout, neu: ti.content }] : [];
  }
  return [];
}

function lineSpan(text: string, fragment: string): [number, number] | null {
  if (!fragment) return null;
  const at = text.indexOf(fragment);
  if (at < 0) return null;
  const a = text.slice(0, at).split("\n").length;
  return [a, a + fragment.split("\n").length - 1];
}

export function check(p: Payload): string {
  const file = p.tool_input?.file_path;
  if (!file || !existsSync(file) || !isSurface(resolve(file))) return "";
  const text = readFileSync(file, "utf8");
  const display = displayFor(file);
  const pairs = oldNewPairs(p, file);
  const spans = pairs.map((x) => lineSpan(text, x.neu)).filter(Boolean) as [number, number][];
  const touched = (l: number) => spans.some(([a, b]) => l >= a - 1 && l <= b + 1);

  const findings = lintFile(file);
  const errors = findings.filter((f) => f.severity === "error");
  const warns = findings.filter((f) => f.severity === "warn" && touched(f.line));
  const out: string[] = [];
  if (errors.length) {
    out.push(`skill-lint: ${errors.length} error(s) in ${display} (the forge refuses a push that adds one):`);
    for (const f of errors.slice(0, 8)) out.push(`  :${f.line} [${f.rule}] ${f.message}`);
    if (errors.length > 8) out.push(`  … ${errors.length - 8} more: bun scripts/skill-lint/lint.ts --file ${display}`);
  }
  if (warns.length) {
    out.push(`skill-lint: the edited lines read as history or a correction written beside a claim; state the current rule instead:`);
    for (const f of warns.slice(0, 5)) out.push(`  :${f.line} [${f.rule}] ${f.text.slice(0, 120)}`);
  }

  // superseded tokens
  const removed = new Set<string>();
  for (const { old, neu } of pairs) {
    const after = tokens(neu);
    for (const t of tokens(old)) if (!after.has(t) && !neu.includes(t)) removed.add(t);
  }
  if (removed.size && removed.size <= 40) {
    const survivors: string[] = [];
    const surfaces = allSurfaces();
    for (const t of removed) {
      const hits: string[] = [];
      for (const s of surfaces) {
        let body: string;
        try { body = readFileSync(s.path, "utf8"); } catch { continue; }
        if (!body.includes(t)) continue;
        body.split(/\r?\n/).forEach((l, i) => {
          if (!l.includes(t)) return;
          if (s.display === display && touched(i + 1)) return;
          hits.push(`${s.display === display ? "" : s.display}:${i + 1}`);
        });
      }
      if (hits.length) survivors.push(`  \`${t}\` still stands at ${hits.slice(0, 6).join(", ")}${hits.length > 6 ? ` (+${hits.length - 6})` : ""}`);
    }
    if (survivors.length) {
      out.push(`skill-lint: this edit replaced claims that still stand elsewhere. If the edit corrects them, correct every one (a correction replaces the claim it corrects, in place):`);
      out.push(...survivors.slice(0, 10));
    }
  }
  return out.join("\n");
}

if (import.meta.main) {
  let p: Payload = {};
  try { p = JSON.parse(await Bun.stdin.text()); } catch { process.exit(0); }
  try {
    const msg = check(p);
    if (msg) console.log(msg);
  } catch (e) {
    console.log(`skill-lint edit check failed: ${(e as Error).message}`);
  }
}
