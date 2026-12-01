/**
 * kb-orphan-scan.ts — enumerate knowledge articles with zero inbound wikilinks.
 *
 * An article is an orphan when no wikilink in the curated org surfaces
 * (knowledge/, context/, tasks/, inbox/, .claude/skills/, CLAUDE.md) resolves
 * to it from another file. Excluded as link sources: tags/ (derived state),
 * forge/ (pipeline artifacts, including orphan reports themselves), archive/,
 * graph/. knowledge/README.md is excluded as a *target* (index, not article)
 * but counts as a link source.
 *
 * Resolution is obsidian-style: a [[target]] matches an article when the
 * target's basename (alias/anchor stripped, case-insensitive) equals the
 * article's filename sans .md.
 *
 * Usage: bun run scripts/kb-orphan-scan.ts [--json]
 *
 * Also importable: `import { scanOrphans } from "./kb-orphan-scan.ts"` returns
 * { total, orphans } for in-process consumers (e.g. Mercury's kb-link-density
 * dream action, which must not spawn bun from the daemon context).
 */
import { readdirSync, readFileSync, statSync } from "fs";
import { join, relative, basename } from "path";

const SOURCE_SCOPES = ["knowledge", "context", "tasks", "inbox", ".claude/skills"];
const SOURCE_FILES = ["CLAUDE.md"];

export type Orphan = { path: string; folder: string };
export type OrphanScan = { total: number; orphans: Orphan[] };

function walk(dir: string, out: string[] = []): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const e of entries) {
    const abs = join(dir, e);
    const st = statSync(abs);
    if (st.isDirectory()) {
      if (e === "node_modules" || e === ".git") continue;
      walk(abs, out);
    } else if (e.endsWith(".md")) {
      out.push(abs);
    }
  }
  return out;
}

/**
 * Scan the KB rooted at `root` and return the total article count plus every
 * orphan (article with zero inbound wikilinks from the curated surfaces).
 * Orphans are sorted by folder then path.
 */
export function scanOrphans(root: string): OrphanScan {
  // 1. Collect knowledge articles (targets).
  const articles = walk(join(root, "knowledge")).filter(
    (p) => basename(p).toLowerCase() !== "readme.md"
  );
  const byKey = new Map<string, string[]>(); // basename-key -> article paths
  for (const a of articles) {
    const key = basename(a, ".md").toLowerCase();
    const list = byKey.get(key) ?? [];
    list.push(a);
    byKey.set(key, list);
  }

  // 2. Collect link sources.
  const sources = [
    ...SOURCE_SCOPES.flatMap((s) => walk(join(root, s))),
    ...SOURCE_FILES.map((f) => join(root, f)),
  ];

  // 3. Scan wikilinks; record inbound keys with their source file.
  const WIKILINK = /\[\[([^\]]+)\]\]/g;
  const inbound = new Map<string, Set<string>>(); // target key -> source rel paths
  for (const src of sources) {
    let text: string;
    try {
      text = readFileSync(src, "utf-8");
    } catch {
      continue;
    }
    for (const m of text.matchAll(WIKILINK)) {
      let target = m[1];
      target = target.split("|")[0].split("#")[0].trim();
      if (target.startsWith("skill://")) continue;
      const key = basename(target.replace(/\.md$/i, "")).toLowerCase();
      if (!byKey.has(key)) continue;
      // self-links don't count
      const srcKey = basename(src, ".md").toLowerCase();
      if (srcKey === key) continue;
      const set = inbound.get(key) ?? new Set<string>();
      set.add(relative(root, src).replace(/\\/g, "/"));
      inbound.set(key, set);
    }
  }

  // 4. Orphans = articles whose key has no inbound sources.
  const orphans: Orphan[] = [];
  for (const a of articles) {
    const key = basename(a, ".md").toLowerCase();
    if (!inbound.has(key)) {
      const rel = relative(root, a).replace(/\\/g, "/");
      const parts = rel.split("/");
      orphans.push({ path: rel, folder: parts.slice(1, -1).join("/") || "(root)" });
    }
  }
  orphans.sort((x, y) => x.folder.localeCompare(y.folder) || x.path.localeCompare(y.path));

  return { total: articles.length, orphans };
}

if (import.meta.main) {
  const ROOT = join(import.meta.dir, "..");
  const { total, orphans } = scanOrphans(ROOT);

  const byFolder = new Map<string, Orphan[]>();
  for (const o of orphans) {
    const list = byFolder.get(o.folder) ?? [];
    list.push(o);
    byFolder.set(o.folder, list);
  }

  if (process.argv.includes("--json")) {
    console.log(
      JSON.stringify(
        { total, orphans: orphans.length, byFolder: Object.fromEntries([...byFolder.entries()].map(([f, l]) => [f, l.map((o) => o.path)])) },
        null,
        2
      )
    );
  } else {
    console.log(`Total knowledge articles: ${total}`);
    console.log(`Orphans (0 inbound wikilinks from curated surfaces): ${orphans.length}\n`);
    for (const [folder, list] of [...byFolder.entries()].sort((a, b) => b[1].length - a[1].length)) {
      console.log(`## ${folder} (${list.length})`);
      for (const o of list) console.log(`- ${o.path}`);
      console.log();
    }
  }
}
