// Plants the house: names it, names its operator, points machine paths at this tree, re-derives
// AGENTS.md, and wires the push gates. Run once, from the house root, after cloning:
//
//   bun scripts/house-init.ts --house <name> --operator <name> [--no-law]
//
// It replaces the {{HOUSE}}, {{OPERATOR}}, {{SEED_DATE}} and {{HOUSE_ROOT}} placeholders in the
// files that carry them, regenerates AGENTS.md from the CLAUDE.md it just filled, sets
// `core.hooksPath` to scripts/git-hooks, and prints what is left to do.
// `--no-law` plants the house with the principle lattice and without the Law: it removes
// context/lex-domus*.md, the Law's block from CLAUDE.md (between the law:begin/law:end markers), and
// the copies of the Law derived into the rule directories.
// Re-running is safe: once a placeholder is filled or the Law removed there is nothing left to do.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const arg = (flag: string) => {
  const i = process.argv.indexOf(flag);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const house = arg("--house");
const operator = arg("--operator");
const noLaw = process.argv.includes("--no-law");
if (!house || !operator) {
  console.error("usage: bun scripts/house-init.ts --house <name> --operator <name> [--no-law]");
  console.error("  the house name names the tree for what happens in it (a phenomenon or a work),");
  console.error("  not after a person; the operator is the one who has care of the house.");
  console.error("  --no-law plants the lattice without the Law (the covenant and its canons).");
  process.exit(64);
}

const today = new Date().toISOString().slice(0, 10);
const values: Record<string, string> = {
  "{{HOUSE}}": house,
  "{{OPERATOR}}": operator,
  "{{SEED_DATE}}": today,
  "{{HOUSE_ROOT}}": ROOT.replaceAll("\\", "/"),
};
const FILES = [
  "CLAUDE.md", "README.md", ".mcp.json", ".codex/config.toml",
  "context/current-state.md", "context/previous-state.md", "context/voice.md", "context/project-map.md",
];

let changed = 0;
for (const f of FILES) {
  const p = join(ROOT, f);
  if (!existsSync(p)) continue;
  const before = readFileSync(p, "utf8");
  let after = before;
  for (const [k, v] of Object.entries(values)) after = after.split(k).join(v);
  if (after !== before) { writeFileSync(p, after, "utf8"); changed++; console.log(`filled   ${f}`); }
}

if (noLaw) {
  for (const f of [
    "context/lex-domus.md", "context/lex-domus-codex.md", "context/lex-domus-apparatus.md",
    ".cursor/rules/lex-domus.mdc", ".grok/rules/lex-domus.md", ".amore/rules/lex-domus.md",
  ]) {
    const p = join(ROOT, f);
    if (existsSync(p)) { rmSync(p); console.log(`removed  ${f}`); }
  }
  const claude = join(ROOT, "CLAUDE.md");
  const before = readFileSync(claude, "utf8");
  const after = before.replace(/<!-- law:begin[^>]*-->\r?\n[\s\S]*?<!-- law:end -->\r?\n(\r?\n)?/g, "");
  if (after !== before) { writeFileSync(claude, after, "utf8"); console.log("removed  the Law's block from CLAUDE.md"); }
  const cs = join(ROOT, "context/current-state.md");
  if (existsSync(cs)) {
    const s = readFileSync(cs, "utf8");
    const t = s.replace("lattice, Law (covenant not yet given), ", "lattice (planted without the Law), ");
    if (t !== s) writeFileSync(cs, t, "utf8");
  }
}

// AGENTS.md is derived from the CLAUDE.md just filled, so it follows in the same act: a harness
// that reads it must not meet the unplanted template.
const py = process.platform === "win32" ? "python" : "python3";
let derived = false;
try {
  derived = Bun.spawnSync([py, join(ROOT, "scripts/sync-agents-md.py")], { cwd: ROOT, env: { ...process.env, ORG_ROOT: ROOT } }).exitCode === 0;
} catch { /* no Python on PATH: the line below says what to run */ }
console.log(derived ? "derived  AGENTS.md" : `FAILED   AGENTS.md is stale; run: ${py} scripts/sync-agents-md.py`);

const hooks = Bun.spawnSync(["git", "-C", ROOT, "config", "core.hooksPath", "scripts/git-hooks"]);
console.log(hooks.exitCode === 0 ? "wired    git push gates (core.hooksPath = scripts/git-hooks)" : "FAILED   could not set core.hooksPath");
if (process.platform !== "win32") Bun.spawnSync(["chmod", "+x", join(ROOT, "scripts/git-hooks/pre-push")]);

const left = Bun.spawnSync(["git", "-C", ROOT, "grep", "-l", "{{HOUSE\\|{{OPERATOR\\|{{SEED_DATE\\|{{HOUSE_ROOT", "--", ":!scripts/house-init.ts", ":!ONBOARDING.md"]).stdout.toString().trim();
if (left) console.log(`\nplaceholders still present in:\n${left}`);

console.log(`\n${changed} file(s) filled.`);
console.log("Next (ONBOARDING.md, Part 1 step 4): wire the seats you run, any one or several.");
console.log(`  ${py} scripts/antigravity/install-seat.py       # Antigravity CLI`);
console.log(`  ${py} scripts/claude-code/install-seat.py       # Claude Code; then: bun scripts/link-agent-memory.ts`);
console.log(`  ${py} scripts/omp/install-seat.py               # OMP`);
console.log(`  ${py} scripts/tern/install-seat.py              # Tern`);
console.log("  Codex, Cursor, Grok Build, Hermes and Muse are wired from the tree: ONBOARDING.md has each one's step.");
console.log("Then, for every seat:");
console.log("  bun scripts/cron/install.ts                      # the nightly lint, sweep and index jobs");
console.log("  commit and push this change.");
const bunBin = join(process.env.HOME || process.env.USERPROFILE || "", ".bun", "bin");
if (!(process.env.PATH || "").toLowerCase().includes(bunBin.toLowerCase())) {
  console.log(`\nnote: ${bunBin} is not on your PATH yet (bun link puts regula and vitrum there; see ONBOARDING.md part 1 step 2).`);
}
