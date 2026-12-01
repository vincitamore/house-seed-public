#!/usr/bin/env bun
/**
 * forge-snapshot — scratch snapshot ref for gitignored forge artifacts.
 *
 * Closes the untracked-artifact loss class (the only place this house has
 * actually lost work — four exhibits, all stubbed-over handles/outputs during
 * fix-rounds and resumes). forge/output/**\/*.md is tracked as of 2026-08-25;
 * forge/handles/ stays ignored and is protected by THIS: a snapshot to a
 * non-branch ref, making auriga's written-but-never-followed
 * snapshot-before-fix-round rule mechanical.
 *
 * Verbs:
 *   snapshot [label]        write refs/scratch/forge/<utc-ts>[-label] holding
 *                           forge/handles (default verb)
 *   list                    list existing snapshot refs, newest first
 *   restore <ref> [path]    restore forge/handles (or a subpath) from a ref
 *                           into the working tree (index untouched)
 *   prune --keep-days N     delete snapshot refs older than N days
 *
 * The refs are non-branch (refs/scratch/*): invisible to checkout/log
 * defaults, never pushed, reachable for restore, prunable without ceremony.
 *
 * Usage from orchestration doctrine (auriga §checklist 4, forge-master):
 *   bun run scripts/forge-snapshot.ts snapshot pre-fixround-<unit>
 */

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const REF_NS = "refs/scratch/forge/";
const SNAP_PATH = "forge/handles";

function git(args: string[], env: Record<string, string> = {}): string {
  const r = spawnSync("git", args, {
    encoding: "utf-8",
    env: { ...process.env, ...env },
  });
  if (r.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed:\n${r.stderr}`);
  }
  return r.stdout.trim();
}

function repoRoot(): string {
  return git(["rev-parse", "--show-toplevel"]);
}

function utcStamp(): string {
  return new Date().toISOString().replace(/[:]/g, "").replace(/\..+/, "Z");
}

function snapshot(label?: string) {
  const root = repoRoot();
  process.chdir(root);
  const stamp = utcStamp();
  const refName =
    REF_NS + stamp + (label ? "-" + label.replace(/[^A-Za-z0-9._-]/g, "-") : "");

  // Temp index so the live (possibly shared) index is never touched.
  const tmp = mkdtempSync(join(tmpdir(), "forge-snap-"));
  const idx = join(tmp, "index");
  try {
    const env = { GIT_INDEX_FILE: idx };
    // -f: the path is gitignored by design.
    git(["add", "-f", "--", SNAP_PATH], env);
    const tree = git(["write-tree"], env);
    const msg = `forge snapshot ${stamp}${label ? " — " + label : ""}`;
    const commit = git(["commit-tree", tree, "-m", msg]);
    git(["update-ref", refName, commit]);
    const count = git(["ls-tree", "-r", "--name-only", commit]).split("\n").filter(Boolean).length;
    console.log(`${refName}  (${count} files)`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function list() {
  const out = spawnSync(
    "git",
    ["for-each-ref", "--sort=-refname", "--format=%(refname)  %(subject)", REF_NS],
    { encoding: "utf-8" },
  ).stdout.trim();
  console.log(out || "(no snapshots)");
}

function restore(ref: string, path?: string) {
  const root = repoRoot();
  process.chdir(root);
  const target = path ?? SNAP_PATH;
  const full = ref.startsWith("refs/") ? ref : REF_NS + ref;
  // --worktree only: the index is never touched.
  git(["restore", "--source=" + full, "--worktree", "--", target]);
  console.log(`restored ${target} from ${full}`);
}

function prune(keepDays: number) {
  const cutoff = Date.now() - keepDays * 86400_000;
  const refs = spawnSync(
    "git",
    ["for-each-ref", "--format=%(refname) %(creatordate:unix)", REF_NS],
    { encoding: "utf-8" },
  ).stdout.trim();
  if (!refs) return console.log("(no snapshots)");
  let n = 0;
  for (const line of refs.split("\n")) {
    const [ref, unix] = line.split(" ");
    if (Number(unix) * 1000 < cutoff) {
      git(["update-ref", "-d", ref]);
      console.log(`pruned ${ref}`);
      n++;
    }
  }
  if (!n) console.log(`nothing older than ${keepDays}d`);
}

const [verb = "snapshot", ...rest] = process.argv.slice(2);
switch (verb) {
  case "snapshot":
    snapshot(rest[0]);
    break;
  case "list":
    list();
    break;
  case "restore":
    if (!rest[0]) throw new Error("restore needs a ref (stamp or full refname)");
    restore(rest[0], rest[1]);
    break;
  case "prune": {
    const i = rest.indexOf("--keep-days");
    const days = i >= 0 ? Number(rest[i + 1]) : NaN;
    if (!Number.isFinite(days)) throw new Error("prune needs --keep-days N");
    prune(days);
    break;
  }
  default:
    throw new Error(`unknown verb: ${verb}`);
}
