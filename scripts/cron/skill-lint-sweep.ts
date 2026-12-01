// skill-lint-sweep — the L3 sweep of the prompt surface (tasks/prompt-surface-fixtures.md).
// Runs the full lint (text + tree rules) over every skill, subagent, CLAUDE.md and the memory
// index, including the surfaces the forge gate never sees: symlinked skills whose canonical
// lives in another repo (agora, amore-build, slopcannon-dev, slopcannon-hq), the seat-local
// ~/.claude/agents, and the tree rules (dangling references) the gate cannot run.
// Writes ONE capture when errors exist; an unchanged error set is never captured twice.
// Report-only: it moves and edits nothing.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const ROOT = join(dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..", "..");
const r = spawnSync("bun", ["scripts/skill-lint/lint.ts", "--json"], { cwd: ROOT, encoding: "utf-8", maxBuffer: 64 * 1024 * 1024, timeout: 10 * 60_000 });
let findings: { file: string; line: number; rule: string; severity: string; message: string }[] = [];
try { findings = JSON.parse(r.stdout || "[]"); } catch {
  console.log(`FAIL skill-lint did not return JSON (exit ${r.status}): ${(r.stderr || "").slice(0, 400)}`);
  process.exit(1);
}
const errors = findings.filter((f) => f.severity === "error");
const warns = findings.length - errors.length;
console.log(`${errors.length} error(s), ${warns} warning(s)`);
if (!errors.length) process.exit(0);

// digest over rule+file+message (not line numbers: an edit above a finding must not re-capture it)
const digest = createHash("sha256").update(errors.map((e) => `${e.file}|${e.rule}|${e.message}`).sort().join("\n")).digest("hex").slice(0, 12);
const capDir = join(ROOT, "inbox", "captures");
mkdirSync(capDir, { recursive: true });
const openFiles = readdirSync(capDir).filter((f) => f.endsWith("-skill-lint-sweep.md")).sort();
const dup = openFiles.find((f) => readFileSync(join(capDir, f), "utf-8").includes(`digest: ${digest}`));
if (dup) { console.log(`unchanged error set already captured in inbox/captures/${dup}; nothing written`); process.exit(0); }

const byFile = new Map<string, typeof errors>();
for (const e of errors) (byFile.get(e.file) ?? byFile.set(e.file, []).get(e.file)!).push(e);
const date = new Date().toISOString().slice(0, 10);
const targetFile = openFiles[openFiles.length - 1] ?? `${date}-skill-lint-sweep.md`;
const sections = [...byFile].sort((a, b) => b[1].length - a[1].length).map(([file, es]) =>
  `## ${file} (${es.length})\n\n${es.map((e) => `- :${e.line} [${e.rule}] ${e.message}`).join("\n")}\n`);
const body = `---\ntype: inbox\ncreated: ${date}\nsource: cron\ntags: [cron, skill-lint, prompt-surface, drift, maintenance]\ndigest: ${digest}\n---\n\n` +
  `# skill-lint: ${errors.length} error(s) across ${byFile.size} prompt-surface file(s) (${date})\n\n` +
  `Written by \`scripts/cron/skill-lint-sweep.ts\` (report-only). Each is a secret, a dangling reference ` +
  `(a moved note names its new location), a retired token or a pinned model name. Fix in a session; ` +
  `a skill homed in another repo is fixed in that repo. Doctrine: [[tasks/prompt-surface-fixtures]].\n\n` +
  sections.join("\n");
writeFileSync(join(capDir, targetFile), body);
console.log(`capture -> inbox/captures/${targetFile}`);
process.exit(0);
