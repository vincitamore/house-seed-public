# Legacy Vitrum daemon — MUTATING endpoint spec (fixture-phase golden reference)

> Behavioral specification for the **7 mutating HTTP endpoints** of the legacy
> Vitrum Rust/Axum daemon — the write surface a later, fixture-gated build phase
> will port to the Bun daemon (`packages/daemon/`) with parity.
>
> **Sources** (read-only ground truth, `archive/instruments/vitrum-legacy/src-tauri/src/server/` — archived 2026-07-03):
> `mod.rs` (route registration), `routes.rs` (six handlers + the write helpers it
> calls), `projects.rs` (the seventh handler), `document.rs`
> (`serialize_document` / `patch_frontmatter_fields` / `split_frontmatter` /
> `extract_body`), `index.rs` + `watcher.rs` (the index-update machinery the
> writes trigger indirectly). Consumer census read from the GUI/PWA client (now
> `archive/instruments/vitrum-legacy/client/src`), `packages/cli/src`,
> `packages/tui/src`. regula comparison read from `packages/regula/src/inbox.ts`.
>
> **Scope note.** Unlike the CORE read tier (empirically grounded against the live
> daemon in `spec/legacy-shapes.md`), this spec is **code-derived only** — side
> effects need fixtures, not response goldens (per `packages/parity/src/inventory.ts`
> lines 20–25). Anything the framework (axum) decides *before* the handler runs
> (JSON-body rejection, path percent-decoding) is flagged as **fixture-me-against-
> live** because it is not exhibited in handler code. Global response conventions
> (no envelope, compact JSON, global CORS triple, bare-status errors) are shared
> with the read tier — see `spec/legacy-shapes.md` §0.1/§0.2/§0.5; not re-derived here.
>
> Date compiled: 2026-07-03. Related: / `skill://vitrum`.

---

## 0. Global conventions for the write surface

### 0.1 Route registration (all seven, verbatim from `mod.rs`)

The `/api/files*` verbs are **method-multiplexed onto shared paths**. Order of
registration matters — `/api/files/move` and `/api/inbox/resolve` are registered
**before** the `/api/files/{*path}` wildcard so they are not swallowed by it
(`mod.rs:821-825`):

```rust
.route("/api/files", get(routes::list_files).post(routes::create_file))
.route("/api/files/move", post(routes::move_file))
.route("/api/inbox/resolve", post(routes::resolve_inbox))
.route("/api/files/{*path}", get(routes::get_file).put(routes::put_file).patch(routes::patch_file).delete(routes::delete_file))
```

and (`mod.rs:831`):

```rust
.route("/api/projects/{name}/file/{*path}", get(projects::get_file).put(projects::put_file))
```

The build order is preserved when porting: a Bun router that registers a
`/api/files/:path` catch-all before the two literal sub-paths will mis-route
`move`/`resolve` as a file named `move`/`resolve`.

### 0.2 No synchronous index write — the watcher is the only update path

**None of the seven handlers touch the index.** They validate, write to disk, and
return. The in-memory index is updated **asynchronously** by the `notify`
file-watcher (`watcher.rs`), and the on-disk cache is updated only at startup.
This is uniform across all seven, so it is stated once here and referenced per
endpoint under "Index side-effects." Full mechanism in §9.

### 0.3 Path handling is `canonicalize`-based (and existence-coupled)

Every handler guards traversal with `std::fs::canonicalize` + `starts_with`
against a canonicalized org root. Two consequences the port must reproduce:

- **`canonicalize` requires the path to exist.** `PUT`/`PATCH`/`DELETE`
  canonicalize the **target file**, so a missing target returns **404**, not
  `create`. `POST` (create) canonicalizes the **parent dir** instead. `move`
  canonicalizes source + dest-parent.
- On Windows `canonicalize` yields a `\\?\C:\…` verbatim path; both root and
  target are canonicalized so `starts_with` still holds. Symlinks are resolved
  (the guard follows them).

**Path params are percent-decoded by axum.** `{*path}` captures the URL remainder
(slashes included) and axum's `Path<String>` extractor percent-decodes it before
the handler sees it. *(Fixture-me: not in handler code; capture a `%20`/spaced
path against live. Client encoding is inconsistent — `deleteFile` sends raw
`${path}` (`api.ts:577,581`), the CLI's read path uses `encodeURIComponent`
(`commands.ts:562`) — so the server must decode.)*

### 0.4 JSON request-body extraction (framework-level, before the handler)

Handlers take `Json(payload): Json<T>`; a malformed/mismatched body is rejected by
axum's `JsonRejection` **before** the handler runs. Expected axum defaults
(text/plain body):

| Condition | Status |
|---|---|
| Missing `Content-Type: application/json` | **415** |
| JSON syntax error | **400** |
| Deserialize error (missing required field / wrong type) | **422** |

**Request structs are NOT `deny_unknown_fields`** — extra keys are silently
dropped (serde default; same as the query structs in the read tier). Every
required field below has no `Option` and no `#[serde(default)]`, so its absence is
a 422. *(Fixture-me: the exact status/body is axum-version-determined; capture
against live rather than trusting this table byte-for-byte.)*

### 0.5 File-write semantics (shared)

- **Not atomic.** Writes are direct `std::fs::write` (truncate-then-write) —
  `serialize_document` output for the `/api/files` verbs, raw bytes for the
  project PUT. `move` is `std::fs::rename`. Only `resolve_inbox` layers a manual
  two-phase (write-dest-then-remove-source) for an all-or-nothing *observable*
  outcome — still not a temp+rename atomic.
- **Body round-trips byte-exact; frontmatter does NOT.** For the `/api/files`
  verbs the body is appended verbatim after the re-serialized frontmatter; the
  frontmatter is rebuilt by `serialize_document` (reordering, custom quoting,
  flow-style arrays — §0.6). The project PUT writes the **entire** payload
  byte-exact (no frontmatter parsing at all).

### 0.6 `serialize_document` — the frontmatter serializer (the central write-parity fact)

`document.rs:362-425`. Used by `create_file`, `put_file`, and (via
`patch_frontmatter_fields`) `patch_file` + `resolve_inbox`. **This is a bespoke
YAML emitter, NOT serde-yaml or gray-matter** — a Bun port routing writes through
regula's `writeDoc` (gray-matter/js-yaml) will produce **byte-different**
frontmatter for identical logical content.

- **Key order is partly deterministic, partly hash-random.** A fixed prefix is
  emitted first, then *all remaining fields in `HashMap` iteration order*
  (`document.rs:369-383`):
  ```rust
  let field_order = ["type", "status", "created", "completed", "updated", "tags", "blocked-by"];
  // ordered fields first, then: for (key, value) in frontmatter { if !field_order.contains(key) … }
  ```
  The `for (key, value) in frontmatter` loop iterates a `HashMap<String, Value>`
  → **the tail order is per-process hash-random**, not stable. Fields present in
  the prefix always come out in that exact sequence; everything else is unordered.
- **Value formatting** (`format_yaml_field`, `document.rs:390-425`):
  - `Null` → `key: null`; `Bool` → `key: true|false`; `Number` → `key: <n>`
    (serde_json `Number` Display).
  - `String` → **quoted iff** it `contains(':')` OR `contains('#')` OR
    `starts_with('-')` OR `starts_with('[')` — then `"…"` with only `"`→`\"`
    escaped (`document.rs:397-401`). Otherwise bare. **No quoting for other
    YAML-hostile leads** (`>`, `|`, `*`, `&`, `!`, `%`, `@`, backtick) — a
    known fragility.
  - `Array` → **flow style**, `key: [a, b, c]`, `key: []` when empty. String
    items are emitted **raw/unquoted** (`s.clone()`); non-strings via
    `.to_string()` (`document.rs:403-419`). So `tags: [a, b]` — items are never
    quoted even if they contain colons (lossy for exotic tags).
  - `Object` → compact JSON on one line: `key: {"…":…}` (`document.rs:420-423`).
- **File framing**: `"---\n"` + fields + `"---\n"` + `content` verbatim
  (`document.rs:366,385-387`). No blank line inserted between the closing `---`
  and the body; **no trailing newline** added beyond whatever `content` carries.
- **Date fields** are whatever the caller passed. For PATCH/resolve the existing
  frontmatter is parsed by `serde_yaml` into `serde_json::Value` first, where an
  unquoted `created: 2026-05-28` becomes a **string** — re-emitted bare
  (no `:`), but a time-bearing `2026-04-18T09:00` **contains `:` → gets quoted**
  on rewrite. So PATCH re-quotes datetime-valued fields.

### 0.7 `patch_frontmatter_fields` — the read-merge-write core for PATCH + resolve

`document.rs:429-450`. Preserves unknown fields by round-tripping through a
generic map:

```rust
let (yaml_str, body) = split_frontmatter(raw_content);
let yaml = yaml_str.ok_or_else(|| "No frontmatter found".to_string())?;
let fixed_yaml = fix_yaml_unquoted_colons(yaml);
let mut map: HashMap<String, serde_json::Value> =
    serde_yaml::from_str(&fixed_yaml).map_err(|e| format!("YAML parse error: {}", e))?;
for (key, value) in fields { map.insert(key.clone(), value.clone()); }
Ok(serialize_document(&map, body))
```

- `fix_yaml_unquoted_colons` (`document.rs:134-161`) pre-quotes top-level
  `key: v: w` lines so forge-style unquoted colons survive the `serde_yaml` parse.
- A file with **no frontmatter** → `Err("No frontmatter found")` → the caller
  maps it to **500**.
- The `body` handed to `serialize_document` is everything after the closing
  `---\n` (`split_frontmatter`, `document.rs:90-128`, BOM-stripped) → **body
  round-trips byte-exact**; frontmatter is fully rebuilt (§0.6).

---

## 1. `POST /api/files` — create file

Handler `routes::create_file` (`routes.rs:476-514`). Registered `mod.rs:821`.

- **Request** (`CreateFileRequest`, `routes.rs:464-469`) — all required:
  ```rust
  struct CreateFileRequest { path: String, frontmatter: HashMap<String, serde_json::Value>, content: String }
  ```
  `path` is org-relative; `frontmatter` is an arbitrary JSON object; `content` is
  the body. Missing any → 422 (§0.4); extra keys ignored.
- **Path handling**: `full_path = org_root.join(payload.path)`. Guards
  (`routes.rs:482-497`): parent must have a parent component (else 400), parent
  **must already exist** (`!parent.exists()` → 400), parent canonicalizes (else
  400) and must sit under the canonical root (else 403). **No directory
  auto-creation** — the parent dir must pre-exist.
- **Write**: `serialize_document(&payload.frontmatter, &payload.content)` then
  `std::fs::write` (`routes.rs:505-510`). Overwrite guard: `if full_path.exists()`
  → **409** (`routes.rs:500-503`). Frontmatter serialized per §0.6.
- **Success**: **201 Created**, body `{"path":"<payload.path>"}` (struct
  `CreateFileResponse { path }`, single field). `routes.rs:513`:
  ```rust
  Ok((StatusCode::CREATED, Json(CreateFileResponse { path: payload.path })))
  ```
  Compact JSON, no trailing newline (§0.1 read-tier convention).
- **Error paths**:

  | Condition | Status | Body |
  |---|---|---|
  | Body missing field / bad type | 422 | axum text (§0.4) |
  | `full_path.parent()` is `None` | 400 | empty |
  | parent dir does not exist | 400 | empty |
  | `org_root.canonicalize()` fails | 500 | empty |
  | parent `.canonicalize()` fails | 400 | empty |
  | canonical parent escapes org root | 403 | empty |
  | target already exists | 409 | empty |
  | `fs::write` fails | 500 | empty |

- **Index side-effects**: none synchronous. If the new file is `.md` and passes
  the watcher filter, the watcher later runs `refresh_document` (§9). The
  `.vitrum-index.json` cache is **not** rewritten here.
- **Quirks**: only `create` requires the **parent** to exist (canonicalize-parent
  vs canonicalize-self); the 409 is a genuine no-clobber (unlike PUT, which
  replaces).

---

## 2. `PUT /api/files/{*path}` — replace frontmatter + content

Handler `routes::put_file` (`routes.rs:381-412`). Registered `mod.rs:824`.

- **Request** (`UpdateFileRequest`, `routes.rs:375-379`) — both required; **no
  `path` in body** (it is the URL wildcard):
  ```rust
  struct UpdateFileRequest { frontmatter: HashMap<String, serde_json::Value>, content: String }
  ```
- **Path handling** (`routes.rs:388-398`): `org_root.join(path)`; root
  canonicalize fail → 500; **`full_path.canonicalize()` fail → 404** (the target
  **must exist** — PUT is replace-only, never create); escape → 403.
- **Write**: `serialize_document(&payload.frontmatter, &payload.content)` +
  `std::fs::write` (`routes.rs:401-407`). Full-file replace; frontmatter per §0.6;
  body verbatim. Not atomic.
- **Success**: **200 OK**, **empty body** (`Ok(StatusCode::OK)`, `routes.rs:411`)
  — content-length 0, no `content-type`.
- **Error paths**:

  | Condition | Status |
  |---|---|
  | Body missing field / bad type | 422 |
  | `org_root.canonicalize()` fails | 500 |
  | target file does not exist (`full_path.canonicalize()` fails) | 404 |
  | canonical path escapes org root | 403 |
  | `fs::write` fails | 500 |

- **Index side-effects**: none synchronous; watcher `refresh_document` on the
  `.md` write (§9).
- **Quirks**: **PUT cannot create.** A caller expecting upsert gets a 404. This
  differs from HTTP-PUT idempotent-create intuition and is load-bearing for
  parity.

---

## 3. `PATCH /api/files/{*path}` — patch frontmatter fields

Handler `routes::patch_file` (`routes.rs:419-460`). Registered `mod.rs:824`.

- **Request** (`PatchFileRequest`, `routes.rs:414-417`) — required:
  ```rust
  struct PatchFileRequest { fields: HashMap<String, serde_json::Value> }
  ```
  Payload shape is `{"fields": { … }}` (a nested object, per `api.ts:562`
  `patchJSON('/files/${path}', { fields })`).
- **Path handling** (`routes.rs:427-436`): same as PUT — root canonicalize fail →
  500; target canonicalize fail → **404**; escape → 403.
- **Merge + write** (`routes.rs:438-456`): reads the file (`read_to_string` fail →
  **404**), runs `patch_frontmatter_fields` (§0.7) merging only the given
  `fields` into the existing frontmatter map (unknown fields preserved), then
  `std::fs::write`. **Body untouched; frontmatter fully re-serialized** (§0.6 —
  key reorder, requote, flow arrays).
- **Success**: **200 OK**, empty body (`routes.rs:459`).
- **Error paths**:

  | Condition | Status |
  |---|---|
  | Body missing `fields` / bad type | 422 |
  | `org_root.canonicalize()` fails | 500 |
  | target canonicalize fails | 404 |
  | canonical path escapes org root | 403 |
  | `read_to_string` fails after canonicalize | 404 |
  | `patch_frontmatter_fields` err (no frontmatter / YAML parse error) | 500 |
  | `fs::write` fails | 500 |

- **Index side-effects**: none synchronous; watcher `refresh_document` (§9).
- **Quirks**: a file with no `---` frontmatter block PATCHes to **500** (not 400).
  Because the frontmatter is round-tripped through `serde_yaml` → `serialize_document`,
  a PATCH of a single field still **rewrites the whole frontmatter** and can
  reorder/re-quote fields the caller never touched — a diff-noise source.

---

## 4. `DELETE /api/files/{*path}`

Handler `routes::delete_file` (`routes.rs:518-546`). Registered `mod.rs:824`.

- **Request**: none (no body).
- **Path handling** (`routes.rs:524-537`): root canonicalize fail → 500; target
  canonicalize fail → **404**; escape → 403; then a redundant
  `if !full_path.exists()` → 404.
- **Delete**: `std::fs::remove_file` (`routes.rs:539-542`); failure → 500.
- **Success**: **200 OK**, empty body (`routes.rs:545`).
- **Error paths**:

  | Condition | Status |
  |---|---|
  | target canonicalize fails / not found | 404 |
  | `org_root.canonicalize()` fails | 500 |
  | canonical path escapes org root | 403 |
  | `remove_file` fails | 500 |

- **Index side-effects**: none synchronous; watcher fires an `EventKind::Remove` →
  `remove_document` (§9).
- **Quirks**: only file deletion — no directory removal, no recursion. Returns 200
  (not 204) with an empty body.

---

## 5. `POST /api/files/move`

Handler `routes::move_file` (`routes.rs:562-604`). Registered `mod.rs:822`.

- **Request** (`MoveFileRequest`, `routes.rs:550-554`) — both required, org-relative:
  ```rust
  struct MoveFileRequest { from: String, to: String }
  ```
- **Path handling** (`routes.rs:568-595`): root canonicalize fail → 500; **source**
  canonicalize fail → 404; source escape → 403; **dest parent** must have a parent
  component (else 400), must exist (`!to_parent.exists()` → 400), canonicalize
  (else 400), be under root (else 403); dest must not already exist
  (`to_path.exists()` → **409**). **No dest-dir auto-creation** (contrast
  `resolve_inbox`, §6).
- **Move**: `std::fs::rename` (`routes.rs:597-600`); failure → 500. (A cross-device
  rename would surface here as 500 — same-tree moves are same-device in practice.)
- **Success**: **200 OK**, body `{"from":"<from>","to":"<to>"}` (struct
  `MoveFileResponse { from, to }`, struct order). `routes.rs:603`.
- **Error paths**:

  | Condition | Status |
  |---|---|
  | Body missing field | 422 |
  | source not found | 404 |
  | `org_root.canonicalize()` fails | 500 |
  | source escapes root | 403 |
  | dest `parent()` is `None` | 400 |
  | dest parent does not exist | 400 |
  | dest parent canonicalize fails | 400 |
  | dest parent escapes root | 403 |
  | dest already exists | 409 |
  | `rename` fails | 500 |

- **Index side-effects**: none synchronous. `rename` surfaces to the watcher as a
  Remove(from) + Create(to) pair → `remove_document` then `refresh_document`
  (§9), each triggering a `rebuild_backlinks`.
- **Quirks**: `move` is the emails/tickets/archive path (per the `resolve_inbox`
  doc comment, `routes.rs:616-618`); it does **not** patch frontmatter — a pure
  rename.

---

## 6. `POST /api/inbox/resolve` — atomic flip + stamp + move

Handler `routes::resolve_inbox` (`routes.rs:640-750`). Registered `mod.rs:823`.
**This endpoint DOES exist in legacy** — confirming the inventory note
(`inventory.ts:75`). It is a first-class route, not a client-side composite.

- **Request** (`ResolveInboxRequest`, `routes.rs:623-631`) — **all four required**:
  ```rust
  struct ResolveInboxRequest { path: String, status: String, resolution: String, resolved: String }
  ```
  `resolved` is a client-supplied `YYYY-MM-DD` — **the server never invents a
  date** (`routes.rs:628-630`: "the server takes no date dependency and never
  invents a timestamp"). `resolution` is required (a resolve with no note → 422).
- **Validation** (before any fs work):
  - `status` must be in `["resolved","dropped","superseded"]`
    (`TERMINAL_STATUSES`, `routes.rs:621,650`) → else **400**.
  - **Path shape validated structurally, not by frontmatter** (`routes.rs:661-672`):
    ```rust
    let valid_shape = parts.len() == 3
        && parts[0] == "inbox"
        && LIFECYCLE_TYPES.contains(&parts[1])   // ["decisions","investigations","ideas"]
        && parts[2].ends_with(".md");
    ```
    → else **400**. This rejects captures/emails/tickets, anything already under
    `resolved/` (that path is 4 segments), and anything outside `inbox/`. **No
    `type: inbox` frontmatter check** — purely path-based.
- **Path handling** (`routes.rs:677-689`): standard canonicalize guard on the
  source — root fail → 500, source canonicalize fail → 404, escape → 403.
- **Flip + stamp** (`routes.rs:693-706`): read source; build a 3-field map
  (`status`, `resolved`, `resolution`); `patch_frontmatter_fields` (§0.7). Read
  fail → 404; patch fail → 500.
- **Move** (`routes.rs:708-738`): dest = `inbox/<type>/resolved/<file>`;
  **`create_dir_all` the resolved/ dir** (fail → 500); dest exists → **409**;
  then **two-phase**: write patched content to dest FIRST (fail → 500), then
  `remove_file` the source (fail → roll back dest with `remove_file`, return 500).
  This is the all-or-nothing guarantee.
- **Success**: **200 OK**, body `{"from":"<orig path>","to":"inbox/<type>/resolved/<file>","status":"<status>"}`
  (struct `ResolveInboxResponse { from, to, status }`, `routes.rs:633-638,745-749`).
  Note `from`/`to` are **paths** here.
- **Error paths**:

  | Condition | Status |
  |---|---|
  | Body missing any of path/status/resolution/resolved | 422 |
  | `status` not a terminal value | 400 |
  | path not exactly `inbox/{decisions\|investigations\|ideas}/*.md` | 400 |
  | `org_root.canonicalize()` fails | 500 |
  | source canonicalize fails | 404 |
  | source escapes root | 403 |
  | `read_to_string` fails | 404 |
  | `patch_frontmatter_fields` err | 500 |
  | `create_dir_all(resolved/)` fails | 500 |
  | dest already exists | 409 |
  | write dest fails | 500 |
  | remove source fails (dest rolled back) | 500 |

- **Index side-effects**: none synchronous. The write(dest)+remove(source) pair
  surfaces to the watcher as Create(dest under `inbox/<type>/resolved/`) +
  Remove(source) → `refresh_document` + `remove_document` (§9). `resolved/` docs
  **stay indexed** (they are excluded only from `get_stats` counts, not from the
  index — `index.rs:664`).
- **Quirks**: the two-phase write is the *only* handler with rollback; it exists
  precisely because a client-orchestrated patch-then-move can half-complete
  (`routes.rs:610-614`). Frontmatter is re-serialized by `serialize_document`
  (§0.6), so the resolved copy's frontmatter is reordered/re-quoted vs the
  original. See §10 for the regula divergence.

---

## 7. `PUT /api/projects/{name}/file/{*path}` — write a project file

Handler `projects::put_file` (`projects.rs:410-448`). Registered `mod.rs:831`.

- **Request** (`PutProjectFileRequest`, `projects.rs:405-408`) — required:
  ```rust
  struct PutProjectFileRequest { content: String }
  ```
  **Raw content only** — no frontmatter field, no parsing.
- **Path handling** (`projects.rs:417-438`): `name` resolved by
  `resolve_project_dir` (`projects.rs:113-120`): if `name` == org-root folder name
  → org root; else `org_root/projects/<name>` (must be a dir, else **404**).
  `full_path = project_dir.join(file_path)`; root canonicalize fail → 500;
  **`full_path.canonicalize()` fail → 404** (comment `projects.rs:429-430`: "for
  now we require it to exist" — **PUT cannot create** a project file); escape → 403.
- **Write**: `tokio::fs::write(&canonical_path, &payload.content)`
  (`projects.rs:441`) — **the entire payload written byte-exact**, frontmatter
  intact, no re-serialization. Failure → 500. (Async `tokio::fs` here vs the
  `std::fs` used by the `/api/files` verbs; same truncate+write behavior, not atomic.)
- **Success**: **200 OK**, empty body (`projects.rs:447`).
- **Error paths**:

  | Condition | Status |
  |---|---|
  | Body missing `content` | 422 |
  | project `name` doesn't resolve to a dir | 404 |
  | `org_root.canonicalize()` fails | 500 |
  | target file canonicalize fails (not found) | 404 |
  | canonical path escapes org root | 403 |
  | `fs::write` fails | 500 |

- **Index side-effects**: for **non-`.md`** project files (the common case) —
  none: those files are not in the markdown index at all. For a `.md` project file
  the watcher's laxer filter *will* re-parse it and can insert it into the index
  even where the cold walk would exclude it (§9, the stale-fork hazard).
- **Quirks**: writes are byte-exact (this is the raw-file editor path, distinct
  from the frontmatter-aware `/api/files` PUT). The overlap of
  `resolve_project_dir` with the org root name means `PUT /api/projects/<org-root-name>/file/...`
  can write anywhere under the org root that passes the guard.

---

## 8. Consumer census

Read from `packages/client/src/lib/api.ts`, `packages/cli/src/commands.ts` +
`daemon.ts`, and `packages/tui/src/**`. **Headline: all seven mutating endpoints
are consumed ONLY by the GUI/PWA client. The CLI and TUI write through
`@vitrum/regula` directly and call NONE of these HTTP endpoints.** The
`consumers: ['client','cli']` annotations in `inventory.ts` (lines 70–76) are
**stale** for the write tier — the CLI/TUI write path moved to regula.

| Endpoint | client (GUI/PWA) | cli | tui | Non-GUI consumer? |
|---|---|---|---|---|
| `POST /api/files` | ✅ `api.createFile` → `postJSON('/files', {path,frontmatter,content})` (`api.ts:565-571`) | ❌ regula `createTask`/`createKnowledge`/`captureInbox`/`createReminder` (`commands.ts:108,206,251,345`) | ❌ regula | **none** |
| `PUT /api/files/{*path}` | ✅ `api.updateFile` → `putJSON('/files/${path}', {frontmatter,content})` (`api.ts:550-556`) | ❌ regula `updateKnowledge` etc. (`commands.ts:227`) | ❌ regula `writeDoc` | **none** |
| `PATCH /api/files/{*path}` | ✅ `api.patchFile` → `patchJSON('/files/${path}', {fields})` (`api.ts:558-563`) | ❌ (regula meta verbs) | ❌ | **none** |
| `DELETE /api/files/{*path}` | ✅ `api.deleteFile` → `fetch(.../api/files/${path},{method:'DELETE'})` (`api.ts:573-583`) | ❌ | ❌ regula `deleteDoc` (`InboxMember.tsx:6`) | **none** |
| `POST /api/files/move` | ✅ `api.moveFile` → `postJSON('/files/move', {from,to})` (`api.ts:585-587`) | ❌ regula `moveInbox`/`archiveInbox` (`commands.ts:302,311`) | ❌ regula `moveInbox` | **none** |
| `POST /api/inbox/resolve` | ✅ `api.resolveInbox` → `postJSON('/inbox/resolve', {path,...opts})` (`api.ts:592-597`) | ❌ **`regula.resolveInbox`** (`commands.ts:284`) | ❌ **`regula.resolveInbox`** (`InboxMember.tsx:9,196`) | **none** |
| `PUT /api/projects/{name}/file/{*path}` | ✅ `api.updateProjectFile` → `putJSON('/projects/${name}/file/${path}', {content})` (`api.ts:696-698`) | ❌ | ❌ | **none** |

Corroborating facts:
- The CLI's daemon client is **read-only**: the only `fetch` in `packages/cli/src`
  is a GET with no method override (`daemon.ts:29`); its lone `/api/files/…` call
  is `daemonGet` for the `links` read (`commands.ts:562`). All CLI writes are
  `regula.*` (`commands.ts:108,206,227,251,284,302,311,345`).
- The TUI reads over HTTP (`DocView.tsx:126` GETs `/api/files/…`) but imports its
  write verbs from `@vitrum/regula` (`InboxMember.tsx:4-12`).

**Design note for the integrator (facts, not a recommendation):** every mutating
endpoint here is a **GUI/PWA-only** surface. There is currently no CLI or TUI
traffic on any of the seven. Whether that changes the port priority or the shape
target is the integrator's call — this census only exhibits who calls them today.

---

## 9. Index-update machinery (what the writes trigger, indirectly)

No handler updates the index; the `notify` watcher does, asynchronously.

- **Watcher wiring** (`mod.rs:641-648`): `FileWatcher::watch_with_sync` spawned
  last, recursive over `org_root`, `notify` poll interval **2 s**
  (`watcher.rs:50`, `Config::default().with_poll_interval(Duration::from_secs(2))`).
- **Event handling** (`watcher.rs:68-153`): only `.md` files (and
  `mercury.notifications.json`) are processed (`watcher.rs:77-84`); everything else
  is skipped.
  - `Create | Modify` → `index.write().await.refresh_document(path)` +
    broadcasts a WS `{"type":"update","path","timestamp"}` (`watcher.rs:116-136`).
  - `Remove` → `index.remove_document(path)` + WS `{"type":"remove",…}`
    (`watcher.rs:137-149`).
- **`refresh_document`** (`index.rs:680-703`): re-parses the one file
  (`parse_document`), updates its `mtimes` entry, inserts into the `documents`
  map, then runs **`rebuild_backlinks()`** — which first calls
  **`rebuild_lookup_maps()`** (`index.rs:262-301`, rebuilds `path_map`/`stem_map`/
  `project_map`) then recomputes **all** backlinks via the unified resolver
  (`index.rs:310-345`, sorted+deduped). So every single-file write triggers a
  full O(total_links) backlink recompute, not just the touched doc.
- **`remove_document`** (`index.rs:705-718`): drops the doc + mtime, then the same
  full `rebuild_backlinks()`.
- **`.vitrum-index.json` cache** (`index.rs:8`, `INDEX_FILENAME`): **NOT written
  by the write path.** `save_to_disk` (`index.rs:123-155`) runs only inside
  `load_or_build`/`build_index` at startup. So the on-disk cache goes stale
  relative to in-memory after any write and self-heals at next startup via mtime
  comparison (`index.rs:198-219`).

**The stale-fork hazard (contract-relevant).** The watcher's admission filter
`FileWatcher::is_excluded` (`watcher.rs:155-179`) is a **separate, laxer** copy of
the walk's `should_exclude` (`index.rs:394-490`): it excludes only
`node_modules/.git/.obsidian/dist/.next/target` and has **no** `.tmp`/`build`
exclusion, **no** top-level `x`, **no** generic dotfile rule, and **no**
`projects/`/`instruments/` special-casing. Consequently the watcher can admit and
index `.md` files the cold walk would exclude (e.g. a deep `projects/<n>/src/*.md`
written via endpoint §7, or `.claude/worktrees/**` docs) — this is the documented
"persisted-index residue" mechanism (`packages/daemon/README.md` "parity
discipline" §1). `contract.ts:180-190` **contract-bans this class** in the Bun
port: one admission filter for both walk and watcher.

---

## 10. `/api/inbox/resolve` vs regula's `resolveInbox`

Both exist and both are live (daemon serves the GUI; `regula.resolveInbox` serves
CLI + TUI, §8). They implement the **same lifecycle discipline** with **different
mechanics, request/response shapes, and byte-output** — the single most important
divergence for the port, since the README states mutating endpoints "will route
through regula verbs" (`README.md` Charter), which would change the legacy wire
shape.

Daemon: `routes::resolve_inbox` (`routes.rs:640-750`). regula:
`resolveInbox(orgRoot, ref, {status?, resolution?, resolvedDate?})`
(`inbox.ts:176-226`).

| Aspect | Daemon `/api/inbox/resolve` | regula `resolveInbox` |
|---|---|---|
| `status` | **required** (`routes.rs:623-631`) | **defaults to `'resolved'`** (`inbox.ts:181`) |
| `resolution` | **required** | optional (only written if `!== undefined`, `inbox.ts:212`) |
| resolution **date** | **client-supplied `resolved`, required; server never invents** (`routes.rs:628-630`) | **defaults to `today()`** — regula invents it (`inbox.ts:211`) |
| Terminal-status set | `["resolved","dropped","superseded"]` (`routes.rs:621`) | `INBOX_TERMINAL_STATUSES` = same three (`schema.ts`/`inbox.ts:182`) |
| Validation basis | **path shape only**, no frontmatter check (`routes.rs:661-666`) | **frontmatter `type === 'inbox'`** + type from path (`inbox.ts:187-197`) |
| Re-resolve an already-resolved item | **rejected** — path must be 3-segment `inbox/<type>/*.md`; a `resolved/` path is 4 segments → 400 | **supported** — same-target ⇒ patch in place, no move (`inbox.ts:205,215`) |
| Frontmatter serializer | `serialize_document` — field_order prefix + hash-random tail, custom quoting, **flow-style arrays** (§0.6) | `writeDoc` → gray-matter/js-yaml — insertion order, **block-style arrays**, `normalizeYamlDates` (`inbox.ts:213`) |
| Move mechanics | **write-dest-then-remove-source, rollback on failure** (all-or-nothing, `routes.rs:724-738`) | **writeDoc-in-place-then-`renameSync`** — flipped-but-unmoved if rename fails (`inbox.ts:213-218`) |
| Conflict | dest exists → **409** (`routes.rs:716-722`) | move-target exists → `RegulaError('CONFLICT')` (`inbox.ts:206-208`) |
| Response shape | `{from:<path>, to:<path>, status}` — `from`/`to` are **paths** (`routes.rs:633-638`) | `{from:<oldStatus>, to:<newStatus>, oldPath, newPath}` — `from`/`to` are **statuses** (`inbox.ts:164-169,220-225`) |
| Error surface | HTTP status codes (§6) | throws `RegulaError` (code → CLI exit via `exitForRegulaCode`, `regula-api.md` §5/§8) |

The two produce **byte-different resolved files** for the same logical resolve
(different YAML emitter) and **incompatible response JSON** (`from`/`to` mean
different things). A port that unifies on regula changes the legacy `/api/inbox/resolve`
contract; a port that keeps the legacy shape must NOT simply delegate to regula.

---

## 11. Open design questions for the integrator (facts only)

1. **Write serializer is bespoke, not regula.** Legacy frontmatter is emitted by
   `serialize_document` (§0.6): `["type","status","created","completed","updated",
   "tags","blocked-by"]` prefix then **hash-random tail order**, flow-style
   unquoted arrays, quote-only-on-`:`/`#`/leading-`-`/leading-`[`. regula's
   `writeDoc` (gray-matter/js-yaml) orders by insertion, uses block-style arrays,
   and quotes differently. The two do not agree byte-for-byte. (Applies to
   endpoints §1, §2, §3, §6.)
2. **The `serialize_document` tail order is per-process non-deterministic** — any
   frontmatter field outside the 7-field prefix comes out in `HashMap` iteration
   order. A fixture recorded from legacy cannot pin tail key order across restarts;
   a deterministic port will diverge from any single legacy capture on tail order.
3. **`/api/inbox/resolve` has two divergent implementations** (§10): the legacy
   daemon's (client-supplied date, path-based validation, `{from:path,to:path,status}`)
   and regula's (server-defaulted date, frontmatter-based validation, re-resolve
   support, `{from:status,to:status,oldPath,newPath}`). Routing the port through
   regula changes the wire contract.
4. **PUT is replace-only across two endpoints** (§2, §7): `PUT /api/files/{*path}`
   and `PUT /api/projects/{name}/file/{*path}` both 404 on a missing target
   (canonicalize-of-self). Neither creates. The project-PUT comment says creation
   is unimplemented "for now."
5. **No index write is synchronous** (§0.2, §9). Every write is reflected only via
   the watcher (2 s poll), and the `.vitrum-index.json` cache is never rewritten by
   a write. The Bun port has its own watcher/`applyChanges` seam (`contract.ts:140-190`);
   whether a write should synchronously update the index (vs. rely on the watcher)
   is a behavior the legacy daemon does NOT specify by handler code.
6. **The watcher admission filter is a laxer fork of the walk filter** (§9,
   `watcher.rs:155-179` vs `index.rs:394-490`) — the legacy source of index
   residue. `contract.ts:180-190` bans this in the port (one filter for walk +
   watcher); a faithful port therefore *intentionally* diverges from legacy's
   observed (residue-bearing) index.
7. **Framework-level request behaviors are not exhibited in handler code**
   (§0.3, §0.4): axum `Path` percent-decoding and axum `Json` rejection
   codes/bodies (415/400/422). These need live fixtures, not code-reading, to
   pin exactly.
8. **Directory auto-creation is inconsistent**: `create_file` (§1) and `move_file`
   (§5) require the destination parent to pre-exist (400 otherwise); only
   `resolve_inbox` (§6) `create_dir_all`s its `resolved/` target.
9. **Success-body inconsistency**: `POST /api/files` returns **201** +
   `{"path"}`; `move`/`resolve` return **200** + a JSON object; `PUT`/`PATCH`/
   `DELETE` (both files + project) return **200** + **empty** body. A uniform
   envelope would diverge from all of these.
