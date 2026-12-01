#!/usr/bin/env bun
// Instantiate and check a room's resident files from the seed.
//
//   bun residents/seed/instantiate.ts --room <alias> --host <Name> --collaborator <Name> \
//        --domain <file> --out <dir> [--adoption operator-rules|both-humans] [options]
//   bun residents/seed/instantiate.ts --check <dir> [--seed <dir>]
//   bun residents/seed/instantiate.ts --pin <dir>      re-pin the charter digest after a merged edit
//
// Instantiate writes manifest, profile, charter, instance record and a plans/ folder ONCE: it
// refuses to overwrite a manifest or charter, because the charter carries an adoption record.
// --check exits 0 when the instance is whole and 1 on any failure, printing every failure:
//   roles      the seed's role set is exactly the pinned five (a closed catalogue stays small)
//   cards      required fields, a Never section, an Observed by block, within the card budget,
//              the release rule on the cards whose holder claims units
//   templates  the seed's templates exist and the proposal format has its fields
//   manifest   rows, card paths, profile, workdir and skill paths all resolve; the orchestrator
//              and review rows carry a context ceiling
//   lineage    review's model family differs from coding's, by the model segment of the id
//   grants     the orchestrator's grant: roles open or a named list, allowed models, caps
//   charter    no unfilled placeholder, within budget, bounds equal the record, digest equals pin
//   profile    no unfilled placeholder, within budget
// Exit 2 is a usage or I/O error. Zero dependencies: node built-ins only.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

// Budgets in estimated tokens (ceil(chars / 4)). The starting context floor is paid by every
// resident on every cold start, so the cards and charter are held small by a check, not by care.
const CARD_TOKENS = 1200;
const CHARTER_TOKENS = 1500;
const PROFILE_TOKENS = 1800;
// Exact-equality pin on the role catalogue: its smallness is load-bearing (a new kind of role is
// a reviewed change to the seed, never an accretion).
const ROLE_SET = ["ad-hoc", "coding", "messenger", "orchestrator", "review"];
// Roles an orchestrator may never define for itself: they each hold an act the grant cannot create.
const RESERVED_ROLES = ["messenger", "orchestrator", "review", "ad-hoc"];
const STATIC_ROLES = ["messenger", "orchestrator", "coding", "review"];
// Rows whose context ceiling is load-bearing: the harness asks the succession itself at the first
// turn end past it, which holds a session that stopped measuring (the orchestrator) or reads large
// artifacts (review). A row that drops it falls back to the card's discipline alone.
const CEILING_ROLES = ["orchestrator", "review"];
// Cards whose holder claims units: every done line releases the claim by its subject, or the board
// keeps it held after the work is done.
const RELEASE_CARDS = ["coding", "ad-hoc"];
const RELEASE_RULE = "every done line carries `--release <subject>`";
const CARD_KEYS = ["role", "act", "term", "wake", "tenure", "lineage"];
const LINEAGES = ["any", "none", "different-from-coding"];
const ADOPTIONS = ["operator-rules", "both-humans"];
const PROPOSAL_KEYS = ["type", "room", "surface", "count", "observed-week", "observed-value", "observed-file", "threshold", "target", "cycles", "drafter", "reader", "scenario", "status"];
const MAX_LIVE_CAP = 8;
const MAX_HOURS_CAP = 48;
const DEFAULT_BOUNDS = { R: 120, R2: 240, I: 60, B_o: 240 }; // minutes: agora's backstops, used only where no activity record exists

const tokens = (s: string) => Math.ceil(s.length / 4);
const posix = (p: string) => p.replace(/\\/g, "/");
const rel = (fromDir: string, to: string) => posix(path.relative(fromDir, to));
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const read = (p: string) => readFileSync(p, "utf8");
const isDir = (p: string) => existsSync(p) && statSync(p).isDirectory();
const isIntIn = (x: unknown, lo: number, hi: number) => typeof x === "number" && Number.isInteger(x) && x >= lo && x <= hi;

class Usage extends Error {}

function frontmatter(text: string): { fm: Record<string, string>; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { fm: {}, body: text };
  const fm: Record<string, string> = {};
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i > 0) fm[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { fm, body: text.slice(m[0].length) };
}

/** The model family, from the model segment of an id (`provider/model:thinking`), never the provider. */
function family(id: string): string {
  const seg = id.split("/").pop()!.split(":")[0].toLowerCase();
  if (seg.startsWith("claude")) return "claude";
  if (seg.startsWith("gemini")) return "gemini";
  if (/^(gpt|o\d|codex)/.test(seg)) return "openai";
  if (seg.startsWith("grok")) return "xai";
  return seg.split(/[-_.]/)[0];
}

function fill(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{([A-Za-z0-9_]+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));
}

function walk(v: unknown, vars: Record<string, string>, structs: Record<string, unknown>): unknown {
  if (typeof v === "string") {
    const m = /^\{\{@([a-z_]+)\}\}$/.exec(v);
    if (m) {
      if (!(m[1] in structs)) throw new Usage(`manifest template names @${m[1]}, which instantiate does not supply`);
      return structs[m[1]];
    }
    return fill(v, vars);
  }
  if (Array.isArray(v)) return v.map((x) => walk(x, vars, structs));
  if (v && typeof v === "object") {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) o[fill(k, vars)] = walk(x, vars, structs);
    return o;
  }
  return v;
}

function intArg(name: string, v: string | undefined, dflt: number): number {
  if (v === undefined) return dflt;
  if (!/^\d+$/.test(v)) throw new Usage(`--${name} wants a whole number, got ${JSON.stringify(v)}`);
  return Number(v);
}

function parseBounds(s: string | undefined): typeof DEFAULT_BOUNDS {
  const b = { ...DEFAULT_BOUNDS };
  if (!s) return b;
  for (const part of s.split(",")) {
    const [k, v] = part.split("=");
    if (!(k in b) || !/^\d+$/.test(v ?? "")) throw new Usage(`--bounds wants R=,R2=,I=,B_o= whole minutes, got ${JSON.stringify(part)}`);
    (b as Record<string, number>)[k] = Number(v);
  }
  return b;
}

/** Parsed command-line values. */
type Cli = Record<string, string | boolean | string[] | undefined>;

/** One resident row, as the manifest holds it (defaults merged under it at check time). */
interface Row {
  role?: string;
  harness?: string;
  model?: string;
  lineage?: string;
  rooms?: string[];
  wake?: string;
  profile?: string;
  append?: string[];
  max?: number;
  workdir?: { files?: Record<string, unknown> };
  skills?: { dir?: string; names?: string[] };
  context?: { ceiling?: number };
}

interface Grant {
  roles?: string | string[];
  models?: string[];
  maxLive?: number;
  maxHours?: number;
  card?: string;
}

interface Manifest {
  version?: number;
  models?: Record<string, string>;
  defaults?: Row;
  residents?: Record<string, Row>;
  grants?: Record<string, Grant>;
}

interface Instance {
  version: number;
  room: string;
  host: string;
  collaborator: string;
  adoption: string;
  seed: string;
  bounds: { R: number; R2: number; I: number; B_o: number };
  pins: { charterSha256: string };
}

function parseCli(argv: string[]) {
  return parseArgs({
    args: argv,
    allowPositionals: false,
    options: {
      room: { type: "string" }, host: { type: "string" }, collaborator: { type: "string" },
      adoption: { type: "string" }, domain: { type: "string" }, out: { type: "string" },
      model: { type: "string", multiple: true }, "extra-rooms": { type: "string" },
      append: { type: "string", multiple: true }, orientation: { type: "string", multiple: true },
      skills: { type: "string" }, "skills-dir": { type: "string" }, agora: { type: "string" },
      bounds: { type: "string" }, "max-coding": { type: "string" }, "max-live": { type: "string" },
      "max-hours": { type: "string" }, "grant-models": { type: "string" }, "grant-roles": { type: "string" },
      seed: { type: "string" }, "house-root": { type: "string" },
      check: { type: "string" }, pin: { type: "string" }, help: { type: "boolean" },
    },
  });
}

function instantiate(v: Cli): number {
  const need = (k: string) => {
    const x = v[k];
    if (typeof x !== "string" || !x) throw new Usage(`--${k} is required`);
    return x;
  };
  const room = need("room");
  const host = need("host");
  const collaborator = need("collaborator");
  const adoption = (v.adoption as string | undefined) ?? "operator-rules";
  if (!/^[a-z0-9][a-z0-9-]*$/.test(room)) throw new Usage(`--room must be lower-case letters, digits and '-': ${room}`);
  for (const n of [host, collaborator]) if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(n)) throw new Usage(`a name must be letters, digits, '_' or '-': ${n}`);
  if (!ADOPTIONS.includes(adoption)) throw new Usage(`--adoption must be one of ${ADOPTIONS.join(", ")}`);
  const seed = path.resolve((v.seed as string | undefined) ?? import.meta.dir);
  const houseRoot = path.resolve((v["house-root"] as string | undefined) ?? path.join(seed, "..", ".."));
  const out = path.resolve(need("out"));
  const domainFile = path.resolve(need("domain"));
  if (!existsSync(domainFile)) throw new Usage(`--domain file not found: ${domainFile}`);
  const domain = read(domainFile).trim();
  if (!domain) throw new Usage("--domain file is empty");
  for (const f of ["residents.json", "CHARTER.md"]) {
    if (existsSync(path.join(out, f))) throw new Usage(`${path.join(out, f)} exists; the charter carries an adoption record, so instantiate writes once`);
  }

  const tpl = path.join(seed, "templates");
  const manifestTpl = JSON.parse(read(path.join(tpl, "residents.json")));
  const aliases = Object.keys(manifestTpl.models);
  const models: Record<string, string> = { orchestrator: "opus", coding: "opus", review: "argon" };
  for (const m of (v.model as string[] | undefined) ?? []) {
    const [role, alias] = m.split("=");
    if (!(role in models)) throw new Usage(`--model role must be one of ${Object.keys(models).join(", ")}: ${m}`);
    models[role] = alias;
  }
  for (const [role, alias] of Object.entries(models)) {
    if (!aliases.includes(alias)) throw new Usage(`model alias for ${role} is not in the template's models (${aliases.join(", ")}): ${alias}`);
  }
  const bounds = parseBounds(v.bounds as string | undefined);
  const csv = (s: string | undefined, dflt: string[]) => (s === undefined ? dflt : s.split(",").map((x) => x.trim()).filter(Boolean));
  const grantRolesArg = (v["grant-roles"] as string | undefined) ?? "open";
  const grantRoles: unknown = grantRolesArg === "open" ? "open" : csv(grantRolesArg, []);
  const grantModels = csv(v["grant-models"] as string | undefined, ["sonnet", "opus"]);
  const maxLive = intArg("max-live", v["max-live"] as string | undefined, 2);
  const maxHours = intArg("max-hours", v["max-hours"] as string | undefined, 8);
  const maxCoding = intArg("max-coding", v["max-coding"] as string | undefined, 3);
  const extraAppend = ((v.append as string[] | undefined) ?? []).map((p) => rel(out, path.join(houseRoot, p)));
  const orientation = ((v.orientation as string[] | undefined) ?? ["context/lex-domus.md", "context/principle-lattice.md"]).map((p) => rel(out, path.join(houseRoot, p)));
  const skillsDir = (v["skills-dir"] as string | undefined) ?? ".claude/skills";
  const skills = csv(v.skills as string | undefined, ["agora"]);
  const extraRooms = csv(v["extra-rooms"] as string | undefined, []);

  const charterVars: Record<string, string> = {
    ROOM: room, HOST: host, COLLABORATOR: collaborator, HOST_LC: host.toLowerCase(),
    COLLABORATOR_LC: collaborator.toLowerCase(), ADOPTION: adoption,
    R: String(bounds.R), R2: String(bounds.R2), I: String(bounds.I), B_O: String(bounds.B_o),
  };
  charterVars.ADOPTION_CLAUSE = fill(read(path.join(tpl, "adoption", `${adoption}.md`)).trimEnd(), charterVars);
  const charter = fill(read(path.join(tpl, "CHARTER.md")), charterVars);
  const profile = fill(read(path.join(tpl, "PROFILE.md")), {
    ...charterVars, AGORA: (v.agora as string | undefined) ?? "agora", DOMAIN: domain,
    CHARTER_PATH: rel(houseRoot, path.join(out, "CHARTER.md")),
  });

  const card = (role: string) => [rel(out, path.join(seed, "roles", `${role}.md`)), ...extraAppend];
  const manifest = walk(manifestTpl, { ROOM: room, SKILLS_DIR: rel(out, path.join(houseRoot, skillsDir)),
    MODEL_ORCHESTRATOR: models.orchestrator, MODEL_CODING: models.coding, MODEL_REVIEW: models.review, HOST: host }, {
    rooms: [room, ...extraRooms], orientation, skills, append_orchestrator: card("orchestrator"),
    append_coding: card("coding"), append_review: card("review"), max_coding: maxCoding,
    grant_roles: grantRoles, grant_models: grantModels, max_live: maxLive, max_hours: maxHours,
    grant_card: rel(out, path.join(seed, "roles", "ad-hoc.md")),
  });

  mkdirSync(path.join(out, "plans"), { recursive: true });
  writeFileSync(path.join(out, "plans", ".gitkeep"), "");
  writeFileSync(path.join(out, "residents.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(path.join(out, "PROFILE.md"), profile);
  writeFileSync(path.join(out, "CHARTER.md"), charter);
  writeFileSync(path.join(out, "instance.json"), `${JSON.stringify({
    version: 1, room, host, collaborator, adoption, seed: rel(out, seed), bounds,
    pins: { charterSha256: sha(charter) },
  }, null, 2)}\n`);
  console.log(`wrote ${posix(out)}: residents.json PROFILE.md CHARTER.md instance.json plans/`);
  return check(out, (v.seed as string | undefined) ? seed : undefined);
}

function pin(dir: string): number {
  const d = path.resolve(dir);
  const inst = JSON.parse(read(path.join(d, "instance.json")));
  inst.pins.charterSha256 = sha(read(path.join(d, "CHARTER.md")));
  writeFileSync(path.join(d, "instance.json"), `${JSON.stringify(inst, null, 2)}\n`);
  console.log(`pinned charter ${inst.pins.charterSha256.slice(0, 12)}`);
  return 0;
}

function check(dirArg: string, seedOverride?: string): number {
  const dir = path.resolve(dirArg);
  const lines: string[] = [];
  const fails: string[] = [];
  const ok = (c: string, m: string) => lines.push(`ok    ${c}: ${m}`);
  const bad = (c: string, m: string) => fails.push(`FAIL  ${c}: ${m}`);
  const finish = () => {
    for (const l of lines) console.log(l);
    for (const f of fails) console.error(f);
    if (fails.length) console.error(`${fails.length} check(s) failed`);
    return fails.length ? 1 : 0;
  };

  const instFile = path.join(dir, "instance.json");
  if (!existsSync(instFile)) { bad("instance", `${posix(instFile)} missing`); return finish(); }
  let inst: Instance;
  try { inst = JSON.parse(read(instFile)); } catch (e) { bad("instance", `unreadable: ${(e as Error).message}`); return finish(); }
  const room = inst.room;
  const seed = path.resolve(seedOverride ?? path.resolve(dir, inst.seed ?? ""));
  if (!isDir(seed)) { bad("seed", `${posix(seed)} is not a folder`); return finish(); }

  // roles: the catalogue is pinned by exact equality.
  const rolesDir = path.join(seed, "roles");
  const found = isDir(rolesDir) ? readdirSync(rolesDir).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3)).sort() : [];
  if (JSON.stringify(found) === JSON.stringify([...ROLE_SET].sort())) ok("roles", ROLE_SET.join(", "));
  else bad("roles", `seed roles are [${found.join(", ")}], pinned set is [${[...ROLE_SET].sort().join(", ")}]`);

  // cards
  for (const role of ROLE_SET) {
    const f = path.join(rolesDir, `${role}.md`);
    if (!existsSync(f)) continue;
    const text = read(f);
    const { fm, body } = frontmatter(text);
    const miss = CARD_KEYS.filter((k) => !fm[k]);
    const problems: string[] = [];
    if (miss.length) problems.push(`missing fields ${miss.join(", ")}`);
    if (fm.role && fm.role !== role) problems.push(`role field ${fm.role} is not the file's role`);
    if (fm.lineage && !LINEAGES.includes(fm.lineage)) problems.push(`lineage ${fm.lineage} is not one of ${LINEAGES.join(", ")}`);
    if (!/^## Never\s*$/m.test(body)) problems.push("no '## Never' section");
    const obs = /^## Observed by\s*\n([\s\S]*)$/m.exec(body);
    if (!obs || !/^- /m.test(obs[1])) problems.push("no '## Observed by' block with a bullet");
    if (role === "orchestrator" && !/^## Residents and subagents\s*$/m.test(body)) problems.push("no '## Residents and subagents' section");
    // The close rule is the card's load-bearing line: a task closes only on a verdict from a party that is neither the orchestrator nor the maker.
    if (role === "orchestrator" && !/closes only on a verdict from someone who is neither you nor the unit's maker/.test(body)) problems.push("no close rule: a task closes only on a verdict from someone who is neither the orchestrator nor the unit's maker");
    if (RELEASE_CARDS.includes(role) && !body.includes(RELEASE_RULE)) problems.push(`no release rule: the card must say ${RELEASE_RULE}`);
    const n = tokens(text);
    if (n > CARD_TOKENS) problems.push(`${n} tokens over the ${CARD_TOKENS} budget`);
    if (problems.length) bad(`cards/${role}`, problems.join("; "));
    else ok(`cards/${role}`, `${n} tokens (budget ${CARD_TOKENS}) digest ${sha(text).slice(0, 12)}`);
  }

  // templates
  const tpl = path.join(seed, "templates");
  const tplMissing = ["residents.json", "CHARTER.md", "PROFILE.md", "PROPOSAL.md", ...ADOPTIONS.map((a) => `adoption/${a}.md`)].filter((f) => !existsSync(path.join(tpl, f)));
  if (tplMissing.length) bad("templates", `missing ${tplMissing.join(", ")}`);
  else {
    const pf = frontmatter(read(path.join(tpl, "PROPOSAL.md"))).fm;
    const pm = PROPOSAL_KEYS.filter((k) => !(k in pf));
    if (pm.length) bad("templates", `PROPOSAL.md lacks fields ${pm.join(", ")}`);
    else ok("templates", "manifest, charter, profile, proposal format, adoption clauses");
  }

  // manifest
  const manFile = path.join(dir, "residents.json");
  let man: Manifest;
  try { man = JSON.parse(read(manFile)); } catch (e) { bad("manifest", `${posix(manFile)}: ${(e as Error).message}`); return finish(); }
  const at = (p: string) => path.resolve(dir, p);
  const models: Record<string, string> = man.models ?? {};
  const rows: Record<string, Row> = man.residents ?? {};
  const eff = (row: Row): Row => ({ ...man.defaults, ...row });
  const mp: string[] = [];
  if (man.version !== 1) mp.push("version is not 1");
  for (const role of STATIC_ROLES) if (!rows[`${room}.${role}`]) mp.push(`row ${room}.${role} missing`);
  for (const [pos, row] of Object.entries(rows)) {
    const e = eff(row);
    if (pos.split(".").pop() !== e.role) mp.push(`${pos}: position's last segment is not its role ${e.role}`);
    if (e.harness === "agora") continue;
    if (!e.profile || !existsSync(at(e.profile))) mp.push(`${pos}: profile ${e.profile} not found`);
    const app: string[] = e.append ?? [];
    for (const a of app) if (!existsSync(at(a))) mp.push(`${pos}: append ${a} not found`);
    if (ROLE_SET.includes(e.role) && e.role !== "messenger") {
      const want = path.join(rolesDir, `${e.role}.md`);
      if (!app.length || path.resolve(at(app[0])) !== path.resolve(want)) mp.push(`${pos}: append[0] must be the seed card ${posix(want)}`);
      else if (existsSync(want)) {
        const cardLineage = frontmatter(read(want)).fm.lineage ?? "any";
        if ((e.lineage ?? "any") !== cardLineage) mp.push(`${pos}: lineage ${e.lineage ?? "any"} is not its card's ${cardLineage}: agora enforces the row's on every start`);
      }
    }
    for (const [name, parts] of Object.entries(e.workdir?.files ?? {})) {
      for (const part of Array.isArray(parts) ? parts : [parts]) {
        if (typeof part === "string" && !existsSync(at(part))) mp.push(`${pos}: workdir ${name} part ${part} not found`);
      }
    }
    if (e.skills?.names?.length) {
      const sd = e.skills.dir ? at(e.skills.dir) : "";
      if (!sd || !isDir(sd)) mp.push(`${pos}: skills dir ${e.skills.dir} not found`);
      else for (const n of e.skills.names) if (!existsSync(path.join(sd, n))) mp.push(`${pos}: skill ${n} not found in ${e.skills.dir}`);
    }
    const mdl = e.model;
    if (mdl && !(mdl in models) && !mdl.includes("/")) mp.push(`${pos}: model ${mdl} is neither an alias in models nor a provider/model id`);
  }
  const msg = rows[`${room}.messenger`];
  if (msg) {
    const e = eff(msg);
    if (e.harness !== "agora" || e.wake !== "all" || JSON.stringify(e.rooms) !== JSON.stringify([room])) mp.push(`${room}.messenger must be harness agora, wake all, rooms [${room}]`);
  }
  const coding = rows[`${room}.coding`];
  if (coding && !isIntIn(coding.max, 1, MAX_LIVE_CAP + 1)) mp.push(`${room}.coding max must be a whole number 1..${MAX_LIVE_CAP + 1}`);
  for (const role of CEILING_ROLES) {
    const row = rows[`${room}.${role}`];
    const c = row ? eff(row).context?.ceiling : undefined;
    if (row && !(Number.isInteger(c) && (c as number) > 0)) mp.push(`${room}.${role}: context.ceiling must be a whole number of tokens: the harness holds the row to it at every turn end`);
  }
  if (mp.length) for (const m of mp) bad("manifest", m);
  else ok("manifest", `${Object.keys(rows).length} rows, every card, profile, workdir and skill path resolves`);

  // lineage
  const resolveModel = (pos: string) => {
    const m = eff(rows[pos] ?? {}).model;
    return m ? (models[m] ?? m) : undefined;
  };
  const cm = resolveModel(`${room}.coding`);
  const rm = resolveModel(`${room}.review`);
  if (!cm || !rm) bad("lineage", "coding or review row has no model");
  else if (family(cm) === family(rm)) bad("lineage", `review (${rm}) shares coding's model family (${family(cm)}, coding runs ${cm}): review must be another lineage`);
  else ok("lineage", `coding ${family(cm)}, review ${family(rm)}`);

  // grants
  const gp: string[] = [];
  const grant = man.grants?.[`${room}.orchestrator`];
  if (!grant) gp.push(`no grant for ${room}.orchestrator`);
  else {
    const r = grant.roles;
    if (r !== "open") {
      if (!Array.isArray(r) || !r.length) gp.push("roles must be \"open\" or a non-empty list");
      else for (const x of r) if (typeof x !== "string" || !/^[a-z0-9][a-z0-9_-]*$/.test(x)) gp.push(`role ${JSON.stringify(x)} is not a role segment`);
    }
    if (Array.isArray(r)) for (const x of r) if (RESERVED_ROLES.includes(x)) gp.push(`role ${x} is reserved and cannot be granted`);
    if (!Array.isArray(grant.models) || !grant.models.length) gp.push("models must be a non-empty list");
    else for (const x of grant.models) if (!(x in models)) gp.push(`allowed model ${x} is not in the manifest's models`);
    if (!isIntIn(grant.maxLive, 0, MAX_LIVE_CAP)) gp.push(`maxLive must be a whole number 0..${MAX_LIVE_CAP}`);
    if (!isIntIn(grant.maxHours, 1, MAX_HOURS_CAP)) gp.push(`maxHours must be a whole number 1..${MAX_HOURS_CAP}`);
    if (grant.card !== undefined && !existsSync(at(grant.card))) gp.push(`card ${grant.card} not found`);
  }
  for (const k of Object.keys(man.grants ?? {})) if (!(k in rows)) gp.push(`grant ${k} names no row`);
  if (gp.length) for (const m of gp) bad("grants", m);
  else ok("grants", `roles ${JSON.stringify(grant.roles)}, models ${grant.models.join("+")}, maxLive ${grant.maxLive}, maxHours ${grant.maxHours}`);

  // charter
  const chFile = path.join(dir, "CHARTER.md");
  if (!existsSync(chFile)) bad("charter", "CHARTER.md missing");
  else {
    const text = read(chFile);
    const { fm } = frontmatter(text);
    const cp: string[] = [];
    if (/\{\{/.test(text)) cp.push("an unfilled {{placeholder}} remains");
    const n = tokens(text);
    if (n > CHARTER_TOKENS) cp.push(`${n} tokens over the ${CHARTER_TOKENS} budget`);
    if (fm.room !== room) cp.push(`room field ${fm.room} is not ${room}`);
    if (fm.adoption !== inst.adoption || !ADOPTIONS.includes(fm.adoption)) cp.push(`adoption field ${fm.adoption} does not match the record (${inst.adoption})`);
    const b = inst.bounds;
    for (const [k, key] of [["r-min", "R"], ["r2-min", "R2"], ["grace-min", "I"], ["unowned-min", "B_o"]] as const) {
      if (!/^\d+$/.test(fm[k] ?? "") || Number(fm[k]) !== b[key]) cp.push(`${k} ${fm[k]} does not match the record (${key}=${b[key]})`);
    }
    if (!(b.R >= 1 && b.R2 > b.R && b.I >= 1 && b.B_o >= 1)) cp.push("bounds must be whole minutes with R < R2");
    const c12 = /^- \*\*C12\.[^\n]*$/m.exec(text)?.[0] ?? "";
    if (!c12) cp.push("no C12 adoption clause");
    else if (fm.adoption === "operator-rules" && !c12.includes("rules this charter")) cp.push("C12 does not carry the operator-rules text");
    else if (fm.adoption === "both-humans" && !c12.includes("needs both humans")) cp.push("C12 does not carry the both-humans text");
    const digest = sha(text);
    if (digest !== inst.pins?.charterSha256) cp.push(`digest ${digest.slice(0, 12)} is off its pin ${String(inst.pins?.charterSha256).slice(0, 12)} (a merged edit is re-pinned with --pin)`);
    if (cp.length) for (const m of cp) bad("charter", m);
    else ok("charter", `${n} tokens (budget ${CHARTER_TOKENS}) adoption ${fm.adoption} digest ${digest.slice(0, 12)}`);
  }

  // profile
  const pfFile = path.join(dir, "PROFILE.md");
  if (!existsSync(pfFile)) bad("profile", "PROFILE.md missing");
  else {
    const text = read(pfFile);
    const n = tokens(text);
    if (/\{\{/.test(text)) bad("profile", "an unfilled {{placeholder}} remains");
    else if (n > PROFILE_TOKENS) bad("profile", `${n} tokens over the ${PROFILE_TOKENS} budget`);
    else ok("profile", `${n} tokens (budget ${PROFILE_TOKENS}) digest ${sha(text).slice(0, 12)}`);
  }
  if (!isDir(path.join(dir, "plans"))) bad("plans", "plans/ folder missing");
  return finish();
}

function main(): number {
  let parsed;
  try { parsed = parseCli(process.argv.slice(2)); } catch (e) { console.error(`instantiate: ${(e as Error).message}`); return 2; }
  const v = parsed.values;
  try {
    if (v.help) {
      console.log(read(import.meta.path).split("\n").filter((l) => l.startsWith("//")).map((l) => l.slice(3)).join("\n"));
      return 0;
    }
    if (v.check) return check(v.check, v.seed ? path.resolve(v.seed) : undefined);
    if (v.pin) return pin(v.pin);
    return instantiate(v);
  } catch (e) {
    console.error(`instantiate: ${(e as Error).message}`);
    return e instanceof Usage ? 2 : 2;
  }
}

process.exit(main());
