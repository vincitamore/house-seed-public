#!/usr/bin/env bun
/**
 * control-byte-check — fail on stray control bytes in org text surfaces.
 *
 * WHY THIS EXISTS. A scripted edit that writes a literal backslash through a
 * non-raw Python string emits control BYTES rather than the two characters
 * intended: `'~\arcus\bin'` becomes `~<0x07>rcus<0x08>in`, and
 * `'\b[a-zA-Z]+\b'` becomes `<0x08>[a-zA-Z]+<0x08>`. Python warns only for
 * sequences that are not valid escapes (`\W`, `\d`); `\a \b \f \n \r \t \v`
 * pass in total silence.
 *
 * The reason it needs a gate rather than care: `cat`, `sed`, and every editor
 * render these bytes as NOTHING. The line looks correct on screen while a grep
 * for the same text returns zero hits. Found 2026-08-03 in
 * `context/current-state.md` — one of the most-read files in the tree — written
 * by a session weeks earlier and invisible to every reader since, including the
 * sessions that edited around it.
 *
 * Allowed: tab (0x09), LF (0x0a), CR (0x0d). Everything below 0x20 otherwise is
 * a defect. This does not look at 0x7f or Unicode format characters — a
 * deliberately narrow check that fires only on things nothing legitimately
 * writes into markdown or source.
 *
 * Exit 0 clean, 1 on any finding (this is "ran clean, found actionable"), 2 on
 * its own failure.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname } from "node:path";
import process from "node:process";

const ROOTS = [
  "context",
  "knowledge",
  "tasks",
  "inbox",
  "memory",
  "reminders",
  ".claude/skills",
  "scripts",
  "forge/sessions",
  "archive/research",
];

const EXTENSIONS = new Set([".md", ".py", ".ts", ".js", ".json", ".yaml", ".yml", ".toml"]);
const SKIP_DIRS = new Set(["__pycache__", "node_modules", ".git", "dist", "build", "target"]);

const ALLOWED = new Set([0x09, 0x0a, 0x0d]);
const isBad = (b: number) => b < 0x20 && !ALLOWED.has(b);

type Finding = { file: string; offset: number; byte: number; context: string };

function walk(dir: string, out: string[]): void {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return; // a root that does not exist on this device is not a failure
  }
  for (const e of entries) {
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) walk(join(dir, e.name), out);
    } else if (EXTENSIONS.has(extname(e.name))) {
      out.push(join(dir, e.name));
    }
  }
}

const files: string[] = [];
for (const r of ROOTS) {
  try {
    if (statSync(r).isDirectory()) walk(r, files);
  } catch {
    /* absent root: skip */
  }
}

const findings: Finding[] = [];
for (const f of files) {
  const buf = readFileSync(f);
  for (let i = 0; i < buf.length; i++) {
    if (!isBad(buf[i]!)) continue;
    const s = Math.max(0, i - 40);
    const e = Math.min(buf.length, i + 40);
    const ctx = buf
      .subarray(s, e)
      .toString("utf8")
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, (m) => `<0x${m.charCodeAt(0).toString(16).padStart(2, "0")}>`)
      .replace(/\n/g, " ");
    findings.push({ file: f, offset: i, byte: buf[i]!, context: ctx });
    if (findings.length > 200) break;
  }
}

console.log(`control-byte check: ${files.length} files across ${ROOTS.length} org surfaces`);

if (findings.length === 0) {
  console.log("OK: no stray control bytes.");
  process.exit(0);
}

console.log(`\nFAIL: ${findings.length} stray control byte(s):\n`);
for (const f of findings) {
  console.log(`  ${f.file} @ ${f.offset}  0x${f.byte.toString(16).padStart(2, "0")}`);
  console.log(`    ${f.context}`);
}
console.log(
  "\nLikely cause: a literal backslash written through a non-raw string in a scripted edit.\n" +
    "Repair by editing the raw BYTES — a grep or Edit for the visible text will not match.\n" +
    "Prevention: compose backslashes with chr(92), use raw strings, or use the Edit tool.",
);
process.exit(1);
