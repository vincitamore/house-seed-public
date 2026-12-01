// The house's push gates, run against a range of commits (old -> new):
//   1. context/current-state.md body: refused when over 6,000 words AND larger than before.
//   2. context/lex-domus.md: refused when over 3,000 words AND larger than before (the Law is loaded
//      whole at every session start).
//   3. The prompt surface (skills, subagents, CLAUDE.md, the memory index): refused when a changed
//      surface carries skill-lint errors.
// Shrinking always passes, so an over-budget file can always be pushed on its way down.
//
//   bun scripts/git-hooks/house-gates.ts <old-sha|0000…> <new-sha>
// Called by scripts/git-hooks/pre-push (refuses the push) and .github/workflows/house-gates.yml
// (records the verdict on GitHub, which has no server-side refusal).
const ZERO = /^0+$/;
const [oldSha, newSha] = process.argv.slice(2);
if (!newSha) { console.error("usage: house-gates.ts <old> <new>"); process.exit(64); }

const git = (...a: string[]) => {
  const r = Bun.spawnSync(["git", ...a]);
  return { ok: r.exitCode === 0, out: r.stdout.toString() };
};
const show = (sha: string, file: string) => (ZERO.test(sha) ? null : (git("show", `${sha}:${file}`).ok ? git("show", `${sha}:${file}`).out : null));
const words = (s: string | null) => (s ? s.split(/\s+/).filter(Boolean).length : 0);
const body = (s: string | null) => {
  if (!s) return null;
  const m = s.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n/);
  return m ? s.slice(m[0].length) : s;
};

const refusals: string[] = [];

const csOld = words(body(show(oldSha, "context/current-state.md")));
const csNew = words(body(show(newSha, "context/current-state.md")));
if (csNew > 6000 && csNew > csOld) {
  refusals.push(
    `current-state budget: the body would be ${csNew} words (budget 6000; it was ${csOld}). Over budget the file may only shrink.\n` +
    `  Plan the migration (read-only): bun run scripts/current-state-migrate.ts\n` +
    `  then: bun run scripts/current-state-migrate.ts --apply --confirm --sections <dates> --digest <file> --commit`,
  );
}

const lexOld = words(show(oldSha, "context/lex-domus.md"));
const lexNew = words(show(newSha, "context/lex-domus.md"));
if (lexNew > 3000 && lexNew > lexOld) {
  refusals.push(`lex-domus budget: the Law would be ${lexNew} words (cap 3000; it was ${lexOld}). Move detail into the codex or the apparatus (linked, not loaded).`);
}

const SURFACE = /^(\.claude\/skills\/[^/]+\/SKILL\.md|CLAUDE\.md|memory\/claude-code\/MEMORY\.md|scripts\/claude-code\/agents\/[^/]+\.md)$/;
const range = ZERO.test(oldSha) ? ["show", "--name-only", "--format=", newSha] : ["diff", "--name-only", oldSha, newSha];
const changed = git(...range).out.split("\n").map((s) => s.trim()).filter((p) => SURFACE.test(p));
// The lint reads the working copy, because it resolves each file's links against the house around
// it. A pre-push of the checked-out branch and the CI checkout both stand at the pushed tip.
if (changed.length && git("rev-parse", "HEAD").out.trim() !== newSha) {
  console.warn(`house gates: HEAD is not ${newSha.slice(0, 12)}; skill-lint checks the working copy`);
}
for (const f of changed) {
  if (show(newSha, f) === null) continue; // deleted in this push
  const r = Bun.spawnSync(["bun", "scripts/skill-lint/lint.ts", "--file", f]);
  const out = r.stdout.toString() + r.stderr.toString();
  if (r.exitCode !== 0) refusals.push(`skill-lint: ${f} carries errors:\n${out.trim().split("\n").slice(0, 12).map((l) => "  " + l).join("\n")}`);
}

if (refusals.length) {
  console.error(`house gates: REFUSED\n\n${refusals.join("\n\n")}\n\nYour commits are intact locally.`);
  process.exit(1);
}
console.log("house gates: clean");
