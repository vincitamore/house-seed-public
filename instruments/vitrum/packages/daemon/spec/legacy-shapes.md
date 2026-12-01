# Legacy Vitrum daemon — CORE endpoint response-shape spec

> Response-shape specification for the 11 CORE HTTP endpoints of the legacy Vitrum
> Rust/Axum daemon, written to spec a byte-shape-identical Bun/TypeScript rewrite.
>
> **Sources**: the Rust handlers under
> `archive/instruments/vitrum-legacy/src-tauri/src/server/` (`routes.rs`,
> `projects.rs`, `index.rs`, `document.rs`, `mod.rs`; archived 2026-07-03) **plus**
> empirical ground-truth against the then-live legacy daemon at `http://127.0.0.1:3847`
> (captured 2026-07-02). Where code and live disagree, the **live response wins**
> and the divergence is flagged. Endpoint/case set is the CORE tier of
> `packages/parity/src/inventory.ts` + `packages/parity/src/cases.ts`
> (11 endpoints, 22 cases). Related: `skill://vitrum`.

---

## 0. Global conventions (apply to every endpoint)

### 0.1 No envelope
There is **no** wrapper object (`{ok, data}` etc.). The HTTP body **is** the
payload directly — a JSON object or a JSON array, per endpoint. JSON is emitted
**compact** (axum `Json` → `serde_json::to_vec`): no spaces after `:`/`,`, no
pretty-printing, no trailing newline.

### 0.2 Response headers
All JSON `200`s carry exactly:
```
content-type: application/json
vary: origin, access-control-request-method, access-control-request-headers
access-control-allow-origin: *
content-length: <n>
date: <RFC1123>
```
The `vary` + `access-control-allow-origin: *` pair comes from a permissive
tower-http CORS layer applied globally in `mod.rs` (present on **every** response
incl. errors). `/api/assets/*` overrides `content-type` (see §7) and adds
`cache-control: private, max-age=300`. Error responses (`400`/`404`/`403`) drop
`content-type` unless they carry a text body (the `400` query-rejection does:
`content-type: text/plain; charset=utf-8`).

### 0.3 Two serialization regimes — THE central parity fact
The daemon serializes response bodies **two different ways**, and the key
ordering differs between them:

- **Regime A — struct field order.** Handlers that return `Json(T)` for a
  `#[derive(Serialize)]` struct emit keys in **struct-declaration order**
  (serde default). `#[serde(rename=...)]` renames a key but keeps its position;
  `#[serde(skip_serializing_if="Option::is_none")]` omits the key entirely when
  the value is `None`. Endpoints: `/api/health`, `/api/status`,
  `/api/launch-presets`, `/api/graph`, `/api/projects`, `/api/projects/*/tree`,
  `/api/projects/*/file/*`, and the `/api/search` **envelope**
  (`query,count,total,items`).

- **Regime B — alphabetical keys (BTreeMap).** Anything routed through
  `serde_json::to_value(...)` becomes a `serde_json::Value::Object`, whose backing
  map is a **`BTreeMap`** → keys are emitted in **byte-lexicographic (alphabetical)
  order**, NOT struct order. This governs every `OrgDocument` embedded in
  `/api/files` `.items[]`, `/api/search` `.items[]`, and the **entire top-level
  object** of `/api/files/{*path}` (get_file), plus the small `json!({...})`
  objects inside `resolvedBacklinks`/`resolvedOutbound`. **Array element order is
  preserved** (tags/links/backlinks keep their `Vec` order); only object *keys*
  are alphabetized.

> Implementer note: a Bun rewrite must reproduce both regimes exactly. JS object
> key order is insertion-order, so Regime B requires explicitly sorting keys
> lexicographically (by UTF-16/byte code unit — all keys are ASCII here, so plain
> `.sort()` on the ASCII key strings matches Rust's `BTreeMap` byte order).

### 0.4 The `OrgDocument` shape (Regime B — used by files-list, search, get_file)
Defined in `document.rs`. Serialized via `to_value` → alphabetical keys. Field
inventory (rename + omission rules as they affect the wire):

| Wire key (alphabetical) | Rust field | Type | Presence |
|---|---|---|---|
| `backlinks` | backlinks | `string[]` (org-relative paths) | **always** (may be `[]`) |
| `content` | content | `string` | get_file only (body, frontmatter stripped); omitted elsewhere (`skip_if None`) |
| `created` | created | `string\|null` | **always** (null when absent) |
| `dreamAction` | dream_action (`rename`) | `string` | omit-when-null |
| `excerpt` | excerpt | `string` | omit-when-null (present when body has prose) |
| `goal` | goal | `string` | omit-when-null (forge) |
| `layer` | layer | `number` | omit-when-null (forge) |
| `links` | links | `string[]` (raw wikilink targets) | **always** (may be `[]`) |
| `path` | path | `string` (org-relative, `/`-separated) | **always** |
| `pipeline` | pipeline | `string` | omit-when-null (forge) |
| `recipe` | recipe | `string` | omit-when-null (forge) |
| `resolvedBacklinks` | (inserted, get_file) | `object[]` | get_file only |
| `resolvedOutbound` | (inserted, get_file) | `object[]` | get_file only |
| `reviewStatus` | review_status (`rename`) | `string` | omit-when-null (forge) |
| `role` | role | `string` | omit-when-null (forge) |
| `signature` | signature | `object` | omit-when-null (signed docs) |
| `status` | status | `string\|null` | **always** (null when absent) |
| `tags` | tags | `string[]` | **always** (may be `[]`) |
| `title` | title | `string` | **always** |
| `triggeredBy` | triggered_by (`rename`) | `string` | omit-when-null (forge) |
| `type` | doc_type (`rename`) | `string` | **always** |
| `updated` | updated | `string\|null` | **always** (null when absent) |

**Always-present keys** (Option fields WITHOUT `skip`): `created`, `status`,
`updated` serialize as JSON `null`, not omitted. The omit-when-null fields DO
disappear. So a bare knowledge/tag doc serializes exactly these keys
(alphabetical): `backlinks, created, excerpt, links, path, status, tags, title,
type, updated` — with `created/status/updated` = `null` when the frontmatter
lacks them.

**`type` derivation** (`document.rs::infer_type`): frontmatter `type` wins,
lowercased and mapped (`task→task`, `knowledge→knowledge`, `inbox→inbox`,
`reminder→reminder`, `project→project`, `tag-index|tag→tag`, `forge|dream→forge`,
`archive→archive`, `scratchpad→scratchpad`). If no/unknown frontmatter type,
inferred from the **top-level path segment** (`tasks→task`, `knowledge→knowledge`,
`inbox→inbox`, `reminders→reminder`, `projects→project`, `tags→tag`,
`forge→forge`, `archive→archive`, `scratchpad→scratchpad`, else `other`).

**`title`**: first `# H1` line in the file; else filename stem (minus extension).
**`created`**: frontmatter `created`, falling back to `started` (forge manifests).
**`links`**: regex `\[\[([^\]|]+)(?:\|[^\]]+)?\]\]` capture group 1 — the raw
target text before any `|label`, in document order, **not deduped** at parse time.
**`excerpt`**: first prose line of body (skips blank / `#` / `---` / `> ` lines),
internal whitespace collapsed to single spaces, cut at ~120 chars on a char
boundary. `None` (omitted) if no prose line.

### 0.5 Error model
- Handlers return `Result<Json<T>, StatusCode>`; the error arm is a **bare status
  code with an empty body** (`content-length: 0`, no `content-type`). Seen on
  `404` (unindexed doc / missing asset / unknown project) and `403` (path escape).
- **Query deserialization failure** (missing required field / wrong type) is an
  axum `QueryRejection`: HTTP **`400`**, `content-type: text/plain; charset=utf-8`,
  body = `Failed to deserialize query string: <detail>` (e.g. `missing field \`q\``).
- **Unknown query params are ignored** (serde structs are not
  `deny_unknown_fields`): `/api/files?tag=x&folder=y&bogus=1` → `200`, extras
  dropped. Confirmed live.

### 0.6 Ordering / determinism (critical — see also §12 gotchas)
`index.get_documents()`, `index.search()`, and `index.get_stats()` all iterate a
**`HashMap`** (`std::collections::HashMap<String, OrgDocument>`). Rust's default
`HashMap` uses a per-process random seed, so iteration order is:
- **Stable within one running daemon process** (map not mutated) → byte-stable
  across repeated requests in the same run (this is why the parity recorder
  records + replays within one "moment"), **and**
- **NOT stable across daemon restarts** (reseeded) and can shift when the file
  watcher mutates the index.

Consequently the element order of `/api/files.items`, `/api/search.items` (within
a score tier), `/api/graph.nodes`/`.links`, and `status.tags.top`/`.recent`
(within count/date ties) is **hash-order, not a defined sort**. A rewrite cannot
reproduce the exact legacy order byte-for-byte across restarts; parity is defined
per-moment. Where a stable order matters, the rewrite should impose an explicit
tiebreak (e.g. path-sort) and the parity harness should treat intra-tier order as
ignorable. Deterministic sub-orders that ARE reproducible are called out per
endpoint below.

---

## 1. `GET /api/health`
Handler `routes::health`. Case: `plain`.

- **Query params**: none.
- **Status/headers**: `200`, `application/json`. No auth.
- **Shape** (Regime A, struct `HealthResponse`):
  ```json
  {"status":"ok","timestamp":"2026-07-02T17:25:26.955832700+00:00"}
  ```
  - `status`: constant `"ok"`.
  - `timestamp`: `chrono::Utc::now().to_rfc3339()` — **advances every call**
    (parity IGNORE path: `timestamp`). RFC3339 with 9 fractional digits and a
    `+00:00` offset (not `Z`).

---

## 2. `GET /api/status`
Handler `routes::status`. Case: `plain`.

- **Query params**: none.
- **Status/headers**: `200`, `application/json`.
- **Shape** (Regime A, struct `StatusResponse`): top-level key order
  `server, documents, tags, recent`. Live excerpt (trimmed):
  ```json
  {"server":{"uptime":47521,"connectedClients":1,"lastIndexed":"2026-07-02T17:25:27.036920300+00:00"},
   "documents":{"total":6119,"byType":{"task":401,"knowledge":1024,"forge":2075,"tag":1657,...},
                "byStatus":{"complete":541,"applied":99,"open":118,"active":41,...}},
   "tags":{"total":10,"top":[{"tag":"forge","count":2148},{"tag":"gatherer","count":533}, ... 10 items]},
   "recent":[{"path":"knowledge/.../x.md","title":"...","type":"knowledge","updated":"2026-07-02"}, ... 5 items]}
  ```
- **Field semantics**:
  - `server.uptime` (`u64`): whole seconds since process start
    (`start_time.elapsed().as_secs()`). **Non-deterministic** (parity IGNORE).
  - `server.connectedClients`: hardcoded `1` (rename of `connected_clients`).
  - `server.lastIndexed`: `Utc::now().to_rfc3339()` — **not** a real index time;
    advances every call (parity IGNORE). Same RFC3339 form as health.
  - `documents.total`: `index.documents.len()` — **all** indexed docs including
    `archive/` and `**/resolved/**`.
  - `documents.byType` / `byStatus` (renames of `by_type`/`by_status`): counts
    that **EXCLUDE** any doc whose path `starts_with("archive/")` **or**
    `contains("/resolved/")` (live-working-set counts). So `Σ byType < total`.
    Both are JSON objects built from `HashMap` → **key order is hash-random**
    (not sorted). `byStatus` only counts docs that have a `status`.
  - `tags.total`: **`top_tags.len()` after truncation to 10** — i.e. it is
    `min(distinctTagCount, 10)`, NOT the true distinct-tag count. Live shows `10`.
  - `tags.top`: tag→count over ALL docs' `tags`, sorted by `count` **descending**,
    truncated to 10. Ties broken by `HashMap` order (non-deterministic). Each item
    `{tag, count}` (struct order).
  - `recent`: docs with `updated != null`, sorted by `updated` **string-descending**
    (lexicographic on the ISO date string), truncated to **5**. Item shape
    `{path, title, type, updated}` (struct order; `type` renamed from `doc_type`).
    Date-tie order is hash-random.

---

## 3. `GET /api/launch-presets`
Handler `routes::list_launch_presets`. Case: `plain`.

- **Query params**: none.
- **Status/headers**: `200`, `application/json`.
- **Shape** (Regime A, `Vec<LaunchPreset>`): a JSON **array**, fixed 2 elements,
  fixed order `[mercury, claude]`. Item key order:
  `id, name, icon, description, cwd, initial_input`.
  ```json
  [{"id":"mercury","name":"Mercury","icon":"☿","description":"Persistent agency daemon (bun start)",
    "cwd":"/home/user/house/instruments/mercury","initial_input":"bun start\r"},
   {"id":"claude","name":"claude","icon":"✵","description":"Claude Code at org root",
    "cwd":"/home/user/house","initial_input":"claude --system-prompt \".\"\r"}]
  ```
- **Semantics**: `cwd` values are resolved absolute paths against `org_root`
  (mercury = `<org_root>/instruments/mercury`; claude = `<org_root>`). On Windows
  these are backslash paths (JSON-escaped `\\`). `icon` is a single glyph
  (`\u{263F}` ☿, `\u{2735}` ✵). `initial_input` ends in `\r` (CR). `icon` and
  `description` are `Option` but always `Some` here (both always present).
  Deterministic — fully static except the interpolated `org_root`.

---

## 4. `GET /api/files`
Handler `routes::list_files`. Cases: `all`, `type-knowledge`, `type-task`,
`prefix-knowledge-arch`, `exclude-forge`.

- **Query params** (struct `ListFilesQuery`, all optional):
  - `type` (rename of `doc_type`): keep docs whose `type` **exactly equals** this
    (case-sensitive against the derived type string).
  - `prefix`: keep docs whose `path.starts_with(prefix)` (raw prefix, no trailing
    `/` inserted — `knowledge/architecture/` is used verbatim).
  - `exclude_prefix`: drop docs whose `path.starts_with(exclude_prefix)`.
  - Filters compose (AND). **Client also sends `tag`/`folder`; the handler ignores
    them** (not in the struct). Unknown params ignored (→ `200`).
- **Status/headers**: `200`, `application/json`.
- **Shape** (Regime A envelope, Regime B items):
  ```json
  {"count":6119,"items":[ <OrgDocument>, <OrgDocument>, ... ]}
  ```
  - `count`: `items.len()` **after filtering**.
  - `items`: array of `OrgDocument`s (Regime B — **alphabetical keys**, see §0.4).
    Source set is **all** indexed docs (`get_documents()`, includes
    archive/resolved — no working-set exclusion here, unlike status counts).
    Element order = `HashMap` iteration order (**hash-random**, see §0.6).
    `content` is never present here (only `excerpt`).
- **Live excerpts**:
  ```json
  // a tag doc (minimal): note created/status/updated=null present, alphabetical keys
  {"backlinks":[],"created":null,"excerpt":"*Documents tagged with #tier-b-plus*",
   "links":["operator-authenticated-governance-tier-for-mercury"],"path":"tags/tier-b-plus.md",
   "status":null,"tags":[],"title":"# Tier B Plus","type":"tag","updated":null}
  // a forge doc: pipeline + status + tags present (forge fields interleave alphabetically)
  {"backlinks":[],"created":"2026-02-24","links":[],"path":"forge/proposals/applied/....md",
   "pipeline":"dream-2026-02-24T10-39-08-self-orient","status":"applied",
   "tags":["forge","proposal","self-orient"],"title":"...","type":"forge","updated":null}
  ```
- **Observed case counts** (live, 2026-07-02, indicative not frozen): `all`=6119,
  `type=knowledge`=1025, `type=task`=410, `prefix=knowledge/architecture/`=447,
  `exclude_prefix=forge/`=4067. (`type` counts here differ from `status.byType`
  because status excludes archive/resolved and files-list does not — e.g.
  knowledge 1025 vs 1024.)

---

## 5. `GET /api/files/{*path}` (get_file)
Handler `routes::get_file`. Cases: `voice-with-backlinks`, `knowledge-readme`,
`not-found`.

- **Path param**: `path` = org-relative doc path (e.g. `context/voice.md`). Axum
  `{*path}` captures the remainder incl. slashes.
- **Query params**: none.
- **Status/headers**: `200` `application/json` when the path is an **indexed** doc;
  **`404` empty body** otherwise. Note: only *indexed markdown docs* resolve —
  a real on-disk file that isn't indexed (e.g. `.../server/routes.rs`, or any
  path under the non-indexed roots) returns `404`. `context/__parity_nonexistent__.md`
  → `404`.
- **Shape** (Regime B — the **whole object is alphabetical-keyed**). The handler
  takes the `OrgDocument` (with `content` = body via `get_document_with_content`),
  `to_value`s it, then **inserts** `resolvedBacklinks` and `resolvedOutbound` —
  which sort into alphabetical position (between `recipe`/`path` region and
  `reviewStatus`). Live top-level key order for `voice.md`:
  ```
  backlinks, content, created, excerpt, links, path,
  resolvedBacklinks, resolvedOutbound, status, tags, title, type, updated
  ```
  (forge docs would additionally interleave `pipeline`, `recipe`, `role`, etc.)
  - `content`: full body text, **frontmatter stripped** (`extract_body`) — the
    raw file minus the leading `---`…`---` block. Present here (unlike list/search).
  - `backlinks`: `string[]` of org-relative paths (the raw backlink set the index
    computed). `links`: `string[]` of raw outbound wikilink targets (deduped in
    the resolved view but raw+possibly-dup here).
  - `resolvedBacklinks`: for each backlink path that resolves to an indexed doc,
    `{"path","title","type"}` (alphabetical). Backlinks that don't resolve are
    dropped (filter_map). Order follows the `backlinks` array order.
  - `resolvedOutbound`: one entry per **distinct** outbound link (dedup via a
    `HashSet` in first-seen order). Two shapes:
    - Resolved: `{"resolvedPath","target","title","type"}` (alphabetical).
      `target` = the raw wikilink text; `resolvedPath` = the bound doc path;
      `title`/`type` from the target doc (may be `null` if the bound path isn't
      in the index).
    - Unresolved (`Skip` or `Missing` from the resolver): `{"target"}` only.
- **Live excerpts**:
  ```json
  // resolvedBacklinks[0]
  {"path":".claude/worktrees/.../context/cross-project-hook.md","title":"Cross-Project Hook","type":"other"}
  // resolvedOutbound resolved entry
  {"resolvedPath":"knowledge/practices/agent-operational-mode-inverts-human-deferral-defaults.md",
   "target":"knowledge/practices/agent-operational-mode-inverts-human-deferral-defaults",
   "title":"Agent operational mode inverts human-software-engineering deferral defaults","type":"knowledge"}
  // resolvedOutbound unresolved entry
  {"target":"project-map#Principle Lattice"}
  ```
  (voice.md live: `backlinks`=62, `resolvedBacklinks`=62, `links`=2,
  `resolvedOutbound`=2.)
- **`resolve_link_ctx` resolution ladder** (`index.rs`) — governs both
  `resolvedOutbound` here and placeholder minting in `/api/graph`. For target `T`
  written in doc `D`:
  0. Strip `|label` and `#anchor`, trim. Empty → `Missing`.
  5. **Scheme-qualified** (`^[a-z][a-z0-9+.-]*://`, e.g. `skill://`, `https://`)
     → `Skip` (checked first).
  1/2. **Exact / org-root-relative path**: lowercased `T`, or `T` + `.md`, equals
     an indexed path (`path_map`) → `Resolved`.
  3. **Doc-relative** (`./` or `../`): normalize against `D`'s directory. Escapes
     org root (`../materia/…`) → `Skip`. In-root exact (±`.md`) → `Resolved`; else
     fall through.
  4. **Unique-stem fallback**: basename stem of `T` (last segment minus a trailing
     `.md` only — `governance.ts` stays `governance.ts`), lowercased, `≠ readme`,
     `≠ claude`; if exactly ONE indexed doc has that stem → `Resolved`. `≥2` →
     ambiguous, never guess.
  4b. **Project-name**: `projects/<name>` folder name → its README/CLAUDE path.
  6. Else → `Missing`.
  In `resolvedOutbound`, both `Skip` and `Missing` render as the bare
  `{"target"}` form (the doc references it but it binds to no node).

---

## 6. `GET /api/assets/{*path}`
Handler `routes::get_asset`. Case: `vercel-svg`.

- **Path param**: `path` = org-relative file path. **NON-JSON** body — raw file
  bytes.
- **Query params**: none.
- **Status/headers**:
  - `200` with `content-type: <mime>` and `cache-control: private, max-age=300`
    (plus the global CORS headers) on success.
  - `404` (empty) when the file doesn't exist (`canonicalize` fails) or isn't a
    regular file.
  - `403` (empty) when the canonicalized path escapes `org_root` (traversal guard).
- **Body**: the exact file bytes, unmodified.
- **MIME map** (by lowercased extension; else `application/octet-stream`):
  `jpg|jpeg→image/jpeg`, `png→image/png`, `gif→image/gif`, `webp→image/webp`,
  `svg→image/svg+xml`, `bmp→image/bmp`, `ico→image/x-icon`, `avif→image/avif`,
  `pdf→application/pdf`.
- **Live** (`.../public/vercel.svg`):
  ```
  content-type: image/svg+xml
  cache-control: private, max-age=300
  content-length: 128
  body: <svg fill="none" xmlns="http://www.w3.org/2000/svg" viewBox=...
  ```
- Note: unlike get_file, the asset route serves ANY file type under org_root that
  passes the canonicalize+prefix guard (not limited to the markdown index).

---

## 7. `GET /api/search`
Handler `routes::search`. Cases: `q-sovereignty`, `q-vitrum`, `q-empty`.

- **Query params** (struct `SearchQuery`): `q` (**required** — missing → `400`).
  Client/tui also send `type`/`tag`/`limit`; **handler ignores them** (struct is
  `{q}` only).
- **Status/headers**: `200` `application/json` on any present `q` (even empty
  result set). Missing `q` → **`400`** `text/plain` body
  `Failed to deserialize query string: missing field \`q\``.
- **Shape** (Regime A envelope, Regime B items): top-level order
  `query, count, total, items`.
  ```json
  {"query":"sovereignty","count":50,"total":50,"items":[ <OrgDocument>, ... ]}
  ```
  - `query`: echoes the raw `q` verbatim.
  - `count` == `total` == `items.len()` — both are the same number (the code sets
    both to `items.len()`), **capped at 50** (see scoring). Empty result → `0`.
  - `items`: array of `OrgDocument` (Regime B, alphabetical keys, §0.4). `content`
    NOT present (index copies carry `content: None`); `excerpt` present when the
    doc has one.
- **Scoring / ordering** (`index.rs::search`, `fuzzy_matcher::SkimMatcherV2::default`):
  - Query is lowercased once. For each doc compute:
    `total = title_score*3 + path_score + max_tag_score*2`, where each `*_score`
    is `SkimMatcherV2.fuzzy_match(field, query_lower)` (0 if no match). Tag score
    is the **max** over the doc's tags.
  - Keep docs with `total > 0`.
  - Sort by score **descending** (`sort_by` is a **stable** sort → ties keep the
    incoming `HashMap` order, which is hash-random — intra-tier order is
    non-deterministic across restarts).
  - **`take(50)`** — hard cap of 50 results. `count`/`total` therefore max out at 50.
- **Live excerpts**:
  ```json
  // search item key order (alphabetical, no content):
  ["backlinks","created","excerpt","links","path","status","tags","title","type","updated"]
  // q=zzq_no_such_term_xyz →
  {"query":"zzq_no_such_term_xyz","count":0,"total":0,"items":[]}
  ```
  (`q=sovereignty` and `q=vitrum` both returned the full 50-item cap.)

---

## 8. `GET /api/graph`
Handler `routes::graph` (+ helpers in `routes.rs`). Cases: `plain-wiki`,
`edges-semantic`, `edges-both`, `scope-folder-arch`.

- **Query params** (struct `GraphScopeParams`, all optional):
  - `scope`: `workspace` (default) | `folder:<path>` | `seed:<id>` | `tag:<name>`.
    Parsed by `parse_scope` — split on the **first** `:`. Bare `workspace`/absent →
    `("workspace", None)`. Unknown kind (e.g. `bogus:xyz`) → **empty graph** (0
    nodes/0 links) with the kind/value echoed back (graceful, not an error).
  - `depth` (`u32`, default `1`): BFS hop limit; **only** used for `scope=seed`.
  - `group_by` (rename `group_by`): `type` (default) | `folder` | `project` | `tag`.
    Trimmed; empty → `type`. Unknown value → falls back to doc-only graph.
  - `include_tags` (`bool`, default true): parsed/reserved; no current effect.
  - `edges`: `wiki` (default) | `semantic` | `both`. `parse_edges_mode`: only the
    exact strings `"semantic"` and `"both"` switch mode; **everything else (incl.
    unknown values, empty) → `wiki`**. Confirmed: `edges=garbage` == `edges=wiki`.
- **Status/headers**: always `200`, `application/json` (even empty/unknown scope).
- **Shape** (Regime A, struct `GraphResponse`): top-level order
  `nodes, links, scope, clusters`.
  ```json
  {"nodes":[ <GraphNode> ... ], "links":[ <GraphLink> ... ],
   "scope":{"kind":"workspace","groupBy":"type","nodeCount":6376,"linkCount":15818},
   "clusters":[]}
  ```

### 8.1 `scope` object (`ResolvedScope`, Regime A)
Key order `kind, [value], [depth], groupBy, nodeCount, linkCount`:
- `kind`: echoed scope kind (`workspace|folder|seed|tag|<unknown>`).
- `value`: the part after `:` — **omitted** (`skip_if None`) for `workspace`;
  present for folder/seed/tag/unknown.
- `depth`: **only present when `kind == "seed"`** (`skip_if None` otherwise);
  the echoed/defaulted hop count.
- `groupBy` (rename): resolved group axis, always present (default `"type"`).
- `nodeCount` / `linkCount` (renames): `nodes.len()` / `links.len()` of THIS
  response (post-merge).
- Live: `folder` scope → `{"kind":"folder","value":"knowledge/architecture","groupBy":"type","nodeCount":478,"linkCount":847}`;
  `seed:…&depth=2` → `{"kind":"seed","value":"context/voice.md","depth":2,"groupBy":"type","nodeCount":134,"linkCount":388}`.

### 8.2 Scope filtering (which docs become the node set)
Source is `get_documents()` (all indexed, incl. archive/resolved).
- `workspace`: all docs.
- `folder:<p>`: docs where `path == p` OR `path.starts_with("<p>/")` (a trailing
  slash is appended to `p` for the prefix test if absent).
- `seed:<id>`: BFS over the **undirected** link graph (each doc's `links ∪
  backlinks` as neighbors), starting at `<id>`, up to `depth` hops; kept docs =
  visited set that are real docs. Missing seed id → `empty_response`.
- `tag:<name>`: docs whose `tags` contains `<name>` exactly. Missing name → empty.
- unknown kind → empty node set.

### 8.3 `GraphNode` (Regime A, struct order)
Declared order (with omissions): `id, label, kind, type, [status], linkCount,
folder, tags, [pipeline], group, [memberCount], [updated]`.
`skip_if None`: `status`, `pipeline`, `memberCount`, `updated`.
Live key orders observed:
```
doc node (no status):   id,label,kind,type,linkCount,folder,tags,group
doc node (status+upd):  id,label,kind,type,status,linkCount,folder,tags,group,updated
doc node (forge+pipe):  id,label,kind,type,status,linkCount,folder,tags,pipeline,group
cluster node:           id,label,kind,type,linkCount,folder,tags,group,memberCount
placeholder node:       id,label,kind,type,linkCount,folder,tags,group
```
Field derivation by node **kind**:

| Field | doc node | placeholder node | cluster node (group_by folder/project/tag) |
|---|---|---|---|
| `id` | doc path | `"placeholder:<rawTarget>"` | `"cluster:<groupBy>:<key>"` |
| `label` | doc `title` | last `/`-segment of the raw target (`placeholder_label`) | last path seg of key (folder/project) or the tag/key |
| `kind` | `"doc"` | `"placeholder"` | `"cluster"` |
| `type` | doc `type` (derived) | `"placeholder"` | `"folder-cluster"` / `"tag-cluster"` |
| `status` | doc `status` (omit if null) | omitted | omitted |
| `linkCount` | `links.len()+backlinks.len()` | `0` | Σ members' `links+backlinks` |
| `folder` | `top_folder(path)` (first `/`-segment; whole string if no `/`) | `""` | `top_folder(key)` (so tag clusters get the tag as folder) |
| `tags` | doc `tags` | `[]` | `[]` |
| `pipeline` | doc `pipeline` (omit if null) | omitted | omitted |
| `group` | doc `type` (equals `type` in group_by=type) | `"placeholder"` | the cluster key |
| `memberCount` | omitted | omitted | member count |
| `updated` | doc `updated` (omit if null) | omitted | omitted |

> **`kind` vs `type`**: `kind` is the node CLASS (`doc`/`placeholder`/`cluster`),
> derived from HOW the node was minted — NOT from the path. `type` is the org
> document type (from frontmatter/path via `infer_type`). Do not conflate.

**Node ordering**: doc/leaf nodes first, in `scoped_docs` `HashMap` order
(hash-random); then placeholder nodes appended in **sorted** order (from a
`BTreeSet`, deterministic); in grouped modes, **cluster nodes come first** in
sorted cluster-key order (`BTreeMap`, deterministic), then leaf docs (hash-order),
then placeholders (sorted). Live `plain-wiki`: 6376 nodes = 6119 docs + 257
placeholders; 15818 links; 0 clusters.

### 8.4 `GraphLink` (Regime A, struct order)
Declared order: `source, target, [weight], [relation], [tier], [edgeKind]`.
`skip_if None`: `weight`, `relation`, `tier`, `edge_kind` (rename `edgeKind`).
- **Wiki link** (doc-only, group_by=type): `{source, target}` only. Emitted from
  **backlinks**: for each scoped doc, for each backlink that is also in the scoped
  node set, `{source: backlink, target: docPath}`. Plus placeholder edges
  `{source: docPath, target: "placeholder:<t>"}`. Order follows `scoped_docs`
  hash-order.
  ```json
  {"source":"inbox/.../router-clock-drift....md","target":"knowledge/networking/....md"}
  ```
- **Semantic link** (typed edge): `{source, target, relation, tier, edgeKind}`.
  ```json
  {"source":"knowledge/.../bun-spawnsync....md","target":"knowledge/.../tauri-gui-launch....md",
   "relation":"analogous-to","tier":"inferred","edgeKind":"semantic"}
  ```
- **Grouped-mode aggregate link**: cluster→cluster/leaf with `weight` present
  **only when the aggregated count > 1** (`weight` omitted when 1). No
  relation/tier/edgeKind. Intra-cluster edges suppressed.

### 8.5 Typed-edge (`edges=`) merge — `graph/edges.jsonl`
Loaded per-request from `<org_root>/graph/edges.jsonl` **only when `edges != wiki`**
(the default short-circuits before any file read → wiki links byte-identical to
legacy). Absent file → treated as empty. Each JSONL line parsed into
`{source, target, type, confidence?, refines_wikilink?}` (other fields ignored);
malformed lines skipped (counted for a log line only). A typed edge is **servable**
in a response iff BOTH endpoints are node ids in that response AND
`confidence != "candidate"`. `typed_edge_to_link` maps `type→relation`,
`confidence→tier`, and sets `edgeKind:"semantic"` (weight omitted).
- `edges=semantic`: links = **only** servable typed edges. (Live: 947 links vs
  15818 wiki, same 6376 nodes.)
- `edges=both`: wiki links **plus** servable typed edges, with the **upgrade rule**:
  for each servable typed edge with `refines_wikilink: true`, the plain wiki link
  for that **unordered** `{source,target}` pair is **dropped** (so a refined pair
  carries exactly one edge — the typed one). Non-refining typed edges are simply
  appended. (Live: 15974 links = 15818 wiki − refined + 947 typed.)
- Node set is unchanged by the edge mode; only links change.

### 8.6 `clusters` array (`ClusterSummary`, Regime A)
Empty `[]` when `group_by=type` (the default and all 4 graph cases). For
folder/project/tag grouping: one entry per cluster, key order
`id, label, groupKey, memberCount, representatives`. `representatives` = up to 3
member doc paths, chosen by highest `links+backlinks` (descending), in that order.
Live (`group_by=folder`):
```json
{"id":"cluster:folder:knowledge/active-directory","label":"active-directory",
 "groupKey":"knowledge/active-directory","memberCount":2,
 "representatives":["knowledge/active-directory/ncutil-domain-overview.md","knowledge/.../reading-ad-dacls....md"]}
```
(These grouped/seed/tag modes are NOT in the 22-case matrix — documented from code
+ spot-checks so the rewrite can reproduce them; the 4 recorded cases all use
`group_by=type`.)

---

## 9. `GET /api/projects`
Handler `projects::list_projects`. Case: `all`.

- **Query params**: none.
- **Status/headers**: `200`, `application/json`.
- **Shape** (Regime A, `Vec<Project>`): array; item key order
  `name, hasReadme, hasClaude` (renames of `has_readme`/`has_claude`).
  ```json
  [{"name":"GLOSSOPETRAE","hasReadme":true,"hasClaude":false},
   {"name":"example-mcp","hasReadme":false,"hasClaude":true}, ...]
  ```
- **Semantics**:
  - First entry (before sort, but sorted in) is the **org root itself** as a
    virtual project: `name = org_root.file_name()` (e.g. `opus`), with
    `hasReadme`/`hasClaude` from `<org_root>/README.md` / `CLAUDE.md`.
  - Then every **immediate subdirectory** of `<org_root>/projects/` that does NOT
    start with `.`, with `hasReadme`/`hasClaude` probing `<dir>/README.md` /
    `CLAUDE.md`.
  - Whole list **sorted by `name`** with Rust `str::cmp` (byte/lexicographic → all
    uppercase names sort before all lowercase: `'G'`=71 < `'a'`=97). Deterministic.
  - Live: 40 entries.

---

## 10. `GET /api/projects/{name}/tree`
Handler `projects::get_tree`. Case: `deploy-tool`.

- **Path param**: `name`. Resolved by `resolve_project_dir`: if `name` == org root
  name → org root; else `<org_root>/projects/<name>` (must be a dir).
- **Query params**: none.
- **Status/headers**: `200` `application/json`; **`404`** if the project dir
  doesn't resolve/exist; **`403`** if the canonicalized project dir escapes
  org root; `500` if org root canonicalize fails.
- **Shape** (Regime A, `Vec<TreeEntry>`): recursive tree. Entry key order
  `name, path, isDir, [size], [language], [children]`. `skip_if None`: `size`,
  `language`, `children`.
  ```json
  // directory entry (size/language omitted, children present):
  {"name":"bin","path":"bin","isDir":true,"children":[ ... ]}
  // file entry (children omitted; language omitted when ext unknown):
  {"name":"deploy","path":"bin/deploy","isDir":false,"size":140}
  // file with known ext:
  {"name":"README.md","path":"README.md","isDir":false,"size":21009,"language":"markdown"}
  ```
- **Semantics**:
  - `path` is **project-relative**, `/`-separated (backslashes replaced).
  - **Sort within each dir**: directories first, then alphabetical by filename
    (Rust `OsStr::cmp`). Deterministic.
  - `isDir` (rename `is_dir`). `size` = file byte length (dirs omit it). `language`
    from `detect_language` by extension (see map in `projects.rs`; omitted when
    unknown, e.g. extension-less files).
  - **Exclusions**: dirs in `EXCLUDED_DIRS` (`node_modules, .git, .obsidian, dist,
    build, target, __pycache__, .next, .turbo, .cargo, .cache, .parcel-cache,
    coverage, .svelte-kit, .nuxt, .output, vendor, .vercel`); files in
    `EXCLUDED_FILES` (`.DS_Store, Thumbs.db, .env, .env.local`); anything starting
    with `.`; **binary-extension files are skipped entirely** (`is_binary_extension`:
    png/jpg/svg/woff/zip/exe/pdf/db/wasm/map/… — note `.svg` and `.map` etc. never
    appear in the tree); **empty directories are pruned** (a dir whose recursive
    children list is empty is omitted). When browsing the **org root as a project**,
    additionally excludes top-level `projects, scratchpad, archive, tags,
    screenshots, x`.

---

## 11. `GET /api/projects/{name}/file/{*path}`
Handler `projects::get_file`. Case: `deploy-tool-readme`.

- **Path params**: `name` + `path` (file within the project; `{*path}` captures
  slashes).
- **Query params**: none.
- **Status/headers**: `200` `application/json`; **`404`** if project doesn't
  resolve / file doesn't exist / not a regular file; **`403`** if canonicalized
  path escapes org root; `500` on org-root canonicalize failure or read failure.
- **Shape** (Regime A, struct `ProjectFile`): key order `path, content, language,
  size`. `language` is `Option` **without** `skip` → serializes `null` when the
  extension is unknown (unlike TreeEntry, which omits it).
  ```json
  {"path":"README.md","content":"# Deploy Tool\n\n**Enter...","language":"markdown","size":21009}
  ```
- **Semantics**: `path` echoes the requested `path` param verbatim (NOT
  canonicalized/normalized). `content` = **full raw file text** (frontmatter NOT
  stripped — unlike get_file's markdown-body). `size` = byte length. `language`
  from `detect_language(filename)`. No index involvement — reads the file directly
  under the org-root traversal guard.

---

## 12. Parity-relevant gotchas

1. **Two key-ordering regimes (§0.3).** The single most important byte-shape fact.
   `to_value`-routed payloads (all `OrgDocument`s in files-list/search, the whole
   get_file object, and the `json!` sub-objects) are **alphabetical**
   (`BTreeMap`); everything else is **struct-declaration order**. A JS rewrite must
   explicitly lexicographically sort keys for the Regime-B payloads and preserve a
   fixed declared order for Regime-A. Renamed keys (`camelCase`) sort by their
   **wire** name, not the Rust field name.

2. **`HashMap` iteration order is the de-facto order of most collections (§0.6).**
   `files.items`, `search.items` (within a score tier), `graph.nodes`/`.links`
   (doc-order parts), `status.byType`/`byStatus` (object key order),
   `tags.top`/`recent` (within ties) all follow Rust `HashMap` hash-order:
   **stable within one process run, reseeded on restart**. Not reproducible
   cross-restart. The rewrite should either (a) match within-run behavior and let
   the parity harness ignore intra-tier/-tie order, or (b) impose a deterministic
   tiebreak (recommended: stable path-sort) and accept a one-time golden re-baseline.
   Deterministic sub-orders that DO reproduce: placeholder nodes (BTreeSet-sorted),
   cluster nodes + `clusters[]` (BTreeMap-sorted keys), projects list (name-sort),
   tree entries (dirs-first then name), presets (fixed), status `tags.top`/`recent`
   by descending key (ties aside).

3. **Timestamp fields are live-clock, not stored (§1, §2).** `health.timestamp`,
   `status.server.lastIndexed`, and `status.server.uptime` change every call.
   `lastIndexed` is `Utc::now()` — it does **not** reflect a real index time.
   RFC3339 format has **9 fractional-second digits** and a literal `+00:00`
   offset (not `Z`) — match `chrono::Utc::now().to_rfc3339()` exactly if bytes
   matter, or treat as ignore-paths (the parity harness does).

4. **`status` counts vs `files` counts diverge by design.** `status.documents.total`
   counts ALL indexed docs; `status.documents.byType`/`byStatus` **exclude**
   `archive/**` and `**/resolved/**`; `/api/files` counts **everything** (no
   exclusion). So `status.byType.knowledge` (1024) ≠ `files?type=knowledge` count
   (1025). `status.tags.total` is `min(distinctTags, 10)`, not a true total.

5. **Path separators / absolute vs relative.** All indexed doc `path`s and graph
   ids/tree `path`s are **org-relative with `/`** (backslashes replaced at parse
   time — `.replace('\\', "/")`). BUT `launch-presets.cwd` is an **absolute
   Windows path with backslashes** (`C:\\Users\\...`, JSON-escaped). Project
   `file.path` echoes the request param as-given.

6. **`content` field differs across endpoints.** Omitted in files-list/search
   items; in get_file it is the markdown **body with frontmatter stripped**; in
   project file-read it is the **full raw file** (frontmatter intact). Three
   different behaviors.

7. **Indexed roots are heavily filtered (`index.rs::should_exclude`).** The
   markdown index does NOT cover everything on disk. Excluded at any depth:
   `node_modules, .git, .tmp, dist, build, .next, target`. Top-level excluded:
   `.obsidian, x`, and any dotfile/dotdir (except `.obsidian`). `projects/` indexes
   **only** `projects/<name>/README.md` and `projects/<name>/CLAUDE.md` (depth-3
   files); `instruments/` indexes only `instruments/<tool>/{README,CLAUDE}.md` and
   `instruments/<tool>/design/*.md`. Everything else (source files, deep project
   files) is **not** an indexed doc → `/api/files/<that>` returns `404`, and it is
   not a graph node. `/api/assets/*` and `/api/projects/*/file/*`, by contrast,
   read arbitrary files directly (guarded by canonicalize-under-org-root), so they
   can serve non-indexed content.

8. **The index is persisted to disk and may contain stale paths.** The index
   saves/loads a `PersistedIndex`; live `voice.md` backlinks include
   `.claude/worktrees/...` paths that the current `should_exclude` would filter —
   evidence the served index can carry entries from an earlier walk/worktree
   state. The rewrite's freshly-built index may legitimately differ from the live
   legacy corpus on such residue; parity is defined against the live daemon's
   current index snapshot, not a clean rebuild.

9. **`links` is raw + possibly duplicated; `resolvedOutbound` is deduped.** Parse-
   time `links` keeps every `[[…]]` occurrence in document order (no dedup, label
   text stripped). get_file's `resolvedOutbound` dedups by first occurrence.
   `resolvedBacklinks` drops backlinks that don't resolve to an indexed doc.

10. **Query-param laxity.** Unknown query params are silently ignored everywhere
    (no `deny_unknown_fields`). A **missing required** param (`/api/search` w/o `q`)
    is the only `400`, and it returns a **text/plain** body, not JSON. Bad values
    for `scope`/`edges`/`group_by` never error — they degrade to empty/wiki/doc-only.

11. **`skip_serializing_if` vs plain `Option`.** In `OrgDocument`,
    `created/status/updated` are plain `Option` → serialize as `null` (always
    present as keys). In `GraphNode`/`GraphLink`/`ResolvedScope`/`TreeEntry`, the
    optionals use `skip_if None` → the key **vanishes**. In `ProjectFile`,
    `language` is a plain `Option` → `null` when unknown (present). Match each
    field's rule individually — see the per-endpoint tables.

12. **No trailing newline, compact JSON.** Bodies are compact `serde_json` output
    with no terminal newline. `content-length` is exact. Match compact encoding
    (no pretty-print) to keep byte-length parity.
