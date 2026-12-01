# `@vitrum/regula` API digest — for the `packages/daemon/` parse/index core

> Audience: the new `packages/daemon/` (a Bun HTTP daemon) which will import `@vitrum/regula`
> as its parse + document-model core. This is a read-only survey of regula's exported surface,
> the cold-index feasibility exhibit, and the workspace wiring a new sibling package needs.
> Source of truth is the code under `packages/regula/src/`; signatures below are copied verbatim.

## 0. TL;DR for the indexer author

- **regula owns writes + the pure document model** (schema, lifecycle, placement, frontmatter
  parse, per-folder list scans, lint). **The Rust daemon owns reads** (index, graph, backlinks,
  fuzzy search). The new Bun daemon is re-taking the read/index side *in Bun*, reusing regula's
  parse path (`readDoc` / gray-matter) instead of re-encoding it.
- **What regula gives you for free:** `readDoc`/`tryReadDoc` (gray-matter parse + the
  date-normalization gotcha handled), `OrgDocument`, the `Frontmatter` shape, the full status/type
  domain enums + placement functions, `relPath`/`slugify`/`extractTitle`, and per-type list verbs
  (`listTasks`/`listInbox`/`listKnowledge`/`listReminders`/`listForge`) + getters.
- **The single biggest gap:** regula has **no wikilink extraction and no backlink / link-map /
  graph resolver** — and **no document enumerator that spans all org roots** in one call, and **no
  file-watch / incremental invalidation.** The cold-index bench *inlines* all of this (see §2); none
  of it is an exported regula function. The daemon must build the wikilink+link-map+backlink layer
  itself (or port it from the bench) on top of regula's parse primitives.

## 1. Package identity + deps

`packages/regula/package.json`:

```json
{
  "name": "@vitrum/regula",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "main": "src/index.ts",
  "scripts": { "test": "bun test" },
  "dependencies": { "gray-matter": "^4.0.3" },
  "devDependencies": { "@types/node": "latest", "bun-types": "latest" }
}
```

- **Only runtime dep is `gray-matter@^4.0.3`.** No build step — `main` points at raw `src/index.ts`
  (TS run directly by Bun). Consumers import `@vitrum/regula` and Bun resolves to `src/index.ts`.
- **Public entry** (`src/index.ts`) is a barrel re-exporting the whole surface:
  ```ts
  export * from './schema';
  export * from './errors';
  export * from './util';
  export * from './doc';
  export * from './task';
  export * from './knowledge';
  export * from './inbox';
  export * from './reminder';
  export * from './forge';
  export * from './lint';
  export * from './status';
  ```

## 2. Feasibility exhibit — `scripts/cold-index-bench.ts` (the daemon's cold-index shape)

This script is the empirical exhibit that a Bun daemon can cold-index the full org corpus fast
(the "793ms full-corpus cold index" figure). It **simulates the daemon's cold-start index build
using regula's real production parse path (gray-matter)** but **inlines every stage** — it does NOT
import regula; it reimports `gray-matter` and reimplements the walk/wikilink/link-map itself.
This is exactly the code the daemon should lift and put *behind* regula-typed structures.

**Config (what the daemon indexes):**
```ts
const ORG = process.argv[2] ?? '/home/user/house';
const ROOTS = ['tasks', 'knowledge', 'inbox', 'context', 'forge', 'archive', 'reminders'];
const EXCLUDE = new Set(['node_modules', '.git', 'target', 'dist', '.next', 'coverage']);
```
Note the ROOTS set (7 org roots) is **broader** than what any single regula list-verb walks, and
broader than lint's roots (`['tasks','knowledge','inbox','reminders']`). It adds `context`, `forge`,
`archive`. There is no regula function that enumerates this union — the bench's `walk` is bespoke.

**The five timed pipeline stages (all inlined, data structures noted):**

1. **Phase 1 — enumerate.** Recursive `walk(dir, out)` over `ROOTS`, skipping symlinks and `EXCLUDE`
   dirs, collecting `.md` files → `files: string[]` (absolute paths). `readdirSync(dir,{withFileTypes:true})`,
   try/catch per dir (unreadable dir → skip).
2. **Phase 2 — read.** `for (f of files)` → `readFileSync(f,'utf-8')` into `bodies: Map<string,string>`
   (abs path → raw text); accumulates `bytes`. Unreadable file skipped silently.
3. **Phase 3 — frontmatter parse (gray-matter — the regula production parser).** `for ([f,s] of bodies)`
   → `matter(s)` into `fm: Map<string,Record<string,unknown>>` and `content: Map<string,string>`;
   counts `parsed` / `parseFailures`. On parse failure, falls back to raw body for link extraction
   (`content.set(f, s)`). **Note: the bench calls `matter(s)` WITHOUT the `{}` options arg — so it
   uses gray-matter's content cache. regula deliberately passes `matter(raw, {})` to skip the cache
   (see §3 doc.ts gotcha). The daemon should use regula's `readDoc`/`tryReadDoc`, not the bench's
   bare `matter(s)`, to get the cache-skip + Date-normalization for free.**
4. **Phase 4 — wikilink extraction.** Regex `/\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g` over each
   document's content → `outbound: Map<string,string[]>` (abs path → array of raw link targets, `.trim()`ed);
   counts `linkCount`. **This regex + this Map is the entire wikilink layer; nothing like it exists in
   regula's exports.**
5. **Phase 5 — stem map + resolve pass (backlink accumulation).** Builds
   `stemMap: Map<string,string[]>` keyed by lowercased filename stem (`rel.split(sep).pop()!.replace(/\.md$/,'').toLowerCase()`)
   → array of org-relative paths. Then for every outbound link, splits to its stem, looks up in
   `stemMap`, and classifies: `missing` (no hit), `ambiguous` (>1 hit), else `resolved` +
   `backlinks.set(hits[0], count+1)` where `backlinks: Map<string,number>`. This is described in-comment
   as "the shape of the daemon's `resolve_link_ctx` fast path" — i.e. the bare-stem backlink resolver.

**Takeaway for the daemon:** stages 1, 4, 5 (enumerate-all-roots, wikilink extract, stem/link-map/
backlink) are the daemon's own job — regula stops at stage 2–3 (read + parse per file, per folder).
Reuse `readDoc` for stages 2–3; port stages 1/4/5 from the bench and give them regula-quality types.

## 3. `doc.ts` — the parse core (what the daemon reuses directly)

```ts
export interface OrgDocument {
  path: string;          // Absolute path on disk.
  frontmatter: Frontmatter;
  content: string;       // Body with the frontmatter block stripped.
}

export function readDoc(filePath: string): OrgDocument
export function tryReadDoc(filePath: string): OrgDocument | null
export function writeDoc(filePath: string, frontmatter: Frontmatter, content: string): void
export function deleteDoc(orgRoot: string, ref: string): { path: string }
```

- **`readDoc`** — `existsSync` → `RegulaError('NOT_FOUND')` if absent; `readFileSync(...,'utf-8')`;
  `matter(raw, {})`; on YAML throw wraps as `RegulaError('INVALID', 'Malformed frontmatter in <file>: …')`.
  Returns frontmatter passed through `normalizeYamlDates` (see the gotcha below).
- **`tryReadDoc`** — `readDoc` in a try/catch returning `null`. **This is the one the list/enumerate
  paths use** so a single malformed file can't break a batch. The daemon's indexer should use
  `tryReadDoc` per file and count failures, exactly as the list verbs do.
- **The gray-matter cache gotcha (verbatim from the code, load-bearing for the daemon):** regula calls
  `matter(raw, {})` with an options object *specifically to skip gray-matter's content cache*. The cache
  is "doubly unsafe: (1) it returns the SAME data reference for identical content, so a verb mutating
  one doc's frontmatter poisons another's; (2) it caches the file object BEFORE parsing, so when YAML
  throws the cached entry has empty data and the NEXT read of that content returns empty frontmatter
  WITHOUT throwing." **The daemon must keep passing the options arg (or call `readDoc`) — never bare
  `matter(raw)` — or malformed files will silently index as blank.**
- **`writeDoc`** — `matter.stringify(content, normalizeYamlDates(frontmatter))`. Defense-in-depth date
  normalization at the write boundary too.

## 3a. `util.ts` — path + date + title utilities

```ts
export function today(date: Date = new Date()): string          // YYYY-MM-DD, LOCAL time (not toISOString)
export function localIso(date: Date = new Date()): string       // YYYY-MM-DDTHH:mm:ss, no zone
export function normalizeYamlDates(v: unknown): unknown         // Date → schema date-string, recursively
export function slugify(text: string): string                   // lowercase, non-alnum→'-', trimmed
export function relPath(orgRoot: string, filePath: string): string  // org-root-relative POSIX (fwd slashes)
export function extractTitle(content: string, filePath: string): string  // first H1, else de-slugged filename
```

- **`normalizeYamlDates` is the date-normalization gotcha the daemon must respect.** gray-matter/js-yaml
  parses an unquoted YAML date (`created: 2026-05-28`) into a **`Date` object at UTC midnight**, not a
  string. Left raw those Dates (a) scramble string sorts, (b) leak full ISO timestamps into JSON, (c)
  re-serialize as `2026-05-28T00:00:00.000Z` on the next write. `readDoc` runs this so callers get clean
  `YYYY-MM-DD` strings; date-only Dates → `YYYY-MM-DD`, time-bearing → full ISO. **If the daemon ever
  parses frontmatter without going through `readDoc`, it must call `normalizeYamlDates` itself** — see
  `forge.ts`'s `asDate`/`asTime` helpers, which re-handle this because the forge lister sometimes bypasses
  `readDoc` (it does its own `matter(raw,{})` to preserve manifest-shape fields).
- **`relPath` is the canonical path form** in every result envelope (forward slashes on Windows). The
  daemon's index keys should use the same org-relative POSIX form for cross-client consistency.
- **`extractTitle`** — the title-resolution the list verbs use (first `^#\s+(.+)$` H1, else de-slugged
  basename with Title Case). Reuse it so daemon-served titles match CLI/TUI titles.

## 4. `schema.ts` — the pure spine (types, status domains, placement)

Total functions, no I/O. This is the whole document-model vocabulary the indexer classifies against.

```ts
export type DocType = 'task' | 'knowledge' | 'inbox' | 'reminder' | 'forge' | 'ticket';

// Tasks
export const TASK_STATUSES = ['active','blocked','review','backlog','incubating','paused','complete'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export function isTaskStatus(s: string): s is TaskStatus
export function taskFolder(status: TaskStatus): string   // 'tasks' | 'tasks/review' | … | 'tasks/completed'
                                                          // NB asymmetry: status 'complete' → folder 'completed'
export const BLOCKED_ON_REASONS = ['decision','peer','corpus','hardware','external'] as const;
export type BlockedOnReason = (typeof BLOCKED_ON_REASONS)[number];
export function isBlockedOnReason(s: string): s is BlockedOnReason

// Reminders
export const REMINDER_STATUSES = ['pending','snoozed','ongoing','completed','dismissed'] as const;
export type ReminderStatus = (typeof REMINDER_STATUSES)[number];
export function isReminderStatus(s: string): s is ReminderStatus
export function reminderFolder(status: ReminderStatus): string  // 'reminders/completed' for completed|dismissed, else 'reminders'

// Inbox
export const INBOX_TYPES = ['emails','tickets','ideas','decisions','investigations','captures'] as const;
export type InboxType = (typeof INBOX_TYPES)[number];
export const LIFECYCLED_INBOX_TYPES = ['ideas','decisions','investigations'] as const;
export type LifecycledInboxType = (typeof LIFECYCLED_INBOX_TYPES)[number];
export const INBOX_TERMINAL_STATUSES = ['resolved','dropped','superseded'] as const;
export type InboxStatus = 'open' | (typeof INBOX_TERMINAL_STATUSES)[number];
export function isInboxTerminalStatus(s: string): boolean
export function inboxFolder(type: InboxType, status: InboxStatus = 'open'): string
                                            // 'inbox/<type>/resolved' if terminal, else 'inbox/<type>'

// Frontmatter shape (index signature carries type-specific fields)
export interface Frontmatter {
  type: DocType;
  status?: string;
  created?: string;
  updated?: string;
  completed?: string | null;
  tags?: string[];
  [key: string]: unknown;
}
```

The placement functions (`taskFolder`/`reminderFolder`/`inboxFolder`) are the inverse of what the
indexer needs going the other way — but they encode the status↔folder mapping the daemon can use to
validate/derive placement. The `*STATUSES` / `*_TYPES` const arrays are the enumerable domains for
faceting an index.

## 5. `errors.ts` — typed errors + CLI exit mapping

```ts
export type RegulaErrorCode = 'NOT_FOUND' | 'EXISTS' | 'CONFLICT' | 'USAGE' | 'INVALID';
export class RegulaError extends Error {
  constructor(public readonly code: RegulaErrorCode, message: string)
}
```

`readDoc` throws `NOT_FOUND` / `INVALID`. The daemon's HTTP layer should catch `RegulaError` and map
`code` → HTTP status (mirroring how the CLI maps to exit codes; see §8).

## 6. The list verbs + getters (per-type folder scans — daemon-independent)

All list verbs are **per-folder `readdirSync` scans using `tryReadDoc`** (skip malformed), each
returning a **projection type** (not the full `OrgDocument`), sorted. None of them span all roots;
none extract wikilinks. These are the closest thing regula has to an enumerator — the daemon can call
them for typed listings, but for a *whole-corpus* graph index it needs the bench-style walk (§2).

### tasks (`task.ts`)
```ts
export interface TaskListItem {
  path: string; title: string; status?: string; tags: string[];
  created?: string; completed?: string | null; blockedBy: string[]; blockedOn?: string;
}
export function listTasks(orgRoot: string, opts: { status?: TaskStatus } = {}): TaskListItem[]  // newest first
export interface TaskDetail { path: string; title: string; frontmatter: Frontmatter; content: string; }
export function getTask(orgRoot: string, ref: string): TaskDetail
export function findTask(orgRoot: string, ref: string): string   // abs path, by slug or org-rel path, across all task folders
```
Scans `TASK_FOLDERS = ['tasks','tasks/review','tasks/backlog','tasks/incubating','tasks/paused','tasks/completed']`.
`active`/`blocked` share `tasks/` root, so a status filter also checks the `status` field.

Write verbs (relevant only if the daemon proxies writes — it likely won't, regula-via-CLI owns writes):
`createTask`, `setTaskStatus` (atomic status+folder reconcile), `completeTask`, `pauseTask`, `blockTask`,
`updateTaskMeta`.

### knowledge (`knowledge.ts`)
```ts
export interface KnowledgeListItem { path: string; title: string; tags: string[]; updated?: string; created?: string; }
export function listKnowledge(orgRoot: string, opts: { folder?: string } = {}): KnowledgeListItem[]  // recursive; most-recently-updated first
export interface KnowledgeDetail { path: string; title: string; frontmatter: Frontmatter; content: string; }
export function getKnowledge(orgRoot: string, ref: string): KnowledgeDetail
```
`listKnowledge` is the one list verb that **recurses subfolders** (knowledge is a tree). Skips
`node_modules`/`.git`. Write verbs: `createKnowledge`, `updateKnowledge`.

### inbox (`inbox.ts`)
```ts
export interface InboxListItem {
  path: string; type: string; title: string; status?: string;
  source?: string; created?: string; resolved: boolean; tags: string[];
}
export function listInbox(orgRoot: string, opts: { includeResolved?: boolean; type?: InboxType } = {}): InboxListItem[]
                          // DEFAULT excludes inbox/<type>/resolved/ (the open queue); newest first
export interface InboxDetail { path: string; type: string; title: string; frontmatter: Frontmatter; content: string; }
export function getInbox(orgRoot: string, ref: string): InboxDetail   // by org-rel path only (no cross-type slug)
```
`listInbox` walks each `INBOX_TYPES` folder one level; `resolved/` subdir only included when
`includeResolved`. Write verbs: `captureInbox`, `resolveInbox`, `moveInbox`, `archiveInbox`.

### reminders (`reminder.ts`)
```ts
export type RepeatType = 'daily' | 'weekly' | 'monthly' | 'custom';
export interface ReminderListItem {
  path: string; title: string; status?: string; remindAt?: string;
  snoozedUntil?: string | null; repeat?: string | null; tags: string[];
}
export function listReminders(orgRoot: string, opts: { status?: ReminderStatus } = {}): ReminderListItem[]
export interface ReminderDetail { path: string; title: string; frontmatter: Frontmatter; content: string; }
export function getReminder(orgRoot: string, ref: string): ReminderDetail
export function findReminder(orgRoot: string, ref: string): string
```
Scans `['reminders','reminders/completed']`. Write/lifecycle verbs: `createReminder`, `setReminderStatus`,
`completeReminder`, `dismissReminder`, `snoozeReminder`, `updateReminder`.

### forge (`forge.ts`) — the only lister with a lenient-parse fallback
```ts
export interface ForgeListItem {
  path: string; title: string; status?: string; tags: string[]; created?: string;
  pipeline?: string; recipe?: string; goal?: string; role?: string; layer?: number;
  triggeredBy?: string; reviewStatus?: string; dreamAction?: string;
  depth?: number; width?: number; totalAgents?: number; started?: string; completed?: string;
}
export function listForge(orgRoot: string): ForgeListItem[]
       // LIGHT_ROOTS = ['forge/sessions','forge/dreams','forge/proposals','forge/recipes']; excludes heavy handles/output
export function forgePipelineDirs(orgRoot: string): string[]                              // pipeline names with on-disk artifacts
export function listForgePipelineDetails(orgRoot: string, pipeline: string): ForgeListItem[]  // heavy per-pipeline load
export type ProposalTarget = 'applied' | 'rejected' | 'stale';
export function markDreamActed(orgRoot, ref): { path: string; status: string }
export function markPipelineReviewed(orgRoot, ref): { path: string; reviewStatus: string }
export function resolveProposal(orgRoot, ref, target: ProposalTarget): { oldPath; newPath; status }
```
**forge is the model for parse-resilience the daemon's indexer should copy:** `readForgeItem` does ONE
`readFileSync`, tries `matter(raw,{})` (cache-skipped), and on YAML throw falls back to
`parseFrontmatterLenient` — a line-by-line parser that survives Mercury dream manifests with unquoted
colons in values (`goal: Dream cycle: audit …`) that strict js-yaml rejects. It also re-implements
`asDate`/`asTime` date coercion because it bypasses `readDoc`. **If the daemon indexes `forge/` it will
hit these malformed-but-meaningful manifests — plan for the lenient fallback, don't just `tryReadDoc`.**

## 7. `lint.ts` + `status.ts` — validators and the orientation summary

### lint (`lint.ts`)
```ts
export type LintSeverity = 'error' | 'warning';
export interface LintIssue { path: string; field: string; issue: string; severity: LintSeverity; }
export interface LintResult { filesScanned: number; errorCount: number; warningCount: number; valid: boolean; issues: LintIssue[]; }
export const CURRENT_STATE_MAX_WORDS = 6000;
export const CURRENT_STATE_STALE_DAYS = 21;
export function lintCurrentState(content: string, path: string, now: Date = new Date()): LintIssue[]
export function lintDoc(fm: Frontmatter, path: string, dirRel: string): LintIssue[]   // dirRel = org-rel dir, powers placement check
export interface LintOptions { folder?: string; }
export function lint(orgRoot: string, opts: LintOptions = {}): LintResult
```
`lint` walks `['tasks','knowledge','inbox','reminders']` (or one `folder`), plus the targeted
`context/current-state.md` check on a full-tree run. `lintDoc` is the per-doc placement + schema
validator (status↔folder drift is what it catches). Note lint's internal `walkMd` skips
`node_modules`/`.git` — a private recursive walker, not exported.

### status (`status.ts`) — pure regula orientation counts (daemon-independent by design)
```ts
export type TaskStatusCounts = Record<TaskStatus, number>;
export function summarizeTasks(orgRoot: string): TaskStatusCounts
export type InboxSummary = Record<'captures'|'ideas'|'decisions'|'investigations', number> & { total: number };
export function summarizeInbox(orgRoot: string): InboxSummary
export interface ReminderSummary { active: number; overdue: number; dueWithin7d: number; }
export function summarizeReminders(orgRoot: string, now: Date = new Date()): ReminderSummary
export interface MercurySummary { pendingDreams: number; pendingProposals: number; }
export function summarizeMercury(orgRoot: string): MercurySummary
export interface StatusSummary { tasks: TaskStatusCounts; inbox: InboxSummary; reminders: ReminderSummary; mercury: MercurySummary; }
export function getStatusSummary(orgRoot: string, now: Date = new Date()): StatusSummary
```
`getStatusSummary` composes the four list verbs into the orientation-count summary — "works with the
daemon down" is its explicit design point. A natural cheap endpoint for the new daemon to expose.

## 8. Workspace wiring — what a new `packages/daemon/` needs

**Repo layout:** `instruments/vitrum/` is a **pnpm workspace** (`pnpm-workspace.yaml` → `packages: ['packages/*']`)
with `packageManager: pnpm@9.0.0` and turbo for the client build. Existing packages: `regula`, `cli`,
`tui`, `client` (Tauri/React), `mcp`, `parity`. **regula, cli, tui, parity are Bun-run TypeScript** (no
build; `bin`/scripts point at raw `.ts`/`.tsx`).

**How consumers depend on regula** (`cli` and `tui` both):
```json
"dependencies": { "@vitrum/regula": "workspace:*" }
```
That's the entire wiring — `workspace:*` + pnpm symlinks `node_modules/@vitrum/regula` → `packages/regula`,
and Bun resolves the bare import `@vitrum/regula` to its `main` (`src/index.ts`). Consumers just:
```ts
import * as regula from '@vitrum/regula';                 // cli/src/commands.ts (namespace)
import { readDoc, writeDoc, listTasks, type Frontmatter } from '@vitrum/regula';  // named (tui)
```
**No tsconfig `references` / project-references are used** — each package has a standalone tsconfig with
`"moduleResolution": "bundler"`, `"allowImportingTsExtensions": true`, `"noEmit": true`. Cross-package
type resolution rides pnpm's symlink + `main`, not TS path mapping. (The tui adds `paths` only for React
de-duping, not for regula.)

**Minimal `packages/daemon/package.json`:**
```json
{
  "name": "@vitrum/daemon",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "description": "The Vitrum Bun index/read daemon — parses via @vitrum/regula, serves the index over HTTP.",
  "scripts": {
    "test": "bun test",
    "start": "bun src/index.ts"
  },
  "dependencies": {
    "@vitrum/regula": "workspace:*"
  },
  "devDependencies": {
    "@types/node": "latest",
    "bun-types": "latest"
  }
}
```
- `@vitrum/regula: "workspace:*"` is the only line needed to import the parse/index core. Run
  `pnpm install` once at the workspace root to link it.
- Bun's built-in HTTP (`Bun.serve`) needs no extra dep; add gray-matter directly only if you parse
  outside regula (you shouldn't — go through `readDoc`).
- Runnable with `bun src/index.ts` (or `bun run start`). No build step, matching the other Bun packages.

**Minimal `packages/daemon/tsconfig.json`** (copy `packages/cli/tsconfig.json` verbatim — it's the
non-JSX Bun profile):
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "types": ["bun-types", "node"]
  },
  "include": ["src"]
}
```
(Add `"scripts"` to `include` if you add a `scripts/` dir like regula does.)

**Org-root resolution** is a CLI concern, not regula's — regula functions all take `orgRoot: string`
as their first arg. The pattern to copy is `cli/src/org-root.ts`:
```ts
export function resolveOrgRoot(start: string = process.cwd()): string | null
// $VITRUM_ORG_ROOT if set, else walk up looking for a CLAUDE.md beside a tasks/ dir; null → REFUSE (no cwd fallback)
```
The daemon should resolve the org root once at startup the same way (env `VITRUM_ORG_ROOT` first,
then marker walk) and pass it into every regula call. **This is not exported from regula** — port it.

## 9. House conventions to mirror

### Test setup (bun test)
- **Runner: `bun test`** (each package's `"test": "bun test"`). regula has **10 test files, 83 `test(...)`
  cases total** (`doc.test.ts` 7, `forge.test.ts` 9, `inbox.test.ts` 10, `knowledge.test.ts` 4,
  `lint.test.ts` 16, `reads.test.ts` 7, `reminder.test.ts` 5, `schema.test.ts` 6, `status.test.ts` 6,
  `task.test.ts` 13). Tests live **beside source** as `*.test.ts` in `src/`.
- **House style** (`reads.test.ts` is the model): `import { test, expect, beforeEach, afterEach } from 'bun:test';`
  then a **real-tmpdir fixture** — `mkdtempSync(join(tmpdir(),'regula-'))` in `beforeEach`,
  `rmSync(root,{recursive:true,force:true})` in `afterEach`. Tests exercise the real fs verbs against a
  throwaway org root (no mocking). `test('descriptive sentence', () => { … expect(...).toEqual(...) })`.
  Mirror this for the daemon (spin a tmp org, index it, assert on the built structures).

### CLI / envelope contract (in `cli/src/contract.ts`, NOT in regula — port if the daemon also has a CLI face)
The "house CLI contract" is defined cli-side, shared with the other house CLIs:
```ts
export const EXIT = { OK:0, ACTIONABLE:1, INFRA:2, USAGE:64, UNAVAILABLE:69, INTERNAL:70, TIMEOUT:124 } as const;
export function exitForRegulaCode(code: RegulaErrorCode): number   // USAGE→64; NOT_FOUND/EXISTS/CONFLICT/INVALID→1; else 70
export interface OkEnvelope { ok: true; [k: string]: unknown; }
export interface FailEnvelope { ok: false; error: { code: string; message: string }; command: string; }
export function ok(payload: Record<string, unknown>): OkEnvelope
export function fail(code: string, message: string, command: string): FailEnvelope
export function parseArgs(args: string[], booleanFlags?: string[]): ParsedArgs
export function unknownFlags(parsed, spec): string[]
export function str(...), csv(...), bool(...)   // flag coercion helpers
```
- **ok-first envelope**: every JSON response is `{ ok: true, command, ...payload }` or
  `{ ok: false, error: { code, message }, command }`. The CLI emits `JSON.stringify(obj, null, 2)`
  to stdout + a one-line `code: message` to stderr on failure. An HTTP daemon should reuse the same
  envelope *shape* for JSON responses (map `RegulaError.code` → HTTP status like the CLI maps it → exit
  code). These helpers are trivial to re-implement daemon-side (they're not exported from regula).

## 10. Gap register — what an indexer needs that regula does NOT provide

| Need | In regula? | Where it lives instead |
|------|-----------|------------------------|
| Parse one doc (frontmatter + body) | **Yes** — `readDoc`/`tryReadDoc` | `doc.ts` |
| Date-normalization on parse | **Yes** — `normalizeYamlDates` via `readDoc` | `util.ts` |
| Per-type folder listing | **Yes** — `listTasks`/`listInbox`/`listKnowledge`/`listReminders`/`listForge` | list verbs |
| Whole-corpus enumeration across all 7 roots | **No** | inlined `walk` in the bench (§2 phase 1) |
| Wikilink extraction | **No** | inlined regex in the bench (§2 phase 4); Rust daemon otherwise |
| Link map / backlink resolver / graph | **No** | inlined stem-map+backlink in the bench (§2 phase 5); Rust daemon `resolve_link_ctx` |
| Fuzzy / full-text search index | **No** | Rust daemon |
| File-watch / incremental re-index invalidation | **No** | nobody yet — daemon must add it |
| Lenient frontmatter recovery for malformed manifests | **Partial** — only inside `forge.ts` (`parseFrontmatterLenient`, not exported) | port it if indexing `forge/` |
| Org-root resolution | **No** (regula takes `orgRoot` as arg) | `cli/src/org-root.ts` — port |

**Bottom line:** regula is a solid parse + document-model + per-folder-scan core, but the **entire
graph/link/backlink/whole-corpus-enumeration + watch layer is absent** — it must be built in the daemon
(the cold-index bench is the working prototype of it, ready to be lifted and typed against regula's
`OrgDocument`/`Frontmatter`).
