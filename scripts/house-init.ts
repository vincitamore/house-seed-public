// Plants the house: names it, names its operator, points machine paths at this tree, re-derives
// AGENTS.md, and wires the push gates. Run once, from the house root, after cloning:
//
//   bun scripts/house-init.ts --house <name> --operator <name> [--no-law]
//
// It replaces the {{HOUSE}}, {{OPERATOR}}, {{SEED_DATE}} and {{HOUSE_ROOT}} placeholders in the
// files that carry them, regenerates AGENTS.md from the CLAUDE.md it just filled, sets
// `core.hooksPath` to scripts/git-hooks, and prints what is left to do.
// `--no-law` plants the house with the principle lattice and without the Law: it removes
// context/lex-domus*.md, the Law's block from CLAUDE.md (between the law:begin/law:end markers), the
// copies of the Law derived into the rule directories, and the skills' and subagents' citations of it.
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
const py = process.platform === "win32" ? "python" : "python3";
const values: Record<string, string> = {
  "{{HOUSE}}": house,
  "{{OPERATOR}}": operator,
  "{{SEED_DATE}}": today,
  "{{HOUSE_ROOT}}": ROOT.replaceAll("\\", "/"),
  "{{PYTHON}}": py,
};
const FILES = [
  "CLAUDE.md", "README.md", ".mcp.json", ".codex/config.toml", ".codex/hooks.json",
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
  const codexHooks = join(ROOT, ".codex/hooks.json");
  if (existsSync(codexHooks)) {
    try {
      const parsed = JSON.parse(readFileSync(codexHooks, "utf8"));
      const groups = parsed?.hooks?.SessionStart;
      if (Array.isArray(groups)) {
        let stripped = false;
        for (const group of groups) {
          if (Array.isArray(group?.hooks)) {
            const next = group.hooks.filter((h: { command?: string }) => !String(h?.command ?? "").includes("load-lex-domus.py"));
            if (next.length !== group.hooks.length) {
              group.hooks = next;
              stripped = true;
            }
          }
        }
        if (stripped) {
          writeFileSync(codexHooks, JSON.stringify(parsed, null, 2) + "\n", "utf8");
          console.log("updated  .codex/hooks.json (removed load-lex-domus.py)");
        }
      }
    } catch { /* keep file intact if edited by hand */ }
  }
  // The skills and subagents cite the Law. Without it, a link to the Law points at nothing (skill-lint
  // reports each one) and a line naming it as what governs is not true of this house, so both are cut
  // and the sentence around them kept. A rule that only notes it came from the Law keeps the note: the
  // rule itself is written out where it stands. A link this misses, because its text has since changed,
  // still shows in the nightly skill-lint.
  const lawCitations: Record<string, [string | RegExp, string][]> = {
    ".claude/skills/writing/SKILL.md": [
      [/ \(\[\[context\/lex-domus[^\]]*\]\][^)]*\)/g, ""],
      ["The lattice floor and `Lex domus` govern aim.", "The lattice floor governs aim."],
    ],
    "scripts/claude-code/agents/architect.md": [["; `context/lex-domus.md` holds the Law of the house", ""]],
    "scripts/claude-code/agents/reviewer.md": [
      [" and Law (`context/lex-domus.md`)", ""],
      ["Which glyphs, borders, or *Lex domus* canons govern", "Which glyphs or borders govern"],
    ],
  };
  for (const [f, edits] of Object.entries(lawCitations)) {
    const p = join(ROOT, f);
    if (!existsSync(p)) continue;
    const before = readFileSync(p, "utf8");
    const after = edits.reduce((s, [from, to]) => (typeof from === "string" ? s.replaceAll(from, to) : s.replace(from, to)), before);
    if (after !== before) { writeFileSync(p, after, "utf8"); console.log(`updated  ${f} (removed its Law citations)`); }
  }
}

if (process.platform === "win32") {
  const museManifest = join(ROOT, "scripts/muse/plugin/.muse-plugin/plugin.json");
  if (existsSync(museManifest)) {
    const before = readFileSync(museManifest, "utf8");
    const after = before.replaceAll('"command": ["python3",', '"command": ["python",');
    if (after !== before) {
      writeFileSync(museManifest, after, "utf8");
      console.log("updated  scripts/muse/plugin/.muse-plugin/plugin.json (python for Windows)");
    }
  }
}

// AGENTS.md is derived from the CLAUDE.md just filled, so it follows in the same act: a harness
// that reads it must not meet the unplanted template.
let derived = false;
try {
  derived = Bun.spawnSync([py, join(ROOT, "scripts/sync-agents-md.py")], { cwd: ROOT, env: { ...process.env, ORG_ROOT: ROOT } }).exitCode === 0;
} catch { /* no Python on PATH: the line below says what to run */ }
console.log(derived ? "derived  AGENTS.md" : `FAILED   AGENTS.md is stale; run: ${py} scripts/sync-agents-md.py`);

const hooks = Bun.spawnSync(["git", "-C", ROOT, "config", "core.hooksPath", "scripts/git-hooks"]);
console.log(hooks.exitCode === 0 ? "wired    git push gates (core.hooksPath = scripts/git-hooks)" : "FAILED   could not set core.hooksPath");
if (process.platform !== "win32") Bun.spawnSync(["chmod", "+x", join(ROOT, "scripts/git-hooks/pre-push")]);

const left = Bun.spawnSync(["git", "-C", ROOT, "grep", "-l", "{{HOUSE\\|{{OPERATOR\\|{{SEED_DATE\\|{{HOUSE_ROOT\\|{{PYTHON", "--", ":!scripts/house-init.ts", ":!ONBOARDING.md"]).stdout.toString().trim();
if (left) console.log(`\nplaceholders still present in:\n${left}`);

console.log(`\n${changed} file(s) filled.`);
console.log("Next (ONBOARDING.md, Part 1 steps 4-6): wire your seats, install regula/vitrum, and index qmd.");
console.log(`  ${py} scripts/antigravity/install-seat.py       # Antigravity CLI`);
console.log(`  ${py} scripts/claude-code/install-seat.py       # Claude Code; then: bun scripts/link-agent-memory.ts`);
console.log(`  ${py} scripts/omp/install-seat.py               # OMP`);
console.log(`  ${py} scripts/tern/install-seat.py              # Tern`);
console.log("  Codex (.codex/hooks.json + .codex/config.toml), Cursor, Grok Build, Hermes and Muse are wired from the tree.");
console.log("Then, for every seat:");
console.log("  (cd instruments/vitrum && pnpm install && cd packages/cli && bun link)   # regula + vitrum CLIs");
console.log("  bun scripts/cron/install.ts                      # nightly lint, sweep and index jobs");
console.log("  register qmd collections and run detached qmd embed (ONBOARDING.md step 6)");
console.log("  commit and push this change.");
const bunBin = join(process.env.HOME || process.env.USERPROFILE || "", ".bun", "bin");
if (!(process.env.PATH || "").toLowerCase().includes(bunBin.toLowerCase())) {
  console.log(`\nnote: ${bunBin} is not on your PATH yet (bun link puts regula and vitrum there; see ONBOARDING.md part 1 step 2).`);
}
