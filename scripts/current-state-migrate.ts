#!/usr/bin/env bun
/**
 * current-state → previous-state migration helper. PLAN BY DEFAULT; never writes without --apply.
 *
 * WHAT IS MECHANICAL (this tool does it)
 * --------------------------------------
 *   - Finding the dated `## Recent structural changes (YYYY-MM-DD)` sections and their ages.
 *   - Moving a NAMED section's text byte-for-byte into previous-state.md at the right place
 *     (newest-first), obeying its migration rule 1: never create a duplicate heading — when the
 *     heading already exists there, the entries are appended INTO it as a labeled sub-block.
 *   - Asserting conservation: every moved byte lands, and nothing else in either file changes.
 *   - Reporting whether each section's linked tasks are still `status: active` — a cheap
 *     mechanical proxy for "this thread is in flight", which is the exact failure the
 *     2026-07-30 pass warned about (three of its biggest blocks were live work).
 *
 * WHAT IS IRREDUCIBLY JUDGMENT (this tool REFUSES to do it)
 * --------------------------------------------------------
 *   - Deciding WHAT is stale. Age is a lagging indicator of the wrong thing: the 2026-07-24
 *     pass measured the four age-flagged sections at 1,994 words against 25,060 words of
 *     un-flagged bloat. This tool therefore has NO "migrate everything older than N" mode.
 *     Sections are named explicitly on the command line, one judgment per section.
 *   - Composing the ≤3-line standing-fact digest that must REMAIN in current-state
 *     (lifecycle rule 3). A move without a digest silently deletes orientation, so --apply
 *     refuses unless a digest is supplied per section, or --no-digest is passed for a
 *     section whose threads are all closed.
 *   - Compressing a retained entry. Never. Compression can drop a fact that survives
 *     nowhere else; that is authoring, not tooling.
 *
 * SAFETY — designed against three failures observed on this tree, not imagined
 * ---------------------------------------------------------------------------
 *   1. SPLIT STATE ACROSS TWO FILES (near-miss, 2026-08-27, commit 7cda2d0b). A concurrent
 *      session's `git add` swept up the migration's current-state.md, committing the ~19,500-word
 *      REMOVAL while previous-state.md — the archive RECEIVING it — was still uncommitted. A tree
 *      reset in that window would have destroyed the content outright. Two consequences, both
 *      enforced here:
 *        - WRITE ORDER IS ADD-BEFORE-REMOVE. previous-state.md is written FIRST, current-state.md
 *          second. A crash between the two writes leaves content DUPLICATED (benign, recoverable),
 *          never absent. The reverse order is the one that can lose bytes.
 *        - The migration is ONE ATOMIC UNIT ACROSS TWO FILES. `--commit` stages exactly those two
 *          paths (never `add -A`) and commits them together. Without it the tool prints the exact
 *          two-path command as a REQUIRED next step and says why.
 *   2. CONCURRENT WRITERS ARE REAL. At least three sessions wrote current-state.md during one
 *      13-minute migration. A read-transform-write tool silently clobbers a concurrent edit, so
 *      both files are RE-READ immediately before writing and the write ABORTS if either changed
 *      underneath. Eating another session's entry is worse than the drift this tool relieves.
 *   3. AN IN-PROGRESS ARTIFACT IS COHERENT AT EVERY INTERMEDIATE STATE, so coherence is not a
 *      done-signal (knowledge/claude-tooling/subagents/a-running-agents-output-file-is-a-draft-until-it-reports).
 *      A plan read mid-write parses perfectly and is still wrong. Hence the git-cleanliness guard
 *      refuses on ANY uncommitted change to either file — the only cheap signal that distinguishes
 *      a settled surface from someone else's live draft.
 *
 *   - --apply requires --confirm as a second, separate flag.
 *   - Every write is preceded by byte-exact presence/absence assertions and a conservation
 *     check; any failed assertion aborts before touching disk.
 *
 * Usage:
 *   bun run scripts/current-state-migrate.ts                        # plan (default, read-only)
 *   bun run scripts/current-state-migrate.ts --json
 *   bun run scripts/current-state-migrate.ts --selftest             # exercise --apply on a fixture
 *   bun run scripts/current-state-migrate.ts --apply --confirm \
 *        --sections 2026-08-08,2026-08-10 --digest digests.md --commit   # the real move
 *
 * Digest file format: one `## <date>` heading per migrated section, followed by the ≤3-line
 * standing-fact text that stays behind in current-state. `## undated` names the digest for the
 * undated text (see "Undated text" below); it lands under today's heading.
 *
 * Enforcement: the forge refuses a master push that grows the body while it is over BUDGET
 * (scripts/forge-hooks/current-state-budget.sh); this tool is the remedy that refusal names.
 *
 * Exit: 0 plan/apply ok · 1 a guard refused · 64 usage.
 */

import { readFileSync, writeFileSync, existsSync, mkdtempSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { tmpdir } from "os";
import { fileURLToPath } from "url";

const OPUS = dirname(dirname(fileURLToPath(import.meta.url)));
const CURRENT = "context/current-state.md";
const PREVIOUS = "context/previous-state.md";
const MS_PER_DAY = 86_400_000;
/** Mirrors regula's CURRENT_STATE_MAX_WORDS and the forge hook scripts/forge-hooks/current-state-budget.sh. */
const BUDGET = 6000;

const EXIT = { OK: 0, REFUSED: 1, USAGE: 64 } as const;

// ── Parsing (shared shape with maintained-surface-check.ts) ─────

const DATED_RE = /^## Recent structural changes \((\d{4}-\d{2}-\d{2})\)/gm;

interface Doc {
  frontmatter: string;
  body: string;
  raw: string;
}

function readDoc(abs: string): Doc {
  const raw = readFileSync(abs, "utf8");
  const m = raw.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n/);
  return { frontmatter: m ? m[0] : "", body: m ? raw.slice(m[0].length) : raw, raw };
}

interface Section {
  date: string;
  /** The heading line, without trailing newline. */
  heading: string;
  /** Everything from the heading through the byte before the next `## `. Verbatim. */
  text: string;
  start: number;
  end: number;
}

function sections(body: string): Section[] {
  const marks: { date: string; start: number; headEnd: number }[] = [];
  for (const m of body.matchAll(DATED_RE))
    marks.push({ date: m[1], start: m.index!, headEnd: m.index! + m[0].length });

  const out: Section[] = [];
  for (let i = 0; i < marks.length; i++) {
    const end = i + 1 < marks.length ? marks[i + 1].start : nextTop(body, marks[i].headEnd);
    out.push({
      date: marks[i].date,
      heading: body.slice(marks[i].start, marks[i].headEnd),
      text: body.slice(marks[i].start, end),
      start: marks[i].start,
      end,
    });
  }
  return out;
}

function nextTop(body: string, from: number): number {
  const re = /^## /gm;
  re.lastIndex = from;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) if (m.index >= from) return m.index;
  return body.length;
}

// ── Undated text: the prepend failure mode ─────────────────────
//
// The dated-section model misses the way the file actually blew up in 2026-09: 343 entries
// prepended ABOVE the H1 and above the lifecycle header, under no dated heading at all, so this
// plan listed none of them (51K of 85K words). "Undated" is the text before the first `## `
// section that follows the lifecycle header, minus the H1 line and the header itself. It is
// never re-dated: it moves as one labeled block, and any digest for it is new text written
// today, so the digest lands under TODAY's heading.

const UNDATED = "undated";
const H1_RE = /^# Current State[^\n]*\n?/m;
// The header is every consecutive `>` line from its first. No `$` in here: under /m it
// matches at every line end and the lazy body stopped after the header's FIRST line.
const HEADER_RE = /^> \*\*SELF-MAINTAINING[^\n]*(?:\n>[^\n]*)*/m;

/** The house dates its headings in local time, not UTC (an evening run is still "today"). */
function localDate(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

interface Undated {
  /** The stray text, verbatim, with H1 and header removed; "" when there is none. */
  text: string;
  /** The body with the stray text removed: H1, header, then everything from the first section. */
  rest: string;
}

function undated(body: string): Undated | null {
  const h = body.match(HEADER_RE);
  if (!h) return null; // no header to anchor on: cannot tell stray text from structure
  const headerEnd = h.index! + h[0].length;
  const cut = nextTop(body, headerEnd);
  const head = body.slice(0, cut);
  const h1 = head.match(H1_RE);
  let stray = head.slice(0, h.index!) + head.slice(headerEnd);
  if (h1) stray = stray.replace(h1[0], "");
  const rebuilt = `${h1 ? h1[0].trimEnd() : "# Current State"}\n\n${h[0].trim()}\n\n`;
  return { text: stray.trim(), rest: rebuilt + body.slice(cut) };
}

function entries(sectionText: string): string[] {
  return sectionText
    .split(/\r?\n\r?\n/)
    .map((p) => p.trim())
    .filter((p) => p.startsWith("**"));
}

function words(s: string): number {
  const t = s.trim();
  return t ? t.split(/\s+/).length : 0;
}

// ── The in-flight proxy: are this section's linked records still open? ──

interface LinkStatus {
  target: string;
  status: string;
}

function linkedStatuses(sectionText: string): LinkStatus[] {
  const out: LinkStatus[] = [];
  const seen = new Set<string>();
  for (const m of sectionText.matchAll(/\[\[((?:\.\.\/)?(?:tasks|inbox)\/[^\]|#]+)/g)) {
    const rel = m[1].trim();
    if (seen.has(rel)) continue;
    seen.add(rel);
    // `../` links point at the sibling amore tree — not resolvable here; report as external.
    if (rel.startsWith("../")) {
      out.push({ target: rel, status: "external-tree" });
      continue;
    }
    const cands = [join(OPUS, rel), join(OPUS, `${rel}.md`)];
    const hit = cands.find(existsSync);
    if (!hit) {
      out.push({ target: rel, status: "MISSING" });
      continue;
    }
    const fm = readFileSync(hit, "utf8").match(/^---\r?\n([\s\S]*?)\r?\n---/);
    const st = fm?.[1].match(/^status:\s*(.+)$/m)?.[1].trim().replace(/['"]/g, "");
    out.push({ target: rel, status: st ?? "no-status" });
  }
  return out;
}

const OPEN_STATUSES = new Set(["active", "blocked", "review", "open", "pending"]);

// ── Plan ────────────────────────────────────────────────────────

interface Candidate {
  date: string;
  ageDays: number;
  words: number;
  entries: number;
  /** Links whose target record is still open — the in-flight signal. */
  openLinks: LinkStatus[];
  allLinks: LinkStatus[];
  /** Destination already carries this heading → rule 1 applies (sub-block append). */
  headingCollision: boolean;
}

function plan(): { candidates: Candidate[]; totalWords: number } {
  const cur = readDoc(join(OPUS, CURRENT));
  const prev = readDoc(join(OPUS, PREVIOUS));
  const prevHeadings = new Set(
    [...prev.body.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim()),
  );
  const now = Date.now();

  const u = undated(cur.body);
  const strayRow: Candidate[] =
    u && u.text
      ? [
          {
            date: UNDATED,
            ageDays: -1,
            words: words(u.text),
            entries: entries(u.text).length,
            openLinks: linkedStatuses(u.text).filter((l) => OPEN_STATUSES.has(l.status)),
            allLinks: linkedStatuses(u.text),
            headingCollision: false,
          },
        ]
      : [];

  const candidates = strayRow.concat(sections(cur.body).map((s) => {
    const links = linkedStatuses(s.text);
    return {
      date: s.date,
      ageDays: Math.floor((now - new Date(`${s.date}T00:00:00`).getTime()) / MS_PER_DAY),
      words: words(s.text),
      entries: entries(s.text).length,
      openLinks: links.filter((l) => OPEN_STATUSES.has(l.status)),
      allLinks: links,
      headingCollision: prevHeadings.has(s.heading.replace(/^##\s*/, "").trim()),
    };
  }));

  return { candidates, totalWords: words(cur.body) };
}

// ── Apply ───────────────────────────────────────────────────────

interface ApplyOpts {
  dates: string[];
  digests: Map<string, string>;
  noDigest: boolean;
  /** Root override — the self-test points this at a fixture tree. */
  root?: string;
  /** Skip the git-cleanliness guard (self-test fixture only; never for the real tree). */
  skipGitGuard?: boolean;
  /** Commit both files as ONE unit. The migration is atomic across two files or it is unsafe. */
  commit?: boolean;
  /** Test hook: mutate the tree between plan-read and write, to exercise the concurrency abort. */
  raceHook?: () => void;
}

function gitDirty(root: string, rels: string[]): string[] {
  const p = Bun.spawnSync({
    cmd: ["git", "-C", root, "status", "--porcelain", "--", ...rels],
    stdout: "pipe",
    stderr: "pipe",
  });
  return new TextDecoder()
    .decode(p.stdout ?? new Uint8Array())
    .split(/\r?\n/)
    .filter((l) => l.trim());
}

/** Non-whitespace character census — the conservation invariant a verbatim move must preserve. */
function census(s: string): number {
  return s.replace(/\s+/g, "").length;
}

function apply(o: ApplyOpts): { moved: string[]; report: string[] } {
  const root = o.root ?? OPUS;
  const curAbs = join(root, CURRENT);
  const prevAbs = join(root, PREVIOUS);
  const report: string[] = [];

  // GUARD 1 — a dirty orientation surface may be another session's in-flight edit.
  if (!o.skipGitGuard) {
    const dirty = gitDirty(root, [CURRENT, PREVIOUS]);
    if (dirty.length) {
      throw new Error(
        `REFUSED: uncommitted changes in the orientation surfaces — another session may be ` +
          `mid-edit. Commit or stash first.\n  ${dirty.join("\n  ")}`,
      );
    }
  }

  const cur = readDoc(curAbs);
  const prev = readDoc(prevAbs);
  // The exact bytes this plan was computed from. Re-checked immediately before writing:
  // three sessions wrote this file during one 13-minute migration, so "I read it a moment
  // ago" is not a claim about what is on disk now.
  const curAtRead = cur.raw;
  const prevAtRead = prev.raw;
  const curSecs = sections(cur.body);
  const stray = undated(cur.body);

  // GUARD 2 — every named section must exist ("undated" exists when stray text does).
  const missing = o.dates.filter((d) =>
    d === UNDATED ? !(stray && stray.text) : !curSecs.some((s) => s.date === d),
  );
  if (missing.length) throw new Error(`REFUSED: no such section(s): ${missing.join(", ")}`);

  // GUARD 3 — a move without a digest silently deletes orientation.
  if (!o.noDigest) {
    const undigested = o.dates.filter((d) => !o.digests.has(d));
    if (undigested.length) {
      throw new Error(
        `REFUSED: no digest supplied for ${undigested.join(", ")}. Rule 3 leaves a ≤3-line ` +
          `standing-fact digest behind; composing it is authoring, not tooling. Supply ` +
          `--digest <file>, or pass --no-digest if these threads are genuinely closed.`,
      );
    }
  }

  const beforeCensus = census(cur.body) + census(prev.body);

  // Build the new current-state: named sections replaced by their digest (or removed).
  let newCurBody = cur.body;
  const moved: string[] = [];
  const stamp = localDate();
  let unplaced = ""; // the undated text as it will read in the archive (inner `## ` demoted)
  if (o.dates.includes(UNDATED)) {
    newCurBody = stray!.rest;
    unplaced = stray!.text.replace(/^## /gm, "### ");
    report.push(`moved undated text: ${words(stray!.text)} words, ${entries(stray!.text).length} entries`);
    const digest = o.digests.get(UNDATED);
    if (digest) {
      // The digest is new text written today, so it lands under today's heading.
      const todayHead = `## Recent structural changes (${stamp})`;
      const t = sections(newCurBody).find((x) => x.date === stamp);
      if (t) {
        const at = t.start + t.heading.length;
        newCurBody = newCurBody.slice(0, at) + `\n\n${digest.trim()}` + newCurBody.slice(at);
      } else {
        const first = sections(newCurBody)[0];
        const at = first ? first.start : newCurBody.length;
        newCurBody = newCurBody.slice(0, at) + `${todayHead}\n\n${digest.trim()}\n\n` + newCurBody.slice(at);
      }
      report.push(`  undated digest (${words(digest)} words) left under ${todayHead}`);
    }
  }
  for (const date of [...o.dates].filter((d) => d !== UNDATED).sort().reverse()) {
    const s = sections(newCurBody).find((x) => x.date === date)!;
    const digest = o.digests.get(date);
    // the heading may or may not carry its own newline: always leave one blank line before the digest
    const replacement = digest ? `${s.heading.trimEnd()}\n\n${digest.trim()}\n\n` : "";
    newCurBody = newCurBody.slice(0, s.start) + replacement + newCurBody.slice(s.end);
    moved.push(s.text);
    report.push(
      `moved ${date}: ${words(s.text)} words, ${entries(s.text).length} entries` +
        (digest ? ` (digest ${words(digest)} words left behind)` : " (no digest)"),
    );
  }

  // Build the new previous-state, newest-first, obeying rule 1 (never duplicate a heading).
  let newPrevBody = prev.body;
  for (const text of moved) {
    const s = sections(text)[0];
    const headingText = s.heading.replace(/^##\s*/, "").trim();
    const existing = [...newPrevBody.matchAll(/^## (.+)$/gm)].find(
      (m) => m[1].trim() === headingText,
    );
    if (existing) {
      // Rule 1: append INTO the existing section as a labeled sub-block.
      const at = existing.index! + existing[0].length;
      const end = nextTop(newPrevBody, at);
      const block =
        `\n*Migrated from current-state.md ${stamp} — additional entries under this ` +
        `heading. Verbatim as they stood.*\n\n` +
        s.text.slice(s.heading.length).trim() +
        "\n\n";
      newPrevBody = newPrevBody.slice(0, end) + block + newPrevBody.slice(end);
    } else {
      // Newest-first insertion: before the first `## ` heading that is an OLDER dated section.
      const marks = [...newPrevBody.matchAll(DATED_RE)];
      const older = marks.find((m) => m[1] < s.date);
      const at = older ? older.index! : nextTop(newPrevBody, 0);
      const block = s.text.trimEnd() + "\n\n";
      newPrevBody = newPrevBody.slice(0, at) + block + newPrevBody.slice(at);
    }
  }
  if (unplaced) {
    // Undated text goes on top of the archive as one block: it has no date to sort by.
    const at = nextTop(newPrevBody, 0);
    const block =
      `## Unplaced entries (no dated heading in current-state; migrated ${stamp})\n\n` +
      `*Migrated from current-state.md ${stamp}: text that sat above the H1 or the lifecycle ` +
      `header under no dated heading. Verbatim; inner \`## \` headings demoted to \`### \`.*\n\n` +
      unplaced +
      "\n\n";
    newPrevBody = newPrevBody.slice(0, at) + block + newPrevBody.slice(at);
  }

  // ── Assertions, all before any write ──────────────────────────
  if (unplaced) {
    if (!newPrevBody.includes(unplaced))
      throw new Error("ABORT: undated text is not byte-present in the destination");
    if (newCurBody.includes(stray!.text))
      throw new Error("ABORT: undated text still present in the source");
  }
  const digestCensus = [...o.digests.values()].reduce((n, d) => n + census(d), 0);
  const labelCensus = census(newPrevBody) + census(newCurBody) - beforeCensus - digestCensus;

  for (const text of moved) {
    const s = sections(text)[0];
    const bodyOnly = s.text.slice(s.heading.length).trim();
    // A heading-only section carries nothing to conserve, and `includes("")` is always true,
    // which made an empty section impossible to migrate (found on the 2026-09-03 heading).
    if (!bodyOnly) continue;
    if (!newPrevBody.includes(bodyOnly)) {
      throw new Error(`ABORT: migrated section ${s.date} is not byte-present in the destination`);
    }
    if (newCurBody.includes(bodyOnly)) {
      throw new Error(`ABORT: migrated section ${s.date} still present in the source`);
    }
  }
  if (labelCensus < 0) {
    throw new Error(
      `ABORT: conservation failed — ${-labelCensus} non-whitespace characters would be LOST`,
    );
  }
  report.push(
    `conservation ok: +${labelCensus} non-whitespace chars (migration labels), 0 lost`,
  );

  // ── GUARD 4 — did either file change underneath us since the plan was computed? ──
  if (o.raceHook) o.raceHook();
  if (readFileSync(curAbs, "utf8") !== curAtRead || readFileSync(prevAbs, "utf8") !== prevAtRead) {
    throw new Error(
      `REFUSED: ${CURRENT} or ${PREVIOUS} changed on disk since this migration was computed — ` +
        `a concurrent session is writing. Nothing was changed. Re-run the plan.`,
    );
  }

  // ADD BEFORE REMOVE. A crash between these two writes must duplicate content, never lose it.
  writeFileSync(prevAbs, prev.frontmatter + newPrevBody, { encoding: "utf8" });
  writeFileSync(curAbs, cur.frontmatter + newCurBody, { encoding: "utf8" });
  report.push(`wrote ${PREVIOUS} (archive, first) then ${CURRENT} (source, second)`);

  if (o.commit) {
    // Exactly two paths, named. Never `git add -A` on a shared dirty trunk.
    const add = Bun.spawnSync({ cmd: ["git", "-C", root, "add", "--", CURRENT, PREVIOUS], stderr: "pipe" });
    if (add.exitCode !== 0)
      throw new Error(
        "ABORT: `git add` of the two paths failed — files are WRITTEN but UNCOMMITTED; commit them together by hand NOW",
      );
    const NL = String.fromCharCode(10);
    const msg =
      `current-state: migrate ${o.dates.join(", ")} to previous-state` +
      NL +
      NL +
      "Atomic across both files: the removal and the archive land in one commit." +
      NL +
      report.map((r) => `- ${r}`).join(NL);
    const ci = Bun.spawnSync({ cmd: ["git", "-C", root, "commit", "-m", msg], stdout: "pipe", stderr: "pipe" });
    if (ci.exitCode !== 0)
      throw new Error(
        "ABORT: commit failed — files are WRITTEN and STAGED; commit them together by hand NOW",
      );
    report.push("committed both files as one unit");
  } else {
    const NL2 = String.fromCharCode(10);
    report.push(
      [
        "NOT COMMITTED. REQUIRED NEXT STEP — commit BOTH paths together, now:",
        `    git -C ${root} add -- ${CURRENT} ${PREVIOUS} && git -C ${root} commit`,
        "  A commit carrying the removal without the archive leaves the migrated content in",
        "  NEITHER committed file (observed 2026-08-27, commit 7cda2d0b). Do not let another",
        "  session's `git add` reach these paths first — pass --commit next time.",
      ].join(NL2),
    );
  }
  return { moved, report };
}

// ── Digest file parsing ─────────────────────────────────────────

function parseDigests(abs: string): Map<string, string> {
  const out = new Map<string, string>();
  const raw = readFileSync(abs, "utf8");
  const parts = raw.split(/^## (\d{4}-\d{2}-\d{2}|undated)\s*$/m);
  for (let i = 1; i < parts.length; i += 2) out.set(parts[i], parts[i + 1] ?? "");
  return out;
}

// ── Self-test: exercise --apply against a fixture, never the real tree ──

function selftest(): number {
  const root = mkdtempSync(join(tmpdir(), "cs-migrate-"));
  mkdirSync(join(root, "context"), { recursive: true });
  const fm = "---\ntype: context\n---\n";
  const cur =
    fm +
    "# Current State\n\n" +
    "## Recent structural changes (2026-08-20)\n\n**Newest entry.** Body A.\n\n" +
    "## Recent structural changes (2026-08-10)\n\n**Older entry.** Body B with [[tasks/nope]].\n\n" +
    "## Tasks / Inbox / Reminders\n\nPointer stub.\n";
  const prev =
    fm +
    "# Previous State\n\n" +
    "## Recent structural changes (2026-08-05)\n\n**Archived.** Body C.\n";
  writeFileSync(join(root, CURRENT), cur, "utf8");
  writeFileSync(join(root, PREVIOUS), prev, "utf8");

  const digests = new Map([["2026-08-10", "\n**Older entry.** Standing fact + [[tasks/nope]].\n"]]);
  const { report } = apply({
    dates: ["2026-08-10"],
    digests,
    noDigest: false,
    root,
    skipGitGuard: true,
  });

  const outCur = readFileSync(join(root, CURRENT), "utf8");
  const outPrev = readFileSync(join(root, PREVIOUS), "utf8");
  const checks: [string, boolean][] = [
    ["moved body absent from current-state", !outCur.includes("Body B with")],
    ["moved body present in previous-state", outPrev.includes("Body B with")],
    ["digest left behind in current-state", outCur.includes("Standing fact")],
    ["untouched newer section survives", outCur.includes("Body A")],
    ["pointer stub survives", outCur.includes("Pointer stub")],
    ["archive newest-first ordering", outPrev.indexOf("2026-08-10") < outPrev.indexOf("2026-08-05")],
    ["archive pre-existing section survives", outPrev.includes("Body C")],
    ["no duplicate heading created", (outPrev.match(/## Recent structural changes \(2026-08-10\)/g) ?? []).length === 1],
  ];

  // Second leg: a collision must append as a sub-block, never a duplicate heading.
  writeFileSync(join(root, CURRENT), cur, "utf8");
  apply({ dates: ["2026-08-20"], digests: new Map(), noDigest: true, root, skipGitGuard: true });
  writeFileSync(
    join(root, CURRENT),
    fm + "# Current State\n\n## Recent structural changes (2026-08-20)\n\n**Second wave.** Body D.\n\n## Tasks\n\nx\n",
    "utf8",
  );
  apply({ dates: ["2026-08-20"], digests: new Map(), noDigest: true, root, skipGitGuard: true });
  const collided = readFileSync(join(root, PREVIOUS), "utf8");
  checks.push([
    "collision appends as sub-block (rule 1)",
    (collided.match(/## Recent structural changes \(2026-08-20\)/g) ?? []).length === 1 &&
      collided.includes("Body D") &&
      collided.includes("Body A"),
  ]);

  // Third leg: the digest guard must refuse. Restore a section for it to act on first.
  writeFileSync(join(root, CURRENT), cur, "utf8");
  let refused = false;
  try {
    apply({ dates: ["2026-08-20"], digests: new Map(), noDigest: false, root, skipGitGuard: true });
  } catch (e) {
    refused = String((e as Error).message).startsWith("REFUSED: no digest");
  }
  checks.push(["missing-digest guard refuses", refused]);

  // Fourth leg: a concurrent write between plan-read and write must ABORT, changing nothing.
  writeFileSync(join(root, CURRENT), cur, "utf8");
  const prevBefore = readFileSync(join(root, PREVIOUS), "utf8");
  let raced = false;
  try {
    apply({
      dates: ["2026-08-20"],
      digests: new Map(),
      noDigest: true,
      root,
      skipGitGuard: true,
      // Another session lands an entry after the plan was computed.
      raceHook: () =>
        writeFileSync(
          join(root, CURRENT),
          cur + String.fromCharCode(10) + "**Concurrent entry.** Body E." + String.fromCharCode(10),
          "utf8",
        ),
    });
  } catch (e) {
    raced = String((e as Error).message).includes("changed on disk since this migration");
  }
  const curAfterRace = readFileSync(join(root, CURRENT), "utf8");
  checks.push(["concurrent-write guard refuses", raced]);
  checks.push([
    "concurrent entry survives the refusal",
    curAfterRace.includes("Concurrent entry"),
  ]);
  checks.push(["archive untouched by the refusal", readFileSync(join(root, PREVIOUS), "utf8") === prevBefore]);

  // Fifth leg: the prepend failure mode (2026-09). Stray text above the H1 AND between the
  // lifecycle header and the first section, one embedded `## ` heading inside it.
  const hdr = "> **SELF-MAINTAINING — standing reality only.** Lifecycle.\n>\n> Rule two.\n";
  const pile =
    fm +
    "**Prepended above H1.** Body P1 [[tasks/nope]].\n\n" +
    "# Current State\n\n" +
    "**Prepended below H1.** Body P2.\n\n## Prior checkpoints (embedded)\n\n**Old checkpoint.** Body P3.\n\n" +
    hdr +
    "\n## Recent structural changes (2026-08-20)\n\n**Dated entry.** Body Q.\n\n" +
    "## Tasks / Inbox / Reminders\n\nPointer stub.\n";
  writeFileSync(join(root, CURRENT), pile, "utf8");
  const plan5 = undated(readDoc(join(root, CURRENT)).body)!;
  checks.push(["plan sees all three stray blocks", ["Body P1", "Body P2", "Body P3"].every((b) => plan5.text.includes(b))]);
  checks.push(["plan leaves dated text out of undated", !plan5.text.includes("Body Q")]);
  const today = localDate();
  apply({
    dates: [UNDATED],
    digests: new Map([[UNDATED, "- **Prepended threads.** Standing fact + [[tasks/nope]]."]]),
    noDigest: false,
    root,
    skipGitGuard: true,
  });
  const c5 = readFileSync(join(root, CURRENT), "utf8");
  const p5 = readFileSync(join(root, PREVIOUS), "utf8");
  checks.push(["undated text gone from current-state", !["Body P1", "Body P2", "Body P3"].some((b) => c5.includes(b))]);
  checks.push(["undated text in archive, one labeled block", p5.includes("## Unplaced entries") && ["Body P1", "Body P2", "Body P3"].every((b) => p5.includes(b))]);
  checks.push(["embedded ## demoted in archive", p5.includes("### Prior checkpoints (embedded)") && !p5.includes("\n## Prior checkpoints")]);
  checks.push(["H1 and header survive, in order", c5.indexOf("# Current State") < c5.indexOf("SELF-MAINTAINING") && c5.includes("> Rule two.")]);
  checks.push(["undated digest under today's heading", c5.indexOf(`## Recent structural changes (${today})`) < c5.indexOf("Prepended threads") && c5.indexOf("Prepended threads") < c5.indexOf("Body Q")]);
  checks.push(["dated section untouched", c5.includes("Body Q") && c5.includes("Pointer stub")]);

  for (const line of report) console.log(`  ${line}`);
  console.log("");
  let bad = 0;
  for (const [name, ok] of checks) {
    console.log(`  ${ok ? "ok  " : "FAIL"} ${name}`);
    if (!ok) bad++;
  }
  console.log(`\nfixture: ${root}`);
  console.log(bad === 0 ? "\nselftest OK" : `\nselftest FAILED: ${bad}`);
  return bad === 0 ? EXIT.OK : EXIT.REFUSED;
}

// ── CLI ─────────────────────────────────────────────────────────

function flagValue(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(name);
  if (i === -1) return undefined;
  const v = argv[i + 1];
  return v && !v.startsWith("--") ? v : undefined;
}

const argv = process.argv.slice(2);
const has = (f: string) => argv.includes(f);

if (has("--selftest")) process.exit(selftest());

if (!has("--apply")) {
  const { candidates, totalWords } = plan();
  if (has("--json")) {
    console.log(JSON.stringify({ totalWords, candidates }, null, 2));
    process.exit(EXIT.OK);
  }
  console.log(
    `PLAN (read-only). ${CURRENT}: ${totalWords} words across ${candidates.length} sections ` +
      `(budget ${BUDGET}${totalWords > BUDGET ? "; OVER: the forge refuses any push that grows it" : ""}).\n`,
  );
  console.log("date        age   words  entries  open links  dest    verdict");
  console.log("-".repeat(78));
  for (const c of candidates) {
    const verdict = c.date === UNDATED
      ? "UNPLACED — move it; digest lands under today"
      : c.openLinks.length
      ? "IN FLIGHT — judgment"
      : c.allLinks.length
        ? "threads closed"
        : "no links — read it";
    console.log(
      `${c.date.padEnd(10)}  ${c.ageDays < 0 ? "  —" : String(c.ageDays).padStart(3)}d  ${String(c.words).padStart(5)}  ` +
        `${String(c.entries).padStart(7)}  ${String(c.openLinks.length).padStart(10)}  ` +
        `${(c.headingCollision ? "MERGE" : "new").padEnd(6)}  ${verdict}`,
    );
  }
  console.log(
    "\n`open links` counts linked task/inbox records still in an open status — a mechanical\n" +
      "proxy for an in-flight thread, NOT a decision. Age is not the criterion: the 2026-07-24\n" +
      "pass measured its four age-flagged sections at 1,994 words against 25,060 words of\n" +
      "un-flagged bloat. Read the section, then name it explicitly:\n" +
      "\n  bun run scripts/current-state-migrate.ts --apply --confirm --sections <dates> --digest <file>\n" +
      "\nNothing was changed.",
  );
  process.exit(EXIT.OK);
}

// --apply path
if (!has("--confirm")) {
  console.error("USAGE: --apply requires --confirm as a separate flag. Nothing was changed.");
  process.exit(EXIT.USAGE);
}
const csv = flagValue(argv, "--sections");
if (!csv) {
  console.error(
    "USAGE: --apply requires --sections <YYYY-MM-DD,...>. There is deliberately no\n" +
      "'everything older than N' mode — WHICH sections are stale is judgment, one per section.",
  );
  process.exit(EXIT.USAGE);
}
const digestPath = flagValue(argv, "--digest");
try {
  const { report } = apply({
    dates: csv.split(",").map((s) => s.trim()).filter(Boolean),
    digests: digestPath ? parseDigests(digestPath) : new Map(),
    noDigest: has("--no-digest"),
    commit: has("--commit"),
  });
  for (const line of report) console.log(line);
  console.log("\nRe-run `bun run scripts/maintained-surface-check.ts` and `regula lint` to verify.");
  process.exit(EXIT.OK);
} catch (e) {
  console.error(String((e as Error).message));
  process.exit(EXIT.REFUSED);
}
