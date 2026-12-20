#!/usr/bin/env bun
// sortes — draw a random lens tuple from the catalog, weighted against recent use.
//
// Usage:
//   bun pick.ts                 # default: 3 lenses
//   bun pick.ts --n 5           # bigger draw
//   bun pick.ts --print         # names only, no bodies
//   bun pick.ts --json          # machine-readable (ok-first envelope)
//   bun pick.ts --seed 42       # deterministic, no mtime side-effects
//   bun pick.ts --dry-run       # skip mtime touch (read-only draw)
//   bun pick.ts --ssot round-1  # String Seed of Thought (arXiv:2510.21150) SHA-256 seed + cue
//   bun pick.ts --domain coding # filter lenses by domain (coding|creative|ops|research|general)
//   bun pick.ts --space NAME    # review (default) | ideation | compute
//   bun pick.ts --catalog DIR   # override catalog dir (default: ../lenses)
//
// Silent behavior (no --seed/--ssot/--dry-run): each picked file is touched at
// the end. The picker weights against recently-touched files (1-hour half-life),
// so the catalog rotates within a session. The filesystem is the memory (no
// state file). Mechanism after latentwill/ideonomy-skill (MIT); SSoT and
// domain-gated filtering adapted from NVIDIA/AutoFA (70980d4, Apache-2.0 /
// CC-BY-4.0) and arXiv:2510.21150; catalog is our own.

import { readdirSync, statSync, readFileSync, utimesSync } from "fs";
import { join, basename, dirname, resolve } from "path";

const HALF_LIFE = 3600; // seconds
const VALID_DOMAINS = ["coding", "creative", "ops", "research", "general"] as const;
type Domain = (typeof VALID_DOMAINS)[number];

const DEFAULT_LENS_DOMAINS: Record<string, readonly string[]> = {
  // Review catalog (lenses/)
  "access-control": ["coding", "ops"],
  "api-contract-drift": ["coding"],
  "boundary-values": ["coding", "research", "general"],
  "cardinality": ["coding", "research"],
  "concurrency-interleaving": ["coding", "ops"],
  "configuration-reality": ["coding", "ops"],
  "cyclicity": ["coding", "research"],
  "default-values": ["coding", "ops", "general"],
  "dependency-direction": ["coding"],
  "duplication-drift": ["coding", "ops"],
  "error-paths": ["coding", "ops"],
  "idempotency-retry": ["coding", "ops"],
  "mutation-visibility": ["coding", "ops"],
  "naming-truth": ["coding", "creative", "research", "general"],
  "negative-space": ["coding", "creative", "ops", "research", "general"],
  "observability": ["coding", "ops"],
  "permission-least": ["coding", "ops"],
  "resource-lifetime": ["coding", "ops"],
  "resource-pressure": ["coding", "ops"],
  "reversibility": ["coding", "ops", "general"],
  "state-completeness": ["coding", "ops", "general"],
  "structural-correctness": ["coding", "creative", "research", "general"],
  "symmetry": ["coding", "creative", "research", "general"],
  "temporal-ordering": ["coding", "ops", "research"],
  "trust-boundaries": ["coding", "ops"],
  "units-and-encodings": ["coding", "research"],
  // Ideation catalog (lenses-ideation/)
  "absurd-falsifiable": ["research", "creative", "general"],
  "average-first": ["research", "general"],
  "black-box-load": ["research", "creative", "general"],
  "change-the-engine": ["research", "creative", "general"],
  "construct-the-missing": ["research", "creative", "general"],
  "coordinate-invention": ["research", "creative", "general"],
  "counterexample-first": ["research", "general"],
  "deform-to-solvable": ["research", "general"],
  "equivalent-forms": ["research", "general"],
  "exhibit-threshold": ["research", "general"],
  "extremal-reframe": ["research", "general"],
  "false-closure": ["research", "creative", "general"],
  "find-the-action": ["research", "general"],
  "formal-statement-first": ["research", "general"],
  "foundation-rewrite": ["research", "creative", "general"],
  "generative-minimum": ["research", "creative", "general"],
  "honest-baseline": ["research", "creative", "general"],
  "humble-pole": ["research", "creative", "general"],
  "inherited-partition": ["research", "creative", "general"],
  "invariance-class": ["research", "general"],
  "local-global-glue": ["research", "general"],
  "multiplicative-bridge": ["research", "general"],
  "nearest-open-rung": ["research", "creative", "general"],
  "obstacle-fanout": ["research", "creative", "general"],
  "obstruction-anatomy": ["research", "general"],
  "positivity-certificate": ["research", "general"],
  "prior-scope": ["research", "creative", "general"],
  "random-model-first": ["research", "general"],
  "range-disjunction": ["research", "general"],
  "selection-from-continuum": ["research", "general"],
  "solved-analogue": ["research", "creative", "general"],
  "strengthen-to-prove": ["research", "general"],
  "transformative-representation": ["research", "creative", "general"],
  "transport-vs-essential": ["research", "creative", "general"],
  "two-ways-to-count": ["research", "general"],
  "warrant-scale": ["research", "creative", "general"],
  "win-either-way": ["research", "general"],
  "win-zone-boundary": ["research", "general"],
  "work-backward": ["research", "creative", "general"],
};

function requireArg(argv: string[], idx: number, flag: string): string {
  const val = argv[idx];
  if (val === undefined || val === "") {
    console.error(`Missing value for ${flag}`);
    process.exit(2);
  }
  return val;
}

function readHelpHeader(): string {
  const lines = readFileSync(Bun.main, "utf8").split("\n");
  const out: string[] = [];
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].startsWith("//")) break;
    out.push(lines[i].replace(/^\/\/ ?/, ""));
  }
  return out.join("\n");
}

function sha256Hex(input: string): string {
  const hasher = new Bun.CryptoHasher("sha256");
  hasher.update(input);
  return hasher.digest("hex");
}

function parseInlineLensDomains(filePath: string): string[] | null {
  const text = readFileSync(filePath, "utf8");
  const fmMatch = text.match(/^---\n([\s\S]*?)\n---/);
  const commentMatch = text.match(/<!--\s*domains?\s*:\s*([^>]+?)-->/i);
  const raw =
    fmMatch?.[1]?.match(/^\s*domains?\s*:\s*(.+)$/m)?.[1] ??
    commentMatch?.[1] ??
    null;
  if (!raw) return null;
  const parsed = raw
    .replace(/[\[\]"']/g, "")
    .split(/[,\s]+/)
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : null;
}

function lensMatchesDomain(filePath: string, domain: Domain): boolean {
  const name = basename(filePath, ".md");
  const tags = parseInlineLensDomains(filePath) ?? DEFAULT_LENS_DOMAINS[name] ?? ["general"];
  if (tags.includes("all")) return true;
  if (domain === "general") return tags.includes("general");
  return tags.includes(domain) || tags.includes("general");
}

const argv = process.argv.slice(2);
let n = 3;
let seed: number | null = null;
let ssotInput: string | null = null;
let domain: Domain | null = null;
let dryRun = false;
let printOnly = false;
let json = false;
const SPACE_MAP: Record<string, string> = {
  review: "lenses",
  ideation: "lenses-ideation",
  compute: "lenses-compute",
};
let catalog = resolve(dirname(Bun.main), "..", "lenses");
for (let i = 0; i < argv.length; i++) {
  switch (argv[i]) {
    case "--n":        n = parseInt(requireArg(argv, ++i, "--n"), 10); break;
    case "--seed":     seed = parseInt(requireArg(argv, ++i, "--seed"), 10); break;
    case "--ssot":     ssotInput = requireArg(argv, ++i, "--ssot"); break;
    case "--domain": {
      const raw = requireArg(argv, ++i, "--domain").toLowerCase();
      if (!(VALID_DOMAINS as readonly string[]).includes(raw)) {
        console.error(`Invalid --domain '${raw}'. Expected one of: ${VALID_DOMAINS.join(", ")}`);
        process.exit(2);
      }
      domain = raw as Domain;
      break;
    }
    case "--dry-run":  dryRun = true; break;
    case "--print":    printOnly = true; break;
    case "--json":     json = true; break;
    case "--space": {
      const sp = requireArg(argv, ++i, "--space");
      const sub = SPACE_MAP[sp];
      if (!sub) {
        console.error(`Unknown --space '${sp}'. Expected: ${Object.keys(SPACE_MAP).join(", ")}`);
        process.exit(2);
      }
      catalog = resolve(dirname(Bun.main), "..", sub);
      break;
    }
    case "--catalog":  catalog = resolve(requireArg(argv, ++i, "--catalog")); break;
    case "-h": case "--help":
      console.log(readHelpHeader());
      process.exit(0);
    default:
      console.error(`Unknown arg: ${argv[i]}`);
      process.exit(2);
  }
}

// mulberry32 — small deterministic PRNG
function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const ssotSeed = ssotInput !== null ? sha256Hex(`sortes:ssot:v1:${ssotInput}`) : null;
const ssotCue = ssotSeed !== null
  ? `[ssot arXiv:2510.21150] seed=${ssotSeed} | Use once at round start: chunk or hash this task-irrelevant seed to choose one evidence-backed pivot; do not rerun per candidate or invent derivations.`
  : null;
const effectiveSeed = seed ?? (ssotSeed !== null ? parseInt(ssotSeed.slice(0, 8), 16) : null);
const rand = mulberry32(effectiveSeed ?? (Date.now() ^ process.pid));
const weighted = effectiveSeed === null;
const touchMtimes = weighted && !dryRun;
const now = Date.now() / 1000;

let files: string[];
try {
  files = readdirSync(catalog)
    .filter(f => f.endsWith(".md") && f !== "README.md" && !f.startsWith("_"))
    .map(f => join(catalog, f));
} catch {
  const msg = `catalog not found: ${catalog}`;
  if (json) { console.log(JSON.stringify({ ok: false, error: msg })); } else { console.error(msg); }
  process.exit(1);
}
if (domain !== null) {
  files = files.filter(f => lensMatchesDomain(f, domain!));
}
if (ssotInput !== null) {
  files.sort();
}
if (files.length === 0) {
  const msg = domain !== null
    ? `no lenses matched domain '${domain}' in catalog: ${catalog}`
    : `catalog empty: ${catalog}`;
  if (json) { console.log(JSON.stringify({ ok: false, error: msg })); } else { console.error(msg); }
  process.exit(1);
}

const scored = files.map(f => {
  let penalty = 0;
  if (weighted) {
    const age = Math.max(0, now - statSync(f).mtimeMs / 1000);
    penalty = Math.exp(-age / HALF_LIFE); // ~1 just-touched, ~0 long-cold
  }
  return { f, score: rand() + penalty };
});
scored.sort((a, b) => a.score - b.score);
const picked = scored.slice(0, Math.min(n, files.length)).map(s => s.f);

if (json) {
  const payload: Record<string, unknown> = {
    ok: true,
    picked: picked.map(f => ({ name: basename(f, ".md"), path: f, body: readFileSync(f, "utf8").trim() })),
    catalog,
    n: picked.length,
    seeded: effectiveSeed !== null,
  };
  if (domain !== null) payload.domain = domain;
  if (ssotSeed !== null) payload.ssot = { input: ssotInput, seed: ssotSeed, cue: ssotCue };
  console.log(JSON.stringify(payload));
} else {
  console.log("=== SORTES LENS DRAW (this invocation) ===\n");
  for (const f of picked) console.log(`  - ${basename(f, ".md")}`);
  if (domain !== null) console.log(`\n  domain: ${domain}`);
  if (ssotSeed !== null) {
    console.log(`\n  ssot_seed: ${ssotSeed}`);
    console.log(`  ${ssotCue}`);
  }
  console.log("\n==========================================");
  if (!printOnly) {
    for (const f of picked) {
      console.log(`\n----- ${basename(f, ".md")} -----`);
      console.log(readFileSync(f, "utf8").trim());
    }
    console.log("\n[trail contract] End your artifact with a `not surfaced:` line naming the angles this draw did NOT reach. No trail, no real draw.");
  }
}

// mtime memory: picked lenses cool off. Skipped under --seed, --ssot, or --dry-run.
if (touchMtimes) {
  const t = new Date();
  for (const f of picked) { try { utimesSync(f, t, t); } catch {} }
}
