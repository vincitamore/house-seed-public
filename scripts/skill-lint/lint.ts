#!/usr/bin/env bun
/**
 * skill-lint: structural checks over the prompt surface (skills, subagents, CLAUDE.md,
 * the memory index). Two rule families:
 *
 *   text rules  rules.tsv + retired.tsv + models.tsv. Pure functions of one file's text,
 *               so the forge gate (skill-lint-gate.sh, BusyBox) applies the same rules
 *               from the same files. Both severities are ratcheted per file at the forge.
 *   tree rules  dangling references (paths, Rust symbols, skills, wikilinks, agent skill
 *               lists). They need the full working tree, so they run here only: the edit
 *               hook, the cron sweep and by hand.
 *
 * Usage:
 *   bun scripts/skill-lint/lint.ts                  all surfaces, human report
 *   bun scripts/skill-lint/lint.ts --file <path>…   named files only
 *   bun scripts/skill-lint/lint.ts --json           machine report
 *   bun scripts/skill-lint/lint.ts --counts         "<error> <warn> <path>" per file (text rules only)
 *   bun scripts/skill-lint/lint.ts --text-only      skip tree rules
 * Exit: 1 when any error-severity finding is present, else 0.
 */
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { spawnSync } from "node:child_process";

export const OPUS = resolve(import.meta.dir, "..", "..");
const HERE = import.meta.dir;

export type Severity = "error" | "warn";
export interface Finding {
  file: string; // display path (opus-relative, or ~/… for seat-local surfaces)
  line: number; // 1-based
  rule: string;
  severity: Severity;
  message: string;
  text: string;
}

// ---------------------------------------------------------------- registries

interface TextRule { id: string; severity: Severity; re: RegExp; scope: "all" | "prose"; allow: RegExp | null }

/** Map the two POSIX classes the shared ERE subset uses onto JS. */
export function ereToJs(src: string): string {
  return src.replaceAll("[:alnum:]", "a-zA-Z0-9").replaceAll("[:space:]", " \\t");
}

function tsvRows(file: string): string[][] {
  return readFileSync(join(HERE, file), "utf8")
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.startsWith("#"))
    .map((l) => l.split("\t"));
}

export function loadTextRules(): TextRule[] {
  return tsvRows("rules.tsv").map(([id, severity, flags, scope, pattern, allow]) => {
    if (!id || !pattern) throw new Error(`rules.tsv: malformed row for ${id}`);
    const f = flags === "i" ? "i" : "";
    return {
      id,
      severity: severity as Severity,
      scope: scope === "prose" ? "prose" : "all",
      re: new RegExp(ereToJs(pattern), f),
      allow: allow && allow !== "-" ? new RegExp(ereToJs(allow), "i") : null,
    };
  });
}

export function loadRetired(): { allow: RegExp; tokens: { token: string; replaced: string }[] } {
  let allow = /$^/;
  const tokens: { token: string; replaced: string }[] = [];
  for (const [a, b] of tsvRows("retired.tsv")) {
    if (a === "@allow") allow = new RegExp(ereToJs(b), "i");
    else tokens.push({ token: a, replaced: b });
  }
  return { allow, tokens };
}

export function loadModels(): Map<string, { status: string; successor: string }> {
  const m = new Map<string, { status: string; successor: string }>();
  for (const [id, status, successor] of tsvRows("models.tsv")) m.set(id, { status, successor });
  return m;
}

const MODEL_ID = /claude-(opus|sonnet|haiku|fable|mythos)-[0-9][0-9a-z-]*[0-9a-z]/g;

// ---------------------------------------------------------------- surfaces

export interface Surface { path: string; display: string }

export function allSurfaces(): Surface[] {
  const out: Surface[] = [];
  const skills = join(OPUS, ".claude", "skills");
  for (const d of readdirSync(skills).sort()) {
    const p = join(skills, d, "SKILL.md");
    if (existsSync(p)) out.push({ path: p, display: `.claude/skills/${d}/SKILL.md` });
  }
  // subagents: the tree copy is canonical (install-seat derives ~/.claude/agents from it)
  const agents = join(OPUS, "scripts", "claude-code", "agents");
  if (existsSync(agents))
    for (const f of readdirSync(agents).sort())
      if (f.endsWith(".md")) out.push({ path: join(agents, f), display: `scripts/claude-code/agents/${f}` });
  for (const rel of [
    "CLAUDE.md",
    "memory/claude-code/MEMORY.md",
    "context/lex-domus.md",
    "context/lex-domus-codex.md",
    "context/lex-domus-latina.md",
    "context/lex-domus-apparatus.md",
    "context/principle-lattice.md",
  ]) {
    const p = join(OPUS, rel);
    if (existsSync(p)) out.push({ path: p, display: rel });
  }
  return out;
}

export function displayFor(p: string): string {
  const abs = resolve(p);
  const home = join(homedir(), ".claude");
  if (abs.startsWith(home)) return "~/.claude/" + relative(home, abs).split(sep).join("/");
  return relative(OPUS, abs).split(sep).join("/");
}

/** Is this path a canonical statutory/lattice document exempt from mutable-prompt history-* warnings (Lex domus II.4, II.15)? */
function isStatutorySurface(display: string): boolean {
  return (
    display === "context/principle-lattice.md" ||
    display === "context/principle-lattice-latina.md" ||
    /^context\/lex-domus(?:-[a-z]+)?\.md$/.test(display)
  );
}

/** Is this path part of the prompt surface the lint governs? (edit hook uses this) */
export function isSurface(p: string): boolean {
  const d = displayFor(p);
  return (
    /^\.claude\/skills\/[^/]+\/SKILL\.md$/.test(d) ||
    /^~\/\.claude\/agents\/[^/]+\.md$/.test(d) ||
    /^scripts\/claude-code\/agents\/[^/]+\.md$/.test(d) ||
    d === "CLAUDE.md" ||
    d === "memory/claude-code/MEMORY.md" ||
    isStatutorySurface(d) ||
    /(^|\/)skills\/[^/]+\/SKILL\.md$/.test(p.split(sep).join("/")) // a symlinked skill's real path
  );
}

// ---------------------------------------------------------------- text rules

let _rules: TextRule[] | null = null;
let _retired: ReturnType<typeof loadRetired> | null = null;
let _models: ReturnType<typeof loadModels> | null = null;

export function textFindings(text: string, display: string): Finding[] {
  _rules ??= loadTextRules();
  _retired ??= loadRetired();
  _models ??= loadModels();
  const out: Finding[] = [];
  const lines = text.split(/\r?\n/);
  let inFence = false;
  lines.forEach((raw, i) => {
    const line = raw;
    const fenceLine = /^\s*```/.test(line);
    const prose = !inFence && !fenceLine;
    if (fenceLine) inFence = !inFence;
    const push = (rule: string, severity: Severity, message: string) =>
      out.push({ file: display, line: i + 1, rule, severity, message, text: line.trim().slice(0, 200) });

    const statutory = isStatutorySurface(display);
    for (const r of _rules!) {
      if (statutory && r.severity === "warn" && r.id.startsWith("history-")) continue;
      if (r.scope === "prose" && !prose) continue;
      if (!r.re.test(line)) continue;
      if (r.allow && r.allow.test(line)) continue;
      push(r.id, r.severity, r.id);
    }
    if (!_retired!.allow.test(line)) {
      const low = line.toLowerCase();
      for (const t of _retired!.tokens)
        if (low.includes(t.token.toLowerCase()))
          push("retired-token", "error", `retired: ${t.token} → ${t.replaced}`);
    }
    for (const m of line.matchAll(MODEL_ID)) {
      const reg = _models!.get(m[0]);
      if (!reg) push("model-unknown", "error", `model id ${m[0]} is not in models.tsv`);
      else if (reg.status === "superseded") push("model-superseded", "warn", `${m[0]} superseded by ${reg.successor}`);
    }
  });
  return out;
}

export function countFindings(fs: Finding[]): { error: number; warn: number } {
  let error = 0, warn = 0;
  for (const f of fs) f.severity === "error" ? error++ : warn++;
  return { error, warn };
}

// ---------------------------------------------------------------- tree rules

const BUILTINS = new Set(
  ("help clear compact config model init loop schedule claude-api code-review simplify security-review review " +
    "fewer-permission-prompts run tui memory agents hooks mcp permissions resume status cost doctor login logout " +
    "bug vim terminal-setup ide add-dir export context statusline output-style plugin artifacts workflows " +
    "keybindings-help update-config dataviz skill-doctor rewind usage").split(" "),
);

let _skillNames: Set<string> | null = null;
function skillNames(): Set<string> {
  if (_skillNames) return _skillNames;
  _skillNames = new Set(readdirSync(join(OPUS, ".claude", "skills")));
  const user = join(homedir(), ".claude", "skills");
  if (existsSync(user)) for (const s of readdirSync(user)) _skillNames.add(s);
  return _skillNames;
}

function retiredAllow(): RegExp {
  _retired ??= loadRetired();
  return _retired.allow;
}

/** A dangling path whose file still exists under another folder: the lifecycle moved it
 *  (inbox/<type>/ → resolved/, tasks/ → completed/ …). Returns the new opus path or null. */
let _mdPaths: Map<string, string[]> | null = null;
export function suffixExists(rel: string): boolean {
  movedTo(rel); // builds the index
  const want = "/" + rel.replace(/^(\.\.\/)+/, "").toLowerCase() + ".md";
  for (const paths of _mdPaths!.values()) for (const p of paths) if (("/" + p.toLowerCase()).endsWith(want)) return true;
  return false;
}

export function movedTo(rel: string): string | null {
  if (!_mdPaths) {
    _mdPaths = new Map();
    const r = spawnSync("rg", ["--files", "-g", "*.md", "-g", "!node_modules", "-g", "!projects/**", "."], {
      cwd: OPUS, encoding: "utf8", maxBuffer: 256 * 1024 * 1024,
    });
    for (const p of (r.stdout || "").split(/\r?\n/).filter(Boolean)) {
      const norm = p.replace(/\\/g, "/").replace(/^\.\//, "");
      const base = norm.split("/").pop()!.replace(/\.md$/, "").toLowerCase();
      (_mdPaths.get(base) ?? _mdPaths.set(base, []).get(base)!).push(norm);
    }
  }
  const base = rel.split("/").pop()!.replace(/\.md$/, "").toLowerCase();
  const hits = _mdPaths.get(base);
  return hits && hits.length === 1 ? hits[0] : hits && hits.length > 1 ? hits.join(" | ") : null;
}

let _mdIndex: Set<string> | null = null;
function mdBasenames(): Set<string> {
  if (_mdIndex) return _mdIndex;
  const r = spawnSync("rg", ["--files", "-g", "*.md", "--no-ignore-vcs", "-g", "!node_modules", "-g", "!target", "."], {
    cwd: OPUS, encoding: "utf8", maxBuffer: 256 * 1024 * 1024,
  });
  _mdIndex = new Set(
    (r.stdout || "").split(/\r?\n/).filter(Boolean).map((p) => p.split(/[\\/]/).pop()!.replace(/\.md$/, "").toLowerCase()),
  );
  return _mdIndex;
}

function gitRoot(dir: string): string | null {
  let d = dir;
  for (let i = 0; i < 12; i++) {
    if (existsSync(join(d, ".git"))) return d;
    const up = dirname(d);
    if (up === d) return null;
    d = up;
  }
  return null;
}

function frontmatter(text: string): Record<string, string> {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const out: Record<string, string> = {};
  if (!m) return out;
  for (const l of m[1].split(/\r?\n/)) {
    const kv = l.match(/^([A-Za-z_-]+):\s*(.*)$/);
    if (kv) out[kv[1]] = kv[2].trim();
  }
  return out;
}

function listField(v: string | undefined): string[] {
  if (!v) return [];
  return v.replace(/^\[|\]$/g, "").split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
}

/** Directories a skill's relative references may resolve against. */
/**
 * Where a surface's relative references resolve. `home` is the repo the surface's real
 * file lives in (opus, or the amore house / agora repo for a symlinked skill); a
 * `projects/X` mention resolves against home first, then opus; `../X` names a sibling
 * repo of home; frontmatter `root:` declares roots outright.
 */
export function rootsFor(path: string, text: string): { home: string; roots: string[]; projectRoots: string[]; absentRoots: string[] } {
  const real = realpathSync(path);
  const home = resolve(gitRoot(dirname(real)) ?? OPUS);
  const fm = frontmatter(text);
  const projectRoots = new Set<string>();
  // A root the surface declares (frontmatter `root:`) or names (`projects/X`) that is not on this
  // seat: a project not cloned here. Paths relative to it cannot be judged on this seat.
  const absentRoots = new Set<string>();
  const addDir = (p: string) => { if (existsSync(p) && statSync(p).isDirectory()) { projectRoots.add(resolve(p)); return true; } return false; };
  for (const r of listField(fm["root"])) addDir(resolve(home, r)) || addDir(resolve(OPUS, r)) || absentRoots.add(r);
  for (const m of text.matchAll(/(?:^|[\s`(\[])(projects\/[A-Za-z0-9._-]+)/g))
    if (!existsSync(join(home, m[1])) && !existsSync(join(OPUS, m[1]))) absentRoots.add(m[1]);
  for (const m of text.matchAll(/(?:^|[\s`(\[])((?:projects|instruments)\/[A-Za-z0-9._-]+)/g))
    addDir(join(home, m[1])) || addDir(join(OPUS, m[1]));
  for (const m of text.matchAll(/(?:^|[\s`(\[])\.\.\/([A-Za-z0-9._-]+)/g)) addDir(join(home, "..", m[1]));
  const name = fm["name"];
  if (name) addDir(join(home, "projects", name)) || addDir(join(OPUS, "projects", name));
  if (home !== resolve(OPUS)) projectRoots.add(home);
  // A checkout of someone else's repo (an upstream clone) is not evidence of what exists:
  // it may sit on an old branch while the skill describes current main. Judge only
  // repos the house owns.
  const owned = [...projectRoots].filter(houseOwned);
  const roots = [home, OPUS, dirname(real), dirname(path), ...owned].map((r) => resolve(r));
  return { home, roots: [...new Set(roots)], projectRoots: owned, absentRoots: [...absentRoots] };
}

const _owned = new Map<string, boolean>();
function houseOwned(dir: string): boolean {
  const repo = gitRoot(dir);
  if (!repo || resolve(repo) === resolve(OPUS)) return true; // plain dir inside opus, or opus itself
  if (_owned.has(repo)) return _owned.get(repo)!;
  const r = spawnSync("git", ["-C", repo, "remote", "-v"], { encoding: "utf8" });
  const out = r.stdout || "";
  const ok = !out.trim(); // a repo this house owns; cloned projects in projects/ may sit on an older commit
  _owned.set(repo, ok);
  return ok;
}

const GENERIC = new Set(["src", "tests", "test", "docs", "doc", "app", "lib", "scripts", "config", "public", "worker",
  "hooks", "patches", "audit", "packages", "bin", "data", "Packages", "assets", "examples", "spec", ".github"]);
const CODE_EXT = /^[\w-]+\.(rs|ts|tsx|mjs|py|go|scm|bend|sh|ps1)$/;
const _files = new Map<string, Set<string>>();
function fileNamed(root: string, name: string): boolean {
  if (!_files.has(root)) {
    const r = spawnSync("rg", ["--files", "-g", "!target", "-g", "!node_modules", "."], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
    _files.set(root, new Set((r.stdout || "").split(/\r?\n/).filter(Boolean).map((p) => p.split(/[\\/]/).pop()!.toLowerCase())));
  }
  return _files.get(root)!.has(name.toLowerCase());
}
const DATA_EXT =/\.(jsonl|sqlite|db|log|lock|pid|halt|png|jpg|gif|csv)$/i;

const OPUS_TOP = new Set(["context", "tasks", "inbox", "knowledge", "reminders", "residents", "forge", "graph",
  "archive", "templates", "scripts", "instruments", "memory", ".claude", ".grok", ".codex", ".cursor"]);
const RUNTIME_SEGS = new Set([".git", "state", "locks", "cache", ".cache", ".tmp", "tmp", "logs", "log", "out",
  "dist", "build", "target", "node_modules", "scratch", ".stele", "output", "handles", "sessions"]);

const PLACEHOLDER = /[<>{}*$…|]|\.\.\.|NNN|YYYY|XXX|\bfoo\b|example|(^|[-_/])N(\.|$)|\bx-/i;

function candidatePath(tok: string): string | null {
  let t = tok.trim().replace(/^\.\//, "");
  t = t.replace(/::[\w:]+$/, "").replace(/#.*$/, "").replace(/:\d+(-\d+)?$/, "").replace(/[.,;:)]+$/, "");
  if (!t.includes("/") || /\s/.test(t) || t.includes("://")) return null;
  if (/^([/~$-]|[A-Za-z]:)/.test(t) || PLACEHOLDER.test(t)) return null;
  if (!/^[\w.@+-]+(\/[\w.@+-]+)*\/?$/.test(t)) return null;
  return t.replace(/\/$/, "");
}

function existsAny(roots: string[], rel: string): boolean {
  return roots.some((r) => existsSync(join(r, rel)) || existsSync(join(r, rel + ".md")) || leafByPrefix(join(r, rel)));
}

/** An extensionless leaf written as a module or package reference: `lib/email` for
 *  lib/email.ts, `patches/@deck.gl__core` for patches/@deck.gl__core@9.3.2.patch. */
function leafByPrefix(abs: string): boolean {
  const dir = dirname(abs), leaf = abs.slice(dir.length + 1);
  if (!leaf || /\.[A-Za-z0-9]+$/.test(leaf) || !existsSync(dir)) return false;
  try { return readdirSync(dir).some((f) => f.startsWith(leaf + ".") || f.startsWith(leaf + "@")); } catch { return false; }
}

const _symCache = new Map<string, boolean>();
function symbolExists(root: string, sym: string): boolean {
  const key = root + "\0" + sym;
  if (_symCache.has(key)) return _symCache.get(key)!;
  const r = spawnSync("rg", ["-q", "-w", "-g", "*.rs", "-g", "!target", sym, "."], { cwd: root, encoding: "utf8" });
  const ok = r.status === 0;
  _symCache.set(key, ok);
  return ok;
}

export function treeFindings(path: string, text: string, display: string): Finding[] {
  const out: Finding[] = [];
  const { home, roots, projectRoots, absentRoots } = rootsFor(path, text);
  const rustRoots = projectRoots.filter((r) => existsSync(join(r, "Cargo.toml")));
  const fm = frontmatter(text);
  const skills = skillNames();
  const lines = text.split(/\r?\n/);
  const push = (i: number, rule: string, message: string) =>
    out.push({ file: display, line: i + 1, rule, severity: "error", message, text: lines[i].trim().slice(0, 200) });

  // agent frontmatter: skills: [a, b]
  if (fm["skills"]) {
    const i = lines.findIndex((l) => /^skills:/.test(l));
    for (const s of listField(fm["skills"])) if (!skills.has(s)) push(i, "dangling-skill", `agent preloads skill "${s}", which does not exist`);
  }

  let inFence = false;
  lines.forEach((line, i) => {
    if (/^\s*```/.test(line)) { inFence = !inFence; return; }
    if (inFence) return;
    const statesRetirement = retiredAllow().test(line);
    // wikilinks, outside inline code (`[[:space:]]` is a regex, not a link)
    const prose = line.replace(/`[^`]*`/g, "");
    for (const m of prose.matchAll(/\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g)) {
      const target = m[1].trim();
      if (target.startsWith("skill://")) {
        const s = target.slice(8);
        if (!skills.has(s) && !statesRetirement) push(i, "dangling-wikilink", `[[${target}]]: no such skill`);
        continue;
      }
      if (!/^[A-Za-z0-9_.][\w./ -]*$/.test(target) || !/[A-Za-z]{3}/.test(target) || PLACEHOLDER.test(target)) continue;
      const bare = target.replace(/\.md$/, "");
      const resolved = target.includes("/")
        ? existsAny(roots, bare) || suffixExists(bare)
        : mdBasenames().has(bare.toLowerCase().split("/").pop()!) || existsAny([dirname(realpathSync(path))], bare);
      if (resolved) continue;
      const moved = movedTo(bare);
      push(i, "dangling-wikilink", moved ? `[[${target}]] moved: now ${moved}` : `[[${target}]] resolves to no file`);
    }
    // /skill references, only where "skill" sits beside the slash name
    for (const m of line.matchAll(/`\/([a-z][a-z0-9-]*)`/g)) {
      const s = m[1];
      const near = line.slice(Math.max(0, m.index! - 12), m.index! + m[0].length + 12);
      if (!/skill/i.test(near) || statesRetirement) continue;
      if (!skills.has(s) && !BUILTINS.has(s)) push(i, "dangling-skill", `/${s} names no skill`);
    }
    // backticked paths and Rust symbols
    for (const m of line.matchAll(/`([^`\n]+)`/g)) {
      const tok = m[1];
      const sym = tok.match(/^(?:[a-z_][a-z0-9_]*::)+([a-z_][a-z0-9_]*)(?:\(\))?$/);
      if (sym && rustRoots.length && !rustRoots.some((r) => symbolExists(r, sym[1])))
        push(i, "dangling-symbol", `${tok}: no Rust item named ${sym[1]} under ${rustRoots.map(displayFor).join(", ")}`);
      const p = candidatePath(tok);
      if (!p) continue;
      if (existsAny(roots, p)) continue;
      const segs = p.split("/");
      // A path into a project not cloned on this seat, or a generic project-relative path
      // (`scripts/x.mjs`, `src/…`) in a surface whose project is not here, cannot be judged on
      // this seat: a seat never reports what it cannot measure.
      if (segs[0] === "projects" && segs[1] && absentRoots.includes(`projects/${segs[1]}`)) continue;
      if (absentRoots.length && GENERIC.has(segs[0])) continue;
      if (segs.some((s) => RUNTIME_SEGS.has(s)) || DATA_EXT.test(p)) continue; // run-time artifacts, not authored
      const parent = segs.slice(0, -1).join("/");
      if (segs[0] === "..") {
        // a sibling repo of home: judge against home only
        if (segs.length >= 2 && existsSync(join(home, parent)) && !existsSync(join(home, p)))
          push(i, "dangling-path", `${p}: no such sibling of ${displayFor(home) || "opus"}`);
        continue;
      }
      // Two strong signals only. (a) Anchored in opus's own top level, for an opus-homed
      // surface, and not a project-relative path: absence there is a fact on this seat.
      // (b) The parent directory exists under exactly the roots that could mean it and
      // the leaf does not: a rename or a removal. A bare generic parent (`src/`,
      // `tests/`) counts only when a single root has it, else the reference is ambiguous.
      const opusHomed = home === resolve(OPUS);
      const inProject = projectRoots.some((r) => existsSync(join(r, segs[0])));
      if (opusHomed && OPUS_TOP.has(segs[0]) && existsSync(join(OPUS, segs[0])) && !inProject) {
        push(i, "dangling-path", `${p} does not exist in the house tree`);
        continue;
      }
      if (segs.length < 2) {
        // a bare source-file name (`vertical_slice.rs`): judge only inside house-owned project roots
        if (CODE_EXT.test(p) && projectRoots.length && !projectRoots.some((r) => fileNamed(r, p)))
          push(i, "dangling-path", `${p}: no file of that name under ${projectRoots.map(displayFor).join(", ")}`);
        continue;
      }
      const withParent = roots.filter((r) => existsSync(join(r, parent)));
      if (withParent.length) {
        if (segs.length === 2 && GENERIC.has(parent) && withParent.length > 1) continue;
        push(i, "dangling-path", `${p}: ${parent}/ exists under ${displayFor(withParent[0]) || "opus"}, ${segs.at(-1)} does not`);
        continue;
      }
      // deepest existing prefix: two or more segments deep (`glyph/src/` exists, `bin/glyph.rs` does not)
      for (let k = segs.length - 2; k >= 2; k--) {
        const pre = segs.slice(0, k).join("/");
        const at = projectRoots.find((r) => existsSync(join(r, pre)));
        if (at) { push(i, "dangling-path", `${p}: ${pre}/ exists under ${displayFor(at)}, the rest does not`); break; }
      }
    }
  });
  return out;
}

// ---------------------------------------------------------------- driver

export function lintFile(path: string, opts: { textOnly?: boolean } = {}): Finding[] {
  const text = readFileSync(path, "utf8");
  const display = displayFor(path);
  const f = textFindings(text, display);
  if (!opts.textOnly) f.push(...treeFindings(path, text, display));
  return f.sort((a, b) => a.line - b.line);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const counts = args.includes("--counts");
  const textOnly = args.includes("--text-only") || counts;
  const files: string[] = [];
  for (let i = 0; i < args.length; i++) if (args[i] === "--file") files.push(args[++i]);
  const targets: Surface[] = files.length
    ? files.map((p) => ({ path: resolve(p), display: displayFor(p) }))
    : allSurfaces();
  const all: Finding[] = [];
  for (const s of targets) {
    const fs = lintFile(s.path, { textOnly });
    if (counts) {
      const c = countFindings(fs);
      console.log(`${c.error} ${c.warn} ${s.display}`);
    }
    all.push(...fs);
  }
  if (json) console.log(JSON.stringify(all, null, 1));
  else if (!counts) {
    for (const f of all) console.log(`${f.severity === "error" ? "ERROR" : "warn "} ${f.file}:${f.line} [${f.rule}] ${f.message}`);
    const c = countFindings(all);
    console.log(`\n${c.error} error(s), ${c.warn} warning(s) over ${targets.length} file(s)`);
  }
  process.exit(all.some((f) => f.severity === "error") ? 1 : 0);
}
