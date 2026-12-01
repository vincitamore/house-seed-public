// Gates for instantiate.ts: a green instance exits 0 and every red leg exits 1 with the failing
// check named. Each red leg changes exactly one thing in a throwaway instance, so a leg that goes
// red for a second reason would show in its stderr.
//
//   bun test residents/seed/instantiate.test.ts
import { afterAll, describe, expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const SEED = import.meta.dir;
const HOUSE = path.resolve(SEED, "..", "..");
const SCRIPT = path.join(SEED, "instantiate.ts");
const scratch = mkdtempSync(path.join(tmpdir(), "room-seed-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const domain = path.join(scratch, "domain.txt");
writeFileSync(domain, "A product team: its source, its storage and the support cases of its customers.\n");

function run(...args: string[]) {
  const r = Bun.spawnSync([process.execPath, SCRIPT, ...args], { cwd: HOUSE, timeout: 60_000 });
  return { code: r.exitCode, stdout: r.stdout.toString(), err: r.stderr.toString() };
}

let n = 0;
/** A fresh instance under scratch, instantiated against `seed` (the real seed unless a copy is given). */
function instance(extra: string[] = [], seed = SEED) {
  const out = path.join(scratch, `i${n++}`, "residents", "room-a");
  const r = run("--room", "room-a", "--host", "Grace", "--collaborator", "Ada", "--domain", domain,
    "--out", out, "--seed", seed, "--house-root", HOUSE, ...extra);
  return { out, ...r };
}

interface ManifestJson {
  models: Record<string, string>;
  residents: Record<string, { model?: string; lineage?: string; append: string[]; context?: { ceiling: number } }>;
  grants: Record<string, { models: string[]; roles: string | string[]; maxLive: number; card?: string }>;
}

const edit = (file: string, f: (text: string) => string) => writeFileSync(file, f(readFileSync(file, "utf8")));
const editJson = (file: string, f: (j: ManifestJson) => void) => edit(file, (t) => { const j: ManifestJson = JSON.parse(t); f(j); return `${JSON.stringify(j, null, 2)}\n`; });

describe("green", () => {
  test("operator-rules instance checks clean", () => {
    const g = instance();
    expect(g.code).toBe(0);
    expect(run("--check", g.out).code).toBe(0);
    const j = JSON.parse(readFileSync(path.join(g.out, "residents.json"), "utf8"));
    expect(j.residents["room-a.messenger"].args).toEqual(["--human-name", "Grace"]);
    expect(existsSync(path.resolve(g.out, j.grants["room-a.orchestrator"].card))).toBe(true);
  });
  test("both-humans instance checks clean and carries its clause", () => {
    const g = instance(["--adoption", "both-humans"]);
    expect(g.code).toBe(0);
    expect(readFileSync(path.join(g.out, "CHARTER.md"), "utf8")).toContain("needs both humans");
  });
});

describe("red legs exit 1", () => {
  test("lineage clash: review in coding's family", () => {
    const g = instance();
    editJson(path.join(g.out, "residents.json"), (j) => { j.residents["room-a.review"].model = "sonnet"; });
    const r = run("--check", g.out);
    expect(r.code).toBe(1);
    expect(r.err).toContain("lineage");
  });
  test("lineage clash through a provider that also serves coding's family", () => {
    const g = instance();
    editJson(path.join(g.out, "residents.json"), (j) => { j.models.argon = "google-antigravity/claude-opus-5-5:high"; });
    const r = run("--check", g.out);
    expect(r.code).toBe(1);
    expect(r.err).toContain("lineage");
  });
  test("lineage: the review row drops its card's rule", () => {
    const g = instance();
    editJson(path.join(g.out, "residents.json"), (j) => { delete j.residents["room-a.review"].lineage; });
    const r = run("--check", g.out);
    expect(r.code).toBe(1);
    expect(r.err).toContain("lineage any is not its card's different-from-coding");
  });
  test("path: a card that does not exist", () => {
    const g = instance();
    editJson(path.join(g.out, "residents.json"), (j) => { j.residents["room-a.orchestrator"].append[0] = "../seed/roles/nope.md"; });
    const r = run("--check", g.out);
    expect(r.code).toBe(1);
    expect(r.err).toContain("manifest");
  });
  test("path: a row's card is not its role's card", () => {
    const g = instance();
    editJson(path.join(g.out, "residents.json"), (j) => { j.residents["room-a.review"].append = j.residents["room-a.coding"].append; });
    const r = run("--check", g.out);
    expect(r.code).toBe(1);
    expect(r.err).toContain("append[0]");
  });
  test("budget: a card over its token budget", () => {
    const seed = path.join(scratch, "seed-budget");
    cpSync(SEED, seed, { recursive: true });
    const g = instance([], seed);
    expect(g.code).toBe(0);
    edit(path.join(seed, "roles", "coding.md"), (t) => `${t}\n${"A long rule that costs the floor on every cold start. ".repeat(120)}\n`);
    const r = run("--check", g.out);
    expect(r.code).toBe(1);
    expect(r.err).toContain("cards/coding");
    expect(r.err).toContain("budget");
  });
  test("budget: the charter over its token budget", () => {
    const g = instance();
    edit(path.join(g.out, "CHARTER.md"), (t) => `${t}\n${"Another clause the room must carry forever. ".repeat(150)}\n`);
    const r = run("--check", g.out);
    expect(r.code).toBe(1);
    expect(r.err).toContain("budget");
  });
  test("role set: an extra card is refused by the exact-equality pin", () => {
    const seed = path.join(scratch, "seed-roles");
    cpSync(SEED, seed, { recursive: true });
    const g = instance([], seed);
    writeFileSync(path.join(seed, "roles", "extra.md"), "---\nrole: extra\n---\n");
    const r = run("--check", g.out);
    expect(r.code).toBe(1);
    expect(r.err).toContain("roles");
  });
  test("card: a card with no Observed by block", () => {
    const seed = path.join(scratch, "seed-observed");
    cpSync(SEED, seed, { recursive: true });
    const g = instance([], seed);
    edit(path.join(seed, "roles", "review.md"), (t) => t.replace(/## Observed by[\s\S]*$/, ""));
    const r = run("--check", g.out);
    expect(r.code).toBe(1);
    expect(r.err).toContain("cards/review");
  });
  test("card: an orchestrator card that lost its close rule", () => {
    const seed = path.join(scratch, "seed-closerule");
    cpSync(SEED, seed, { recursive: true });
    const g = instance([], seed);
    edit(path.join(seed, "roles", "orchestrator.md"), (t) => t.replace("closes only on a verdict from someone who is neither you nor the unit's maker", "closes when you are satisfied"));
    const r = run("--check", g.out);
    expect(r.code).toBe(1);
    expect(r.err).toContain("cards/orchestrator");
    expect(r.err).toContain("close rule");
  });
  test("card: an ad-hoc card that lost the release rule (a done line with no --release leaves the claim held)", () => {
    const seed = path.join(scratch, "seed-release");
    cpSync(SEED, seed, { recursive: true });
    const g = instance([], seed);
    edit(path.join(seed, "roles", "ad-hoc.md"), (t) => t.replace(/every done line carries `--release <subject>`/, "release when done"));
    const r = run("--check", g.out);
    expect(r.code).toBe(1);
    expect(r.err).toContain("cards/ad-hoc");
    expect(r.err).toContain("release rule");
  });
  test("manifest: the orchestrator row drops its context ceiling", () => {
    const g = instance();
    editJson(path.join(g.out, "residents.json"), (j) => { delete j.residents["room-a.orchestrator"].context; });
    const r = run("--check", g.out);
    expect(r.code).toBe(1);
    expect(r.err).toContain("room-a.orchestrator: context.ceiling");
  });
  test("charter: a digest off its pin", () => {
    const g = instance();
    edit(path.join(g.out, "CHARTER.md"), (t) => `${t}\nAn edit nobody pinned.\n`);
    const r = run("--check", g.out);
    expect(r.code).toBe(1);
    expect(r.err).toContain("pin");
    expect(run("--pin", g.out).code).toBe(0);
    expect(run("--check", g.out).code).toBe(0);
  });
  test("charter: bounds that disagree with the record", () => {
    const g = instance();
    edit(path.join(g.out, "CHARTER.md"), (t) => t.replace(/^r-min: \d+$/m, "r-min: 99"));
    expect(run("--pin", g.out).code).toBe(0);
    const r = run("--check", g.out);
    expect(r.code).toBe(1);
    expect(r.err).toContain("r-min");
  });
  test("grants: an allowed model outside the manifest's models", () => {
    const g = instance();
    editJson(path.join(g.out, "residents.json"), (j) => { j.grants["room-a.orchestrator"].models.push("ghost"); });
    const r = run("--check", g.out);
    expect(r.code).toBe(1);
    expect(r.err).toContain("grants");
  });
  test("grants: a reserved role cannot be granted", () => {
    const g = instance();
    editJson(path.join(g.out, "residents.json"), (j) => { j.grants["room-a.orchestrator"].roles = ["review"]; });
    const r = run("--check", g.out);
    expect(r.code).toBe(1);
    expect(r.err).toContain("reserved");
  });
  test("grants: a count over the cap", () => {
    const g = instance();
    editJson(path.join(g.out, "residents.json"), (j) => { j.grants["room-a.orchestrator"].maxLive = 99; });
    const r = run("--check", g.out);
    expect(r.code).toBe(1);
    expect(r.err).toContain("maxLive");
  });
  test("grants: a card that does not exist", () => {
    const g = instance();
    editJson(path.join(g.out, "residents.json"), (j) => { j.grants["room-a.orchestrator"].card = "../seed/roles/nope.md"; });
    const r = run("--check", g.out);
    expect(r.code).toBe(1);
    expect(r.err).toContain("card");
  });
  test("profile: an unfilled placeholder", () => {
    const g = instance();
    edit(path.join(g.out, "PROFILE.md"), (t) => `${t}\n{{LEFT_OVER}}\n`);
    const r = run("--check", g.out);
    expect(r.code).toBe(1);
    expect(r.err).toContain("profile");
  });
});

describe("usage errors exit 2", () => {
  test("instantiate refuses to overwrite a charter", () => {
    const g = instance();
    const again = run("--room", "room-a", "--host", "Grace", "--collaborator", "Ada", "--domain", domain, "--out", g.out, "--seed", SEED, "--house-root", HOUSE);
    expect(again.code).toBe(2);
  });
  test("a model alias the template does not carry", () => {
    mkdirSync(path.join(scratch, "u"), { recursive: true });
    const r = run("--room", "room-a", "--host", "Grace", "--collaborator", "Ada", "--domain", domain, "--out", path.join(scratch, "u", "x"), "--model", "review=ghost");
    expect(r.code).toBe(2);
  });
});
