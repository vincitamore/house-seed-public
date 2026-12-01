---
name: iron-rod
description: iron-rod — first-party web-extraction + access-resilience + own-site-hardening platform: a Node CLI that drives real system Chrome via a Playwright (patchright) persistent context, at projects/iron-rod/. Load BEFORE any work under projects/iron-rod/ — building or operating the CLI spine (driver core, RequestController, artifact envelope, SOPS keystore, SQLite store, warm daemon + NDJSON event bus, the verbs), authoring an extraction or site-hardening module, or debugging its Chrome/Playwright behavior. SKIP for generic browser-automation or web-scraping questions unrelated to this tool. NOT the legacy X-capture stack — the mcp__iron-rod__* MCP + WebSocket bridge + MV3 extension was RETIRED 2026-07-07 (this CLI superseded it); NOT a general scraping library.
---

# iron-rod — Playwright web-extraction + site-hardening platform

The platform re-architecture of iron-rod. X-capture is **module 1**, not the whole. One Node CLI drives real Chrome, headless for extraction (headed only for interactive authentication); the MCP + WebSocket bridge + MV3 extension it replaced are retired. Build-from design:. Task:. Campaign manifests: `forge/sessions/iron-rod-phase*.manifest.md`.

## §0 · Skill maintenance (SELF-UPDATING) — read first

**This is the canonical operating + craft surface for iron-rod; a stale skill is worse than none.** When a session building or operating iron-rod learns a durable fact — a runtime/API gotcha, a frozen contract, a verb's I/O shape, an X-shape drift, an access-resilience finding, a workflow — record it here **in the same change that creates the fact, never batched**; compress a section when it accretes past utility.

- **Admission filter.** Cross-session + load-bearing (a gotcha that will bite again, a contract every module binds, the verb surface, an X drift that re-drops data) → here. Campaign/wave-specific (a partition, a unit's gate output, ownership tables) → the phase manifest + handles, NOT here. Deep mechanism write-ups → a `knowledge/` article, linked from here (e.g. the Bun/Playwright gotcha below).
- **Dynamic state lives elsewhere.** Which phase is live, what is built vs planned, open follow-ups, task status → `context/current-state.md`, the task file, and the phase manifests — NOT this skill. This skill states standing reality: architecture, contracts, conventions, durable gotchas.
- **Curation model.** iron-rod is built as phased **/auriga campaigns**; the per-campaign `forge/handles/iron-rod-phase*/PROTOCOL.md` carries the build contract, and the integrator folds durable learnings from the returned handles into THIS skill at each phase close — **single-writer**, so N parallel build agents never race one file (auriga's integrator-owned-shared-seams rule). An interactive session operating iron-rod edits it directly.
- **Load order** when touching `projects/iron-rod/**`: this skill first (craft + conventions), then the active phase's `PROTOCOL.md` for campaign specifics. Build-agent briefs must say so.

## PATHS — never count `..` to the project root; the bundle collapses every depth

**`src/paths.ts` is the single source of the project root.** It walks UP from its own module
directory until it finds a `package.json` named `iron-rod`. Import `PROJECT_ROOT` from it;
never re-derive a root locally.

```ts
import { PROJECT_ROOT } from '../paths.js';   // depth-independent, source and bundle alike
const DB = resolve(PROJECT_ROOT, 'state', 'captures.db');
```

Why this is a rule and not a preference (fixed 2026-07-30): 17 sites each hand-counted their
own depth — `resolve(HERE, '../../..')` in `cli/verbs/`, `resolve(MODULE_DIR, '..','..')` in
`core`/`daemon`/`keystore`/`harden`. Correct from source. But **esbuild collapses every module
into `dist/iron-rod.mjs`, so `import.meta.url` becomes `<root>/dist` for all of them at once** —
the verbs then resolved to `opus/` and core to `projects/`, two different directories *above*
the checkout. The binary reported `ok:true` with 0 tweets and 0 profiles while silently
creating an empty `state/captures.db` outside the repo. **A wrong root is silent; that is what
makes it dangerous.** Counting also means adding or moving a source directory can invalidate a
path constant in a file nobody edited.

`IRON_ROD_ROOT` overrides the walk, and now does so for **every** consumer — previously only 4
of the 17 honored it, so setting it moved some paths and not others.

## BUNDLING — a package that reads its own files off disk must stay external

`external` in `scripts/build-bin.mjs` is not only for native/binary deps. **jsdom** is external
because it does `fs.readFileSync(path.resolve(__dirname, '../../../browser/default-stylesheet.css'))`
at require-time: inlined into an ESM bundle with no `__dirname`, that throws — and Node 22
reports it as `ERR_AMBIGUOUS_MODULE_SYNTAX` ("both require() and top-level await are present"),
a message that points at the wrong thing entirely and cost a session's diagnosis. The caret in
the stack trace is on `__dirname`; read the caret, not the message.

Do **not** fix that class of error by shimming `__dirname` in the banner — it would resolve
against `dist/` and convert a loud ReferenceError into a confusing ENOENT. Externalize instead.

**Test the artifact, not just the source.** `src/build.smoke.test.ts` executes the real
`dist/iron-rod.mjs` as a child process. Every other test imports from `src/`, which is exactly
how a completely broken binary shipped alongside a green suite — and `package.json` points
`bin` at that file, so the documented entrypoint was the broken one. Skips cleanly when `dist/`
is absent; run `npm run build:bin` first.

## RUNTIME — Node, not Bun (load-bearing gotcha)

**The spine runs on Node 22, NEVER Bun.** `chromium.launchPersistentContext({channel:'chrome'})` **hangs indefinitely under Bun on Windows** (Bun does not wire Playwright's pipe-transport FDs the Chrome channel needs); it launches in ~500ms under Node. So: store = `better-sqlite3` (not bun:sqlite), daemon = `node:http` (not Bun.serve), run/dev via `tsx`, tests via `node:test`. Full write-up:.

An absolute Windows loader passed to Node's `--import` must be a `file:///C:/…` URL (or produced by `pathToFileURL`); a raw `C:/…` argument is parsed as an unsupported `c:` scheme and fails before the driver imports. Relative package imports still follow normal Node resolution.

## DRIVER — main-world reads need CDP (patchright gotcha)

`page.evaluate` under **patchright is isolated from the page's main world** — `__reactFiber$*` expandos and any main-world script are invisible there (`getFiber` returns null). React-Fiber reads and arbitrary main-world JS (the Fiber extractor, the `eval` verb) must run via **CDP `Runtime.evaluate`**, which also bypasses X's nonce'd CSP that blocks injected scripts. DOM-only ops (scrolling, selector queries) stay on `page.evaluate`.

`driver.launch` accepts `serviceWorkers: 'block' | 'allow'`; omission preserves the library default. A request-guarded browser check must set `'block'` before navigation: context routing cannot intercept requests handled by a Service Worker. Use a global route with explicit origins and method exceptions, rather than guarding only the product hostname. For an existing-profile identity check, set `storageState: false` to prevent portable-auth reseeding, then match the actual server account response to the directing operator. Closing the context is an acknowledgement; prove native process/profile/lock closure separately. See.

## X SHAPE DRIFT — read XRaw fields defensively under `core.*`

X moves user fields under `core.*` and renames paths without notice; a mapper pinned to the old path silently drops data on live pages. Confirmed 2026-07: handle moved `legacy.screen_name` → `core.screen_name`; avatar moved `legacy.profile_image_url_https` → `core.user_results.result.avatar.image_url`. Always read new-path-first with a `legacy` fallback (`core.screen_name ?? legacy.screen_name`). **Testing corollary (load-bearing): shape-valid ≠ content-correct** — a payload can pass shape assertions + `--preview` and still ship empty; only a live round-trip through the real consumer (upload → the amore.build embed) exposes content-mapping bugs. Smoke the round-trip, not just the shape.

**X Articles (long-form posts) carry their body outside `text`.** A `thread` on an Article permalink stores a tweet whose `text` is only a `t.co` link; the article sits in `raw_json` → `article.article_results.result` (`title`, `preview_text`, and `content_state.blocks[]`: Draft.js blocks whose `type` is `header-two`, `blockquote`, `unordered-list-item`, `atomic` and so on, each with `text`). Render the blocks client-side; `atomic` blocks are media. One `thread` call returns a whole 43 KB Article. Keep rendered copies of third-party Articles under the gitignored `state/`, never in the house tree.

## PROFILE LOCK — one Chrome consumer per account at a time

The persistent profile is guarded by `state/locks/<account>.lock` (our SingletonLock) **and** Chrome's own profile SingletonLock. **Two simultaneous verbs that launch Chrome against the same account collide.** Live 2026-07-08: parallel `extract` + `thread` on `default` → extract died `CHROME_LAUNCH_FAILED` / `Target page, context or browser has been closed` (Chrome exitCode 21, pid already gone by taskkill); `thread` alone succeeded. Reflex: **serialize any Chrome-bearing verb against one account** (`login`/`navigate`/`extract`/`snapshot`/`thread`/`crawl`/`dm`/`eval`/`serve`). Store-only verbs (`status`/`get`/`upload`/`clear`/`harden registry`) are concurrent-safe. Verb unit smokes that need Chrome without the account lock use a lock-free `chromium.launch() → newContext({storageState})` context (see `dm.smoke`, harden IDOR).

**A collector must give "window timed out" and "window is empty" different statuses**, or it produces **silent zeros** that read as real absence and become a fabricated distribution downstream. The tell is **duration uniformity**: failures cluster on the timeout constant (e.g. 58.5s ± 0.1) while successes vary (20–26s). Two mechanisms both matter for month-window search: too few `passes` abandons the page before X renders (the loop's `ids.size === before` break then reads an un-rendered page as empty) — raise `passes` first, since it is the larger effect — and transient server refusal survives any pass count (the backoff rescues it). Attribute each window by reading `attempts` on its record, never by assuming which mechanism saved it. Exhibit: with `passes: 5 → 30`, a window reported `empty` came back 2024-08 `empty→472`. Scratch scripts do not inherit `adapter.ts`'s broken-status diagnostic (*"a broken-status diagnostic instead of a silent `[]`"*): prefer the shipped `src/x/` adapter; if you hand-roll, port that diagnostic first, and re-run failed windows rather than folding them into results (a deduped cumulative store makes a second pass free).

**Scrollback and date-windowed search reach different eras and are NOT substitutes — pick by the era you need.** A `with_replies`/profile deep scroll walks **strict reverse-chronological** from now: it reconstructs the recent window at full fidelity and reaches the middle of a long timeline only by traversing everything in front of it, which X truncates long before you arrive. Date-windowed search (`from:<h> since: until:`) addresses any month directly but is capped per query and prone to the false-empty above. Measured 2026-07-26 on a 38.7K-post account, and **the mid-run reading was wrong — record both**: at twenty minutes, ~1,400 added posts sat entirely inside the most recent three months and every earlier month was byte-identical across two snapshots, which read as "the scroll cannot reach back." Run to completion it went **much further**: `deep:replies` ran 25.6 min, returned 6,457 rows / 2,797 authored, and **terminated with `capped:false` — i.e. it exhausted naturally rather than being truncated by X** — reaching roughly ten months back and filling months a snapshot had shown as empty (2025-09 `0→65`, 2026-01 `1→116`, 2026-04 `64→247`). **Two lessons.** (1) *Reach is measured at exhaustion, never mid-scroll* — a partial scroll's frontier looks exactly like a hard limit, and calling the limit early under-uses the best instrument you have. (2) The division still holds at the horizon: scroll for the recent era, month-windowed search for anything beyond where it exhausts. **And never read a scroll-only corpus as a lifetime distribution** — a trough at the frontier is indistinguishable from a real quiet spell until a date-addressed query settles it. `capped` is what tells you which happened; without that flag both halves of this are unknowable.

**Permalink recovery is the THIRD instrument, and it is the only one that reaches conversational
context.** Scroll and search both return *his* posts; neither returns what he was replying to. For a
reply-heavy account that is fatal — measured 2026-07-26: 86% replies, only 36% with the parent
present, i.e. over half the corpus was uninterpretable text. Fetching `x.com/i/status/<parentId>`
recovers it. **Measured cost and yield (11h run, 3,025 fetches, 0 failures):** ~**13 s per fetch**
(*not* the ~5 s I estimated — a 2.5× planning miss on a 17-hour job, so budget from this number), and
~**11 rows gained per fetch**, because a permalink renders the whole surrounding conversation, not
just the one ancestor. So parent recovery is *conversation* recovery: the store went 13,658 → 50,044
while resolving ~3,200 parents. **Two planning rules.** (1) **Read the reference-count distribution before planning a walk** (one
`GROUP BY child_count`). On a scroll-collected, partial corpus, well-connected parents dominate, so
ordering by reference count front-loads value and stopping early is cheap. On an export-backed corpus
the distribution is flat (measured: 99.2% of 19,861 pending parents referenced once — the export
supplies every reply, and a person normally replies once per conversation), value accrues linearly,
and prioritization buys nothing.
(2) Re-check coverage from the live store each iteration rather than working a
precomputed list: ~20% of the queue gets recovered incidentally as ancestors and skips for free.

**The `parents` verb is the instrument; what two live smokes measured (2026-07-27).** (1) **13.0 s/fetch
uncapped — the 13.1 baseline reproduces exactly at N=3**, so parallelism costs nothing per-fetch and the
wall clock really does divide by N; **with the dead-page cap on it falls to ~5.0 s.** (2) Yield depends
entirely on where in the queue you sampled: **25.4 rows/fetch off the head** of a `max_child_len DESC`
queue, **20.5 rows/fetch on a depth-stratified sample**, against the 11 baseline. Never budget yield from
a smoke taken off the head of a sorted queue. (3) **Cost is bimodal and the dead ones were the slow ones**
— ~6 s live, ~29.5 s dead — which is what the cap fixes; post-cap the bimodality inverts, dead being the
*fast* class at ~2.9 s. (4) The unrecoverable fraction is **~30% off the head** but **23.1% [16.8%, 31.0%]
over 134 resolved parents of a depth-stratified sample**, and it is **FLAT with depth** — head half 22.7%
vs deep half 23.5%, p=0.91, quartiles 28.0 / 19.5 / 21.1 / 26.7%. The fear that the dead fraction rises
deeper in the queue is unsupported; the head figure was the small-sample high side (34.3% at n=35, 28.3%
at n=106, 23.1% at n=134 — watch an estimate walk down as n grows before quoting it).

**Sample a sorted queue SYSTEMATICALLY, and shuffle before running it.** The queue is ordered
`max_child_len DESC`, so "the first 400" measures one stratum and answers nothing about the rest. Take
every k-th entry across the whole file, then **shuffle with a fixed seed before writing the run file** and
keep the ranks in a side file. Without the shuffle, run chronology is perfectly correlated with queue
depth, and every per-time-window throughput reading is confounded by stratum composition — you cannot
tell a throttle from a change in what you happen to be fetching.

**Terminal verdicts CLUSTER; only failures of the fetch are the rate-limit signature.** A halt-all on
"N consecutive non-`ok`" is the obvious safety net and it is wrong as stated: dead parents arrive in
runs, so on a ~30%-dead queue a threshold of 5 stops the job every few hundred fetches and an
unattended 24 h run becomes impossible. Exhibited immediately — five genuinely dead parents in a row
tripped it on the very first re-check batch. **Split the counter**: `--halt-burst` (5) counts
consecutive `rate_limited`/`network` — statements about *our access*; `--halt-burst-any`
(25) is the backstop for a systematic failure the classifier does not model.

**`unknown` WAS in the fetch-failure bucket and was moved out 2026-07-30 — the same rule, missed on its
second instance.** The original justification was clean and wrong: *"a rise in unclassified outcomes
means the classifier lost the thread."* True as a worry, false as a classification. Measured over
~10,500 live attempts, `unknown` runs at a **stable ~0.5%** (3–7 per 1,000-attempt leg, 80 total, never
trending) and is **deterministic per id** — the same parent returns `unknown` on all three attempts
before the cap sets it aside. They are permalinks that render with 200s throughout and do not contain
their own target: a fact about the POST. **Facts about posts cluster — which is the very argument that
put `not_found` on the other side.** Left in, five landing consecutively killed three legs at exactly
5 attempts, twice in three hours, each time one clean leg from stopping a healthy campaign.

**THE DESIGN RULE, stated generally: file an outcome by WHAT IT IS A STATEMENT ABOUT, never by how
certain you were when you recorded it.** `unknown` names the observer's epistemic state, so it files
itself next to the other observer-state outcomes by sheer force of naming — and that is a category
error whenever the uncertainty is a property of the thing observed. Ask of every outcome in a taxonomy:
*is this about the target, or about my access to it?* Then check **every** class against the answer,
not just the ones that prompted the rule. Getting the split right for four outcomes and wrong for the
fifth is the characteristic failure, because the rule feels already-applied.

**Safety after the move is covered twice**: `haltBurstAny` (25) still stops a genuine systematic
failure, and a real classifier break shows as a RATE spike far above 0.5% in the leg summary's outcome
counts — not as a run of five. **A stable minority class must never be able to halt a run.**

**Match X's typography, not your keyboard's.** X renders its missing-post page as *"Hmm...this page
doesn't exist"* with **U+2019**, so a rule spelling `doesn'?t` with an ASCII apostrophe silently fails
and the post lands in the catch-all bucket. It put 25% of the smoke's outcomes in `unknown` — a rate
that in a 19,800-fetch run would have meant ~5,000 unclassified parents. **Normalize the page text
once (curly quotes, dashes, ellipsis, nbsp) before any text rule runs**, rather than spelling four
apostrophes in every pattern. The bug was findable only because the record carries a raw body sample:
**that is what the evidence field on an `unknown` is FOR** — an unclassified outcome without its raw
evidence is unfixable, and a classifier whose miss rate you cannot diagnose will quietly stay wrong.
**The stakes rose when the dead-page cap shipped**: the cap's dominant tell is that same route-level
*"this page doesn't exist"* text, because **5 of 6 dead parents carried no GraphQL error code at all**
(`error_codes: []`, all-200 responses — X serves its 404 as an SPA route, not as an API error). The
typography bug would therefore have silently disabled the cap as well as the classifier. **Never assume
the structured signal exists** — measure which tell actually fires before building on it.

**The dead-page cap works, and its real effect is on the REQUEST RATE, not the clock.** Shipped
2026-07-27 as `src/x/parent/early-exit.ts` + `--dead-page-budget-ms` / `--no-dead-page-cap`: the acquire
chain is handed a positive-evidence-only stop probe, so a page that has already said it has nothing stops
being scrolled and is never handed to the fiber fallback. Measured over the same ledger, before vs after:
**dead parents 30.2 s → 4.0 s** (2.8 s for the ones the probe caught; the rest are dead pages that render
*something* and were never slow), **live parents unchanged at ~5.5 s**. Two thirds of the saving is
skipping the fallback acquirer, whose 15 s `waitForSelector` waits for an article that will never exist.
**But the consequence that matters is not "the run finishes sooner."** Cutting the mean from 13.0 s to
~5.0 s at a fixed worker count *multiplies the request rate by 2.6×* — N=3 stops meaning 825 fetches/hr
and starts meaning ~2,000. A speedup that was ruled safe as a wall-clock decision silently becomes a
rate decision, and the rate is the thing the account cares about. **Any change that shortens per-item
cost on a rate-limited resource must be re-authorized as a rate change**; pair it with `--pace` if the
ruled rate is what was actually approved.

**The rate ceiling has now been touched, and it is far below what the cap makes possible.** Live
2026-07-27, N=3 with the cap on and no pacing: X began returning **HTTP 429 after 62 seconds and 35
fetches** — an instantaneous ~2,000 fetches/hr. Against the other data point (**275/hr sustained cleanly
over 3,025 fetches / 11 h**) the ceiling is bracketed between those two and nothing narrows it further.
The refused bucket was **`Viewer`** — the session-context op that gates the SPA boot, so a genuinely
blocking one. **The default `--pace` is now DERIVED from a ruled requests/hour rather than being a fixed
delay** (`paceForRate(workers, secondsPerFetch, RULED_REQUESTS_PER_HOUR)`), because a fixed delay silently
means a different rate every time the per-fetch cost changes — which is precisely how the cap turned a
wall-clock win into an unauthorised 2.4× rate increase. **Raising `--workers` now buys concurrency, not
rate**, which is what the "N=3" ruling was actually reaching for.

**NOT EVERY 429 IS YOUR 429 — and a 429 you cannot attribute is a signal you cannot use.**
`CreatorStudioTabBarItemQuery` (a Creator-Studio sidebar widget) returned **429 on 100% of a run's
fetches** while `TweetDetail` was never refused once and most of those fetches returned `ok`. A bare
`http.includes(429)` therefore did two bad things at once: it filed every non-rendering fetch as
`rate_limited` whatever the cause, and — far worse — **it made the rate-limit signal CONSTANT, so a real
throttle arriving later was indistinguishable from the background.** A signal that is always on cannot
warn about anything, which is the silent-degradation defect in a new costume.

The fix is `BLOCKING_OPS` in `tells.ts`: a 429 is a `rate_limited` verdict only when it lands on an op
that could have carried the post (`TweetDetail`, `TweetResultByRestId`, `Viewer`) **or when no op could be
attributed at all** — X renames ops without notice, so an unknown bucket keeps the conservative reading.
An attributed, non-blocking 429 falls through to the real tells, and rides the record via `non_ok_ops`.
**The separation is stark in practice**: one run showed sidebar-only 429s with mixed `ok` for two minutes,
then switched to `Viewer:429` and every fetch died — 6 consecutive, 29 s each, 0 rows. Before the op names
existed, all of those looked identical. **Halt on a blocking-op 429 or a rising `rate_limited` count,
never on the raw 429 count.**

**A `Viewer` throttle kills a COLD context and spares a WARM one — which is why the damage is delayed.**
Same incident: a fresh `newContext` probe under the throttle got **1 API response (Viewer 429), 0 rendered
articles** — the SPA never boots. Yet the running walk kept returning `ok`, because its contexts were
already hydrated and `TweetDetail` fired regardless. **So `--recycle` is a hazard under throttle**: every
recycled worker comes back blind, and a run that looked healthy converts to total failure at the recycle
boundary. Probe with a *fresh* context to see a throttle honestly; a warm one under-reports it.

**A throttled fetch is the SLOW path — 24.0 s against 5.5 s — so a throttle makes a run cost more and
yield less at the same time.** The dead-page cap cannot help there and correctly does not try: a throttled
page shows no dead tell (it shows nothing at all), the probe finds no positive evidence, and the fetch
falls through to the full budget. That is the right failure direction — **the cap is silent exactly where
absence is ambiguous** — but it means throttle cost is uncapped, and it compounds: 12.5% of attempts
refused, each one 4× the cost of a success.

**429 outranks every terminal branch, so a throttled segment CANNOT produce a dead verdict — measure the
dead fraction only over throttle-free attempts.** By design (a refused fetch says nothing about the post)
`classifyOutcome` files any 429-bearing attempt as `rate_limited`. The arithmetic consequence is a trap:
in the same run the clean segment measured **34.3% dead [20.8%, 50.8%]** and the throttled segment
measured **0.0% dead** — not because the queue changed but because the class was unreachable. Filter on
`http` before computing any outcome distribution, or a throttle will read as a corpus that got healthier.

**THE THROTTLE IS ON X'S UI FURNITURE, NOT ON THE PAYLOAD — measured 2026-07-27, and it inverts the
obvious fix.** Loading a permalink loads the whole x.com SPA, which dutifully requests its own sidebar.
Across 182 ledger records, every refused op was chrome and **`TweetDetail` — the query we actually want —
was refused ZERO times**:

| refused op | n |
|---|---|
| `UsersByRestIds` | 44 (403) |
| `CreatorStudioTabBarItemQuery` | 31 (429) |
| `useFetchProductSubscriptionsQuery` | 8 (429) |
| `Viewer` | 6 (429) |
| **`TweetDetail`** | **0** |

**So N workers cost N× the furniture, and the furniture buckets are tighter than the payload bucket** —
which is why a run trips at ~2,000/hr while the query it exists to make is never once refused.

- **Diagnose the throttle by OP before changing the plan.** The natural reads — "X is blocking us,"
  "we need more accounts/sessions" — are both wrong here, and the second is worse than useless: extra
  auth buys quota **for requests you did not want to make**, and separate sessions of the *same* account
  share buckets anyway (these limits key on the user id, not the session token).
- **The fix is to stop making the request**: `RequestController`'s `route` atom can abort non-payload
  GraphQL before it leaves the browser. `CreatorStudioTabBarItemQuery` + `useFetchProductSubscriptionsQuery`
  are pure chrome (39 of 89 refusals) and safe to kill; `Viewer` and `UsersByRestIds` need probing rather
  than assuming — the SPA may want viewer state to render logged-in, and `UsersByRestIds` may hydrate
  author fields the parser reads.
- **Generalizes past X:** on any SPA-driven extraction, the rate ceiling you hit is often set by
  telemetry/UI/upsell calls rather than the data call. **Enumerate refusals by operation name before
  buying more capacity** — the cheapest quota is the request you never send.

**BLOCKING SHIPPED, AND THE A/B IS THE PART WORTH COPYING (2026-07-27).** `src/x/parent/block-ops.ts`
is one `RequestController.route` atom on the worker's context — not a new interception layer — that
refuses non-payload GraphQL before it leaves the browser. Flags: `--block-op <Op>` (repeatable,
additive), `--block-ops <a,b>` (replaces), `--no-block-ops` (off), `--block-mode abort|fulfill`.

- **The census, not the block, is the load-bearing part.** The route sees every GraphQL request, so
  the run reports `graphql_ops_requested`, `blocked_by_op`, and — the one that matters —
  **`blocked_ops_never_requested`**, which fires a stderr WARNING. X renames ops without notice, and
  a renamed op turns the block into a silent no-op that reads as *"blocking doesn't help"*. **The most
  dangerous failure of an optimization is the one that makes it look ineffective rather than broken.**
- **A/B or it does not ship.** 105 clean pairs over four runs, identical parents, blocking off vs on,
  parsed rows diffed field-by-field (text, author id/handle, display name, avatar, media, reply and
  quote linkage, timestamps): **zero differences, in every run.** `UsersByRestIds` was promoted into
  the default set on that evidence plus a structural argument — `adapter.parseAll` emits a `PersonRow`
  for every tweet's EMBEDDED author, so an author of a collected post is in the people set by
  construction and a user-hydration op cannot drop one. The only rows it uniquely supplies are the
  "who to follow" rail and the viewer's own profile.
- **CONTROL THE POSITION, AND ALTERNATE RATHER THAN RANDOMIZE.** Two parents looked like data loss
  (control 72 rows, blocked 38). They were not: **the first load of a permalink renders more of the
  conversation than an immediate repeat**, a seeded coin had dealt the control arm first position
  27/40 times, and position-matched the arms were equal (15.63 vs 15.69 rows). Repeating the one
  reproducible parent four times, the 72/38 split flipped direction — mean rows A=50.3, B=50.3.
  **A/B a browser and the ORDER is a treatment.** Alternate; a seeded coin at n=40 is not balanced.
- **Install a route on the control arm too.** Playwright interception costs real latency, so a route
  present in only one arm confounds "blocked the data" with "slowed the page enough to reach fewer
  cursor pages". With symmetric interception, blocking is **~1.1s/fetch FASTER** position-matched.
- **`Viewer` is NOT consumed 1:1 with page loads — the earlier reading was wrong.** Censused: **0**
  requests across 40 loads on a rested account, **4** across the next 80 censused loads, **4** in 20
  loads once 429s had begun appearing — rare, and RISING WITH ACCOUNT HEAT. Every `Viewer:429` in the
  ledger came from ONE throttled run, clustered in time across all three workers. It is plausibly a *symptom* of a throttle
  (the SPA re-checking session state) rather than the bucket that causes one. Left opt-in: too rare to
  A/B, and it gates SPA boot on a cold context.
- **`abort` over `fulfill`, on a structural reason.** Both produced zero tweet-field differences and
  neither triggered an SPA retry storm. `fulfill` synthesizes a 200 that lands in the tell tap's
  `http[]` — it writes into the same evidence stream the classifier reads. `abort` adds nothing.
- **Per permalink load, measured over 40 loads: 9.5 GraphQL requests, of which 2.2 are payload.**
  `TweetDetail` 1.2 · `TweetResultByRestId` 1.0 · `UsersByRestIds` 1.8–3.5 · `DataSaverMode` 1.0 ·
  `CreatorStudioTabBarItemQuery` 1.0 · `ExploreSidebar` 0.6 · `useFetchProductSubscriptionsQuery` 0.6 ·
  `getAltTextPromptPreference` 0.6. The shipped default removes ~53%; the three untested furniture ops
  would take it to ~77%. **Untested ops are the next A/B, never the next default.**

**Settled: 350/hr** (1,000 attempts in one leg, zero `rate_limited`, 352/hr realised). Ladder
`[350, 275, 200]`; it descends only, and falsified rates are removed. Best fit: a token bucket of
burst ≈ 40 page loads and refill ≈ 340–425/hr that meters page loads, not GraphQL volume or worker
count. Compare rates by throughput across run + cooldown, never by nominal rate. A rate is evidence
only once a rested account has run it; two agreeing points cannot tell a law from a coincidence. The
measurements behind these rules follow.

**AND THE CEILING DID NOT MOVE — BLOCKING KILLED THREE REFUSAL BUCKETS AND THE FOURTH IS THE BINDING
ONE.** Re-measured 2026-07-27 on a **62-minute-rested** account, N=3, cap on, default derived pace
(825/hr target, ~706/hr realised because the true cost is ~7.0 s/fetch not the assumed 4.9), blocking
on, 400-parent depth-stratified queue:

| minute | attempts | s/fetch | rows/fetch | refusals |
|---|---|---|---|---|
| 0–6 | **101** | 5.2–6.3 | 11.8–26.6 | **0** |
| 7 | 12 | 11.95 | 3.7 | 3 × `Viewer:429` |
| 8 | 3 | 29.97 | **0.0** | 3 × `Viewer:429` → halt |

- **Every refusal was `Viewer` — the one op in the ledger's refusal table we did NOT block.**
  `UsersByRestIds` 403s: **0** (was 44). `CreatorStudioTabBarItemQuery` 429s: **0** (was 31).
  `useFetchProductSubscriptionsQuery` 429s: **0** (was 8). Blocking works exactly as designed and the
  ceiling is unchanged, because **removing every bucket except the binding one buys nothing**. Diagnose
  which bucket BINDS before optimizing the ones that merely appear.
- **Throughput collapse arrived before the error count did, and something arrived before both**: the
  blocked-requests-per-fetch counter fell **5.3 → 1.6 a full ninety seconds ahead of the first 429**,
  while rows/fetch was still healthy — X stopped asking for its own sidebar before it started refusing.
  One run, unconfirmed, but `blocked_requests` per fetch is now a free series on every record and is
  worth watching as a leading indicator. A throttled fetch cost **29.8–30.1 s for 0 rows** against 6.2 s
  for an `ok` — the documented signature, reproduced exactly.

**THE CEILING SITS BETWEEN ~425/hr AND 545/hr, AND GETTING THERE TOOK A FALSE LAW (2026-07-28).**
Run at the fitted 590/hr on a 16-hour-rested account, N=3, cap and blocking on, the walk died **exactly
where its predecessor died**:

| run | realised | attempts to halt | wall clock | GraphQL sent |
|---|---|---|---|---|
| 825/hr ruled | ~750/hr | **107** = 101 clean + 6 refused | 7.8 min | ~500 |
| 590/hr ruled | 545/hr | **107** = 101 clean + 6 refused | 11.8 min | 494 |

Two runs halting on the same number looked like a law — **and the very next measurement falsified the
law while keeping the fact.** At 450/hr (425 realised) the walk reached **274 attempts in 38.7 minutes**,
absorbed a brief `Viewer:429` cluster around attempt 204, **refilled while still running**, and carried
on clean. So the rate DOES buy fetches; 107 twice was coincidence, not a quota.

**⚠ THE EPISTEMIC LESSON IS THE DURABLE PART.** Two independent runs agreeing to the digit is exactly
the shape that feels like a discovered constant, and the inference drawn from it — *"a fixed quota
independent of rate, so pacing cannot help"* — was **wrong, load-bearing, and would have sent the
campaign straight to 275/hr and cost ~26 hours of wall clock.** It was written into this skill and the
task inside the hour, and overturned by the next leg. **Two points cannot distinguish a law from a
coincidence, and the temptation to stop measuring is strongest exactly when the numbers look too clean
to be luck.** Get the third point before you write the mechanism down.

**What actually fits, now on four points**: a token bucket with **burst ≈ 40 page loads and refill
≈ 340–425/hr**. Fitting the two clean rested measurements (545/hr → 107 fetches in 0.196h; 425/hr → 204
before the first refusal in 0.482h) solves to burst ≈ 41, refill ≈ 339/hr; it also predicts the ~750/hr
and ~2,000/hr points to the right order (85 vs 107, 47 vs 35), and is consistent with 275/hr having
sustained 3,025 fetches over 11 h. **A rate at or just under the refill recovers mid-run**, which is
what 425/hr was observed doing — the behaviour a fixed quota cannot produce.

- **Worker count is still irrelevant to the ceiling**, which is why raising N never helped: the bucket
  meters page loads, not concurrency.
- **Three rates are now falsified on rested accounts** (825/hr, 590/hr, and the earlier ~2,000/hr), and
  every one of them was a *fit* rather than a measurement. **A rate is not evidence until a rested
  account has run it** — that rule has now cost three falsifications and saved one.
- **The `blocked_requests` leading indicator has fired three times out of three** — 8.3/fetch → 1.6 about
  ninety seconds ahead of the first 429, rows/fetch still healthy. X stops asking for its own sidebar
  before it starts refusing. Three for three is worth acting on.

**THE CAMPAIGN SUPERVISOR — `npm run campaign` (shipped 2026-07-28).** A 30–70 h walk cannot be
launched and left, *because* `--halt-burst 5` correctly stops on the rate-limit signature: without a
supervisor the job sits dead from the first throttle until a human notices. `scripts/parents-campaign.ts`
runs bounded legs, reads how each ended, waits out throttles with a cold-context probe, descends the
rate ladder, backs up the ledger between legs, and records everything in `state/parents/campaign.json`
so a supervisor crash resumes at the right rung.

- **The decision logic is PURE and unit-tested over stubs** (`src/x/parent/campaign.ts`), the same split
  `walk.ts` uses: the behaviours you cannot afford to test live — auth loss stops everything, a throttle
  downshifts, a crash loop terminates — are a function of a leg's reported result. The live script only
  spawns, sleeps, and writes files. **Nothing worth testing lives in the shell.**
- **The ladder descends only.** Ramping is an operator ruling read off a completed run, never a
  mid-flight inference. The supervisor records upshift evidence and refuses to act on it.
- **A falsified rate is REMOVED from the ladder, not left as a rung.** `[350, 275, 200]` — a fresh
  campaign must never start on a rate already known to fail.
- **Size a downshift by WALL CLOCK, never by attempts-before-throttle.** Time-to-throttle scales with
  the overshoot, and the threshold is calibrated off the ~23-minute window rather than guessed.
- **Probe before the FIRST leg, not just after a throttle.** Starting on a hot account mis-attributes a
  depleted quota to the starting rung and descends a ladder it never needed — the exact confound that
  made the 825/hr measurement unclean.
- **Two supervisors are a rate doubling**, so the runner takes a pid lock and refuses to start under a
  live one. The single failure this whole campaign is engineered against is the one an operator can
  cause by running the tool twice.
- **A leg that goes silent is KILLED, not waited on** (`--stall-min`, default 20 m — added 2026-08-05).
  The walk emits progress every ~25 attempts (~6–8 min at every rung), so prolonged silence is a hang,
  never a slow leg: one page operation that never returned at 992/1000 attempts wedged a campaign for
  **five days** with `campaign.json` still saying "running" — the supervisor waits on `close` forever
  and "stops dead only on auth loss" was thereby falsified. The watchdog tree-kills the leg
  (`taskkill /T /F` — `proc.kill()` reaches only the immediate node and would orphan the Chrome tree)
  and lands it as a crashed LegResult, which `decideNextLeg` already bounds via MAX_CRASH_RETRIES — a
  stall needed no new decision path. Diagnose a suspected wedge by process tree + log mtime, not by
  the state file: `campaign.json` says "running" precisely when nothing is.
- **`src/x/parent/probe.ts`** is `scratch/auth-verdict.ts` promoted to a real module on its second
  consumer (the ║ threshold). It probes with a **cold** context — a throttle spares a warm one and a
  warm probe under-reports, the direction that hurts — against **a permalink already in the store**, so
  it exercises the walk's own bucket (`/home` is a different one) and a hit costs the corpus nothing.

**THE RATE IS SETTLED AT 350/hr, AND THE RUNNER-UP LOST BY A MEASURE NOBODY WAS USING (2026-07-28/29).**
The first supervised campaign settled it across four legs:

| rate | result | effective throughput |
|---|---|---|
| 450/hr | 485 attempts / 71 min, then throttled (16 `rate_limited`) | 485 ÷ (71 + ~15 min cooldown) = **338/hr** |
| **350/hr** | **1,000 attempts, ONE unbroken leg, zero `rate_limited`** | **352/hr realised, sustained** |

**450/hr did not fail — it was DOMINATED, and that is the subtler and more useful result.** It ran an
hour and banked 10,237 rows; nothing like the 107-attempt collapses at 590 and 825. But a rate that has
to stop must be priced across its *whole duty cycle*, run plus recovery — and once you do, the higher
nominal rate is the slower one. **Compare rates by throughput across run+cooldown, never by the nominal
rate while running**: the nominal figure flatters exactly the settings that force recovery, so a ladder
built on it climbs toward its own stalls.

**POISON PILLS: retryable outcomes FLOAT TO THE HEAD of the remaining queue and will kill every
subsequent leg.** The bug that stopped the first campaign, and it is structural rather than incidental.
Retryable outcomes (`unknown`/`rate_limited`/`network`) correctly stay queued — but everything *ahead*
of them resolves and drops out, so the unresolved ones migrate to the front of the work-set. The next
leg claims them first, as a contiguous block across all workers, and a handful of DETERMINISTICALLY
failing ids trips the consecutive-failure halt within seconds. **Five ids killed two consecutive legs
at 5 and 6 attempts** — immediately after a clean 1,000-attempt leg — and stopped the campaign as
`stopped_systematic`. It is self-reinforcing: each stalled leg adds its own retries to the cluster, so
the block grows and the next leg dies sooner.

- **The fix is an attempt cap read from the ledger** (`readLedgerIndex`, `--max-attempts`, default 3):
  an id with N non-terminal attempts and no terminal verdict is **set aside, not discarded** — every
  attempt keeps its evidence and raising the flag re-admits it. Setting aside is a *queue* decision,
  never a verdict about the post; collapsing those two would re-create this subsystem's own founding
  defect. A later terminal verdict always wins (two ids went `unknown` → `not_found` on retry).
- **Generalises to any resumable work-queue with retryable failures**: if failures stay queued and
  successes drain, the permanent failures concentrate at the head. Any consecutive-failure circuit
  breaker downstream of that will fire on startup, every time, and read as a systemic fault. **Cap
  attempts per item, or the queue sorts its own poison to the front.**

**A PERMALINK CAN RENDER A CONVERSATION THAT DOES NOT CONTAIN ITS OWN TARGET — with 200s throughout and
no tombstone.** What those five ids actually are, probed live: `adapter=ok`, `http=[200,200,200,200]`,
no error codes, no `TweetTombstone`, no *"doesn't exist"* text, a fully rendered conversation (the
harvest even gained 22–60 rows on first contact) — **and the requested id simply absent from it.** X
sometimes serves a deleted/withheld parent's surrounding conversation with no marker at all. So
`classifyOutcome` correctly declines to invent a verdict and files `unknown` with its evidence, which
is the right call and is *also* what made these ids immortal in the queue. **Two independent lessons:
X's absence signals are not exhaustive — plan for "renders fine, target missing" as a real class; and
an outcome that is honestly unclassifiable still needs a bounded retry policy, because epistemic
humility about a post must not become an infinite loop about a queue.**

**A TERMINAL VERDICT IS SCOPED TO THE SOURCE THAT PRODUCED IT — an archive can resurrect what a live
probe proved dead, and both are right (2026-07-31).** Re-queueing after ingesting a fresh X archive
export flagged **9 ids carrying terminal `deleted`/`protected` whose post was now in the corpus**. Not a
contradiction in the data: the walk's verdict means *"not retrievable from the live platform"*, and an
archive export contains **the author's own deleted posts**. Both statements are true because they answer
different questions. The queue refused to overwrite the verdict and **reported the contradiction for a
human** — the never-overwrite-terminal invariant earning its keep the first time it was tested.
**Whenever you merge a live-probe source with an archive/backup/cache, write down which question each
answers before reconciling**, or a scope difference reads as a data conflict and one source silently
clobbers the other. The safe default is the one implemented here: never overwrite, always report.

**Two data-hygiene riders from the same ingest.** (1) **A month count can DROP when you add data, and
that is not loss** — 2025-04 went 1,353 → 1,300 while the author's total rose 29,352 → 38,862 with zero
null timestamps. 23,657 of his posts are `export+scrape`, and the export's authoritative `created_utc`
supersedes the scrape-derived one, moving posts across month boundaries. **Check totals and nulls before
reading a per-bucket decrease as deletion.** (2) **Reach boundaries between instruments create gaps that
look like quiet spells** — the export ended 2025-05-17 and the scroll reaches back ~10 months, so
2025-06/07 sat between them at **24 and 8 posts** against ~1,400 neighbours. A month that is two orders
of magnitude below its neighbours is an instrument boundary, not a life event.

**FILTER A LEDGER ON THE EXACT `run_id`, NEVER A TIMESTAMP PREFIX.** Legs start minutes apart, so
`run_id.startswith('pw-2026-07-31T12')` silently unions the 12:12, 12:13 and 12:24 runs. That produced
an apparent **20% `unknown` spike** at a campaign start — against a true 0.0% for the leg in question —
and it looked exactly like the classifier-lost-the-thread signal the halt logic exists to catch. A
diagnostic that unions runs will manufacture the anomaly it was written to detect.

**Report a realised rate as `attempts ÷ wall clock`, never as `3600 ÷ mean_fetch_seconds × N`.** The
latter ignores pacing entirely, so the 2026-07-27 ceiling run reported **1,544 req/hr** for a run X
actually experienced at 706/hr. This is the same defect the `--preview` path had (it ignored `--pace`
and misstated the exact number being decided on) appearing a second time in the *reporting* surface:
**a derived rate must be derived from the clock that X experienced, not from a per-item cost.**
- **The next lever is `Viewer`, and it is a real one.** It is now the sole binding bucket, it is
  requested only ~0.11×/load, and in one A/B run the arm blocking it returned `ok` on two parents where
  the control took `Viewer:429`, 29.6 s and zero rows. n=2 and unverified — but it is the highest-value
  next experiment, and its hazard is named: `Viewer` gates SPA boot on a COLD context, so it must be
  A/B'd with context recycling on, not off.

**Rate limits are per-endpoint-bucket, so "X is blocking us" is usually the wrong read.** Earlier the same
day: the account returned **HTTP 429 on `/home` while permalink (`TweetDetail`) fetches kept rendering
perfectly** — HomeTimeline and TweetDetail are separate buckets. A session-level conclusion would have
sent the operator to re-login, which fixes nothing here (the cookies were valid; the bucket was hot). It
cleared in ~15 min once walking stopped. **Diagnose the bucket, not the session**: `scratch/bucket-probe.ts`
is the one-page-load answer (it prints every `/i/api/` op with its statuses and the rendered-article
count). This is a *different* failure from the server-side revocation above — that one clears the cookie
jar post-nav, this one leaves auth entirely intact.

**A degraded collector reports `failed 0` — throughput collapse is the tell, not the error count.** The
superseded `scratch/fetch-parents.ts` was found still running at **2.3 rows/fetch against its own 11
baseline and 20.4 s/fetch against 13.1, while reporting zero failures**, because a throttled fetch
returns a thin page rather than throwing. **Monitor rows-gained-per-fetch and seconds-per-fetch against
their baselines**, not just the failure count; a collector that cannot fail cannot warn you.

**Conversation-batching does NOT collapse the queue on export-sourced data — verify before assuming it
will.** A permalink renders the whole conversation, so batching parents by `conversation_id` looks like
free deduplication. Measured 2026-07-27: it saved **2.7%** (19,861 parents → 19,323 fetch targets),
because **`conversation_id` arrives on scraped rows only — the X archive export carries no conversation
field whatsoever.** Verified by walking the raw export record: it holds `in_reply_to_status_id_str`,
`in_reply_to_user_id_str`, `in_reply_to_screen_name` and nothing conversational. Only 31.7% of replies in
a mixed corpus carry the id, all from the scrape side. **The parent walk is therefore irreducible on an
export-derived queue** — parallelism is the only real lever, not smarter batching.

**The same rule's other half: a binding `limit` must be recorded on the record, or truncation reads as measurement.** Silent zeros and silent ceilings are one defect — a collector whose output cannot distinguish *its own limit modes* from *properties of the data*. Same incident: month windows ran `limit: 120, passes: 5`, and the high-volume months returned 120 / 123 / 127 — the cap, not the count. Drawn as a curve that is a rise into a plateau, and the plateau is the constant. **Emit `capped: ids.size >= limit` on every record** so a downstream reader can never mistake a ceiling for a finding, and size caps to the *expected* volume of the busiest window, not the median. Both halves in one line: **a collector must report the shape of its own failure and the shape of its own bounds, or its output is a distribution it did not measure.**

**A held lock is not evidence of an orphan — check what holds it, not merely that something does.** A long-running script spawned by an agent or a terminal **survives its spawner's death**: the supervising agent stops, the operator's terminal crashes, and the job keeps scraping, legitimately holding the lock. It then looks exactly like a stale lock, and the reflex (clear it and retry) destroys live work. Live 2026-07-26 (`operator-portrait-match` deep X survey): the operator's terminal crashed, the agent lost its completion record, and `state/locks/default.lock` held a pid that was still **alive and 20 minutes into a 47-window scrape** — store already grown 264 → 1,875. **Diagnose by CommandLine, not by liveness**: `Get-CimInstance Win32_Process -Filter 'ProcessId=<pid>'` and read what it actually is. Liveness alone says "something holds it"; the command line distinguishes *our running job* from *an orphaned Chrome* and decides whether to wait or to clear. Then **wait on the pid** (`Wait-Process -Id <pid>`, backgrounded) rather than polling or restarting — the artifacts land when it exits. Corollary for long runs: prefer a detached script writing to a state dir over work held inside an agent's session, precisely so supervision loss costs nothing. **The detail that actually buys free resumption is not "write often" — it is: recompute the remaining work-set from LIVE STATE at startup, never from a precomputed queue.** A queue snapshot has to be reconciled after a crash (what got done? was the last item partial?); a set derived from the store *is* the answer, so restart is a no-op you can run without thinking. Vindicated three separate ways on one job (2026-07-26/27): the operator's terminal crashed and the script outlived it; a supervising agent stopped and the script kept going; and finally the background wrapper died with **exit 127** at 3,050 fetches — restarting simply reopened with `missing 1828` and continued, zero lost work, zero double-fetching. **Diagnostic rider:** a wrapper's `127` ("command not found") after hours of successful running is a *wrapper* failure, not an environment one — verify the toolchain resolves (`npx tsx --version`) and the store passes `pragma quick_check` before concluding anything broke; both were clean here.

## PROFILE TABS, FRESH METRICS, THE SEARCH BUCKET (measured 2026-10-01)

- **X split the profile into Posts, Replies, Reposts, Subs and Media. The Posts tab
  (`UserOriginalsTimeline`) no longer carries reposts; they sit on `/<handle>/reposts`
  (`UserRepostsTimeline`).** A crawl of the bare profile URL silently drops every repost, so a question
  about what someone amplified needs the `/reposts` URL as its own crawl. Exhibit: a posts-view crawl
  of a partner's timeline came back with 593 own posts and no reposts at all; a separate `/reposts`
  crawl found the eight reposts that mattered.
- **Stored engagement is first-capture engagement.** The tweet insert is `ON CONFLICT(id) DO NOTHING`, so
  a re-crawl never updates views, likes or reposts already in `state/captures.db`. One video read 12,126
  views in the store (captured 09-18) and 40,747 live. For current numbers, crawl into a fresh database:
  `doCrawl` takes `deps.dbPath` / `deps.store`; a tee store (insert into the main store and a fresh one)
  keeps the corpus growing and the numbers live in one pass.
- **A clean early stop needs no new automation.** A wrapper `deps.adapter` that returns one empty pass
  trips `doCrawl`'s own `newIds === 0` break. Use it for a date cutoff on the median of top-level rows
  (exclude rows another row quotes, replies to or reposts, so a pinned or quoted old post cannot end the
  crawl), for the first blocking-op 429, or for a deadline.
- **Search has its own tight bucket.** `SearchTimeline` answered exactly 50 calls in about 12.5 minutes,
  then returned 429, while profile-timeline and `TweetDetail` calls kept returning 200 (one
  measurement: treat it as about 50 per 15 minutes). Budget searches first and cap them; profile and
  permalink crawls ride different buckets.
- **A search URL carries `& ( ) "`.** Spawning a crawl through a shell split it at `&` (cmd ran the
  fragments as commands). Spawn Node directly, with no shell.
- **Reshares point at their source.** A post that reuses another post's video carries
  `extended_entities.media[].source_status_id_str`; attribute reshare views to the source video rather
  than counting a second video. Creators often credit a tool in a reply under their own video, so read
  the author's replies before calling a video unattributed.

## CRAWL PASS CEILING — a fresh `crawl` invocation always lands at the same depth

**`crawl`'s pass count is hardcoded (`DEFAULT_MAX_PASSES=6` in `crawl.ts`) with no CLI flag, and
re-running the verb from scratch does NOT reach deeper** — it reproduces the identical set of tweets,
because each invocation launches a fresh browser context and re-navigates from the top of the profile;
the six-pass scroll (up to `MAX_SCROLLS=12` wheel steps per pass, same page instance, same tap) always
settles at the same cursor depth from a cold start. Live 2026-09-18 (an account backfill to
2026-08-29, ~20 days back): two separate `crawl --mode replies --limit 3000` invocations both stopped
at exactly 278 captured tweets, **identical ids, 0 new on the second run** — indistinguishable from
"the timeline is exhausted" unless you check the actual date reached (it was only ~2 days deep). This
is the same silent-plateau shape as the scrollback-reach findings above, wearing the CLI's own pass
cap as the costume.

**The fix, and it is NOT new browser automation**: `doCrawl` (exported from `crawl.ts`) already accepts
a `maxPasses` field on `CrawlOpts` — the CLI's `run()` just never wires a flag to it. A short script
that imports `doCrawl` + `withProfilePage` (the same shipped session helper, same adapter, same stall
detection, same store) and calls `doCrawl(page, { url, mode, limit, maxPasses: N }, {}, onEvent)`
exercises the existing capability rather than reinventing it. Live 2026-09-18: `maxPasses: 40` on the
same profile ran 29 passes before genuinely stalling (`newIds === 0`), capturing 1,703 tweets / 1,420
new inserts and reaching cleanly past the 20-day target with several days' margin — confirming the
6-pass default was the binding constraint, not the account's actual scroll depth. Exhibit:
`scratch/deep-crawl.ts`. **Any multi-week (or deeper) backfill needs this, not the bare CLI verb** —
size `maxPasses` generously (the internal stall detection still bounds it) and read the actual date
reached from the store, never trust "it stopped" as "it's exhausted."

## DM collection — verified September 2026

Encrypted voice attachments can live in browser OPFS without an `<audio>` element. The collector now resolves message-scoped `dm-files-*/decrypted-media-v2/` attachment URIs and persists their bytes through the normal content-addressed media store. Inspect attachment-only records instead of treating empty text as an empty message. Transcription is a separate operation; label machine transcripts as such. A live voice capture was byte-identical to the independently recovered attachment.

X can restore old history and load successive newer batches on each bottom snap. Before walking backward, `settleGcTail` repeats bounded bottom navigation (up to 20 passes, 1.5 seconds apart), requiring three unchanged nonempty row/height observations. Budget exhaustion remains `tail-unverified`; stability does not replace watermark/cutoff guards. If X snaps wheel and direct scrolls back to the tail, focus the named scroller and use a bounded four-arrow keyboard step, restoring its prior tabindex. This recovered the September 13 window without another PIN reset. Message-scoped anchor URLs survive in `raw_json.links`; an attachment-only link card is not missing media. Exclude nested `message-download-button-*` controls from message candidates: their parent-fiber data duplicates the enclosing message. Historical `download-button-*` rows remain raw evidence, but must not inflate distinct-message counts.

Normal collection is **headless**. DM navigation now disables the HTTP cache and bypasses the service worker for its page, without deleting cookies, IndexedDB, OPFS or cryptographic material. This recovered an encrypted group that returned hundreds of encoded events but rendered only recent own-sent messages: waiting two minutes and a same-launch unlock did not recover it; the fresh-network load did. This exhibits the recovery, not which cache layer or X internal caused the stall. Keep the native overlapping scroll and date-boundary proof.

If X actually needs PIN recovery, use `dm <url> --recover` with the normal boundary flags. It opens one headed window, waits for human input without reading/storing the passcode, then collects in that same browser before closing. Do not use the old helper that closes immediately after unlock, and do not repeatedly unlock a still-stalled chat. The ordinary next run remains headless. A persistent visible loading spinner plus repeated successful history HTTP responses and no new rows is `history-not-ready`, always incomplete even without a date filter. Diagnostics attach before navigation, retain only response counts, and never infer successful decryption from HTTP200. After one unsuccessful recovery, investigate the rendered history state rather than request another blind unlock.

**The `--recover` window waits about five minutes for the passcode, then gives up** (`DM_RECOVERY_TIMEOUT`, nothing read or stored; measured 2026-10-23: 302 s). Tell the operator the window is open before starting it, and run it in the background. On a timeout, just rerun it. Once the PIN went in, the same run collected 30 new rows to `cutoff` in 141 s. `gc_messages` holds `sender_id` only (no name column): map ids to people from known accounts, not from a `sender_name` query.

**Initial rows can be stale cache, not the current tail.** Observed sequence: old rows, an empty hydration interval, then current messages. `waitForDmReady` requires a five-second minimum and row IDs stable for 1.5 seconds within 45 seconds (raised from 25 s on 2026-10-16, `649e248`, after cold cache-disabled `withFreshGcHistory` loads took ~22 s before the first message row hydrated), but **this wait plus a bottom snap still falsely certified an initial old viewport on September 11**. The running bundle already contained both fixes; rebuilding stale code and changing DB paths were not the cause. A cutoff in iteration zero now returns `tail-unverified` / `incomplete`, preserving captured rows; the CLI also rejects an initial newest timestamp strictly older than the store watermark. Equality with that watermark does not prove freshness. **A stale viewport newer than the store's watermark certifies falsely as well** (2026-10-05, Bone Zone): after days away the restored viewport ended at 10-02T19:22Z, newer than the stored watermark, while the real tail was 10-05. The pass walked back to `--since-at` and reported `coverage_complete: true` with about 2.5 days missing. A watermark only refutes a viewport older than itself. For a window ending "now", read the newest captured timestamp against the clock (`date -u`) or a second fresh open before crediting completeness. Rerun from that newest timestamp until a run's window overlaps the earlier one. Progress includes both oldest and newest timestamps; `oldest_boundary_reached` records the lower boundary separately from `coverage_complete`. A legitimate short/quiet interval that fits in the initial viewport is conservatively incomplete too. Multi-pass cutoff success describes the visible scroll interval; it cannot prove the absence of arbitrarily delayed hydration or server-omitted messages. Tests cover initial old cutoff, watermark regression, and normal multi-pass success. Rebuild the CLI after changing this path.

**A visible recent tail does not prove history decryption is ready.** If only a handful of own-sent messages render while repeated history requests return HTTP 200 with encrypted events, the spinner persists and native scrolling adds no rows, stop repeating scroll experiments. On the measured September 10 session, a human refresh through `https://x.com/i/chat/pin/recovery` restored history even without an automatic PIN redirect. Keep the same owned browser alive after unlock. If history still stalls, navigate out of the conversation and back through X in that same session before another extraction; the operator demonstrated this restoring group history on September 21. Do not close a working session just to restart collection or repeat PIN recovery. Never collect or store the PIN. Treat the original stalled pass as incomplete; do not infer completeness from successful HTTP responses.

**X renders the chat inside an OPEN SHADOW ROOT under `xchatEmbedRoute` (since 2026-09-30); the collector reads through it.** Every familiar testid (`dm-message-scroller`, `message-<uuid>`, `message-text-<uuid>`, the spinner slot) is unchanged, only behind the shadow boundary. **Playwright locators pierce open shadow roots; `document.querySelector` does not**, so the locator-based halves (`waitForDmReady`, `settleGcTail`, `scrollGcPage`) kept working while the in-page halves saw 0 candidates and the walk ended `stalled`, which read like an empty chat. The four in-page functions in `gc.ts` now resolve the root holding the scroller through open shadow roots, light DOM first (iron-rod `b95912b`; the 1:1 chat went 0 candidates → 750 messages, `cutoff`, `coverage_complete`). **Reflex: `candidates 0` on a chat known to have messages is a selector-scope defect until shown otherwise**; enumerate `data-testid`s across `el.shadowRoot` and `page.frames()` before suspecting the PIN or the history (`scratch/embed-probe.ts` is the one-page-load answer). A headless PIN unlock works when one is needed: `/i/chat/pin/recovery`, click each `Digit N of 4`, type the digit, Enter, then navigate to the chat in the same browser (`scratch/gc-pin-collect.ts`, PIN from `DMPIN` in the environment, never written).

**A `dm` stall on a chat that renders, after the shadow-root fix, means a stale `dist/`:** `dist/iron-rod.mjs` is built by hand (`npm run build:bin`) and does not follow `src/`. Measured 2026-10-07: a report of `0 new / INCOMPLETE: stalled` on a rendering chat came while the binary dated 09-21, before `b95912b`; the same chat then collected cleanly through `npx tsx src/cli/index.ts dm` (255 rows, `coverage_complete`) and through the rebuilt binary. Compare the binary's mtime with `git log -1 --format=%ci` before diagnosing X, and rebuild after any `src/` change you intend to run through the bin.

**To read what just arrived, query the store, not `dm get`**: `dm get <chatId> --limit N` returned the OLDEST rows (September 15) on 2026-09-30, and read as "nothing new". Read `gc_messages` with `WHERE chat_id=? AND created_at >= ? ORDER BY created_at` (better-sqlite3, read-only). Attachment bytes sit at the `path` in `media_json` (`state/gc-media/<sha256>.<ext>`), so a posted screenshot can be read directly.

**Collecting a whole chat** (measured 2026-10-08, a 516-message group, four passes):
- **A boundary at or before the chat's creation can never certify.** Nothing older exists to scroll past, so the pass cannot end `cutoff`. Decode the creation time from the chat id (`(id >> 22) + 1288834974657` ms), collect once, then set `--since-at` one second after the oldest stored message. The interval before it stays unprovable; say so.
- **One `history-not-ready` pass can miss a whole busy stretch:** the first pass held 399 of 516, 86 of the missing from one dense day. Certify a whole chat by a pass that ends `cutoff` with `coverage_complete: true` and saw every row the earlier passes stored.
- **`dm` has no stall watchdog, and a hung pass stores NOTHING:** rows are written only when the pass ends, so a kill loses the whole scroll (2026-10-09, a group chat: 867 messages scrolled, hung at 07:00Z after 7 minutes, 0 rows in `gc_messages`). Arm a watch on the `--follow` output's mtime, kill a pass silent for five minutes by parent chain (PROFILE LOCK above), and rerun with `--since-at` just inside the boundary the hung pass reached cleanly, not the original one.

Use `dm <url> --since-at 2026-09-10T05:00:00Z --max 1000 --follow --json` for an exact boundary. `--since Nh` accepts positive fractional hours. The CLI waits for hydrated rows and distinguishes `DM_PIN_REQUIRED`, `DM_AUTH_REQUIRED`, and `DM_NOT_READY` from empty content. Scroll progress includes count and oldest timestamp; final `termination` and `coverage_complete` make the stop reason inspectable. A capped, stalled, or timestamp-missing date-window pass is `incomplete` with actionable exit status, never a completeness claim.

**A text that is only an uppercase UUID is a placeholder, not content.** Migrated legacy 1:1 history can come back as `ReceivedMessageTextOnly` rows whose `text` is a bare UUID. In the one measured chat, the X archive export held every one of those rows as ordinary text. It is easy to read them as voice notes, and they are not. For that era the export in ephemerides is the authority. Do not treat the placeholders as messages. Investigation:. In-page `scrollBy` from `eval` never loads older DM history (26 rows after 847 steps). A probe that needs old rows must reuse the collector's native wheel path.

X now nests Unix seconds as **bigint**, and sender IDs as `{userId: bigint}`. Convert bounded time values to Number and IDs to String; never round a user ID through Number. Preserve the full text when it extends the collapsed display string. Attachment-only entries retain `messageType` even when no media URL is available; a counted row does not prove its attachment was transcribed.

The `dm-message-scroller` virtualizes rows and prepends history **without reliably preserving the viewport**. Use overlapping native wheel steps (at most 300 px / 60% of viewport), measure scrollHeight before/after, and restore a lost prepend anchor before evaluating the date cutoff. Otherwise the initial 50-message batch can jump across days and falsely look complete. Live exhibited: preserving the seam recovered seven additional in-window messages. Regressions: `src/x/acquire/gc-regression.test.ts`; implementation: `gc.ts` and `cli/verbs/dm.ts`. Operate the rebuilt CLI, not scratch collector copies.

Scroll actions and progress detection must use the same named scroller, including when its CSS overflow is hidden; generic ancestor/fallback detection can measure the sidebar and falsely declare a stall. If native wheel input leaves both geometry and position unchanged, use a bounded direct scroll on that same element. Do not double a successful wheel step or overwrite prepend anchoring. The regressions cover ignored wheel input and mismatched container detection; a stalled result still means incomplete coverage, never a reason to widen the requested date window.

Read encrypted `blob:` attachments as original bytes with in-page fetch. Element screenshots implicitly scroll the image into view; doing that inside every acquisition pass can repeatedly yank the history walk to the same attachment and mimic unavailable history. Attachment acquisition must preserve viewport position and byte format. Do not repair a media-side scroll by repeatedly unlocking the chat.
**Large attachments:** cache successfully persisted attachment metadata by source URL for the lifetime of a scroll run; overlapping viewports must not reread the same video on every pass. OPFS byte-to-base64 conversion must use bounded chunks, not per-byte string concatenation. A saved 382 MB group video exposed this cost; keep content hashes and original bytes, and do not mistake slow attachment processing for empty history.
**A file attachment (a `.md`, a document) is NOT collected by `dm`** (measured 2026-11-02): the row is `ReceivedMessageAttachmentOnly` and its `media_json` holds the card's file-type icon (`abs.twimg.com/x-web/xchat/embed/assets/plain-text-*.svg`, stored as a 3 KB `.bin`), not the file. The card is a `<button>` ("Tap to download", filename split across two spans) inside `[data-testid="message-<uuid>"]`. To get the bytes, reuse the collector's session in a scratch `npx tsx` script: `withProfilePage` → `withFreshGcHistory` → `goto` → `waitForDmReady` → `settleGcTail`, scroll up with `scrollGcPage` until the row's locator counts 1, then `Promise.all([page.waitForEvent('download'), card.locator('button').first().click()])` and `saveAs`. A plain `eval` probe often reads the chat before history hydrates (spinner only), so it is the wrong instrument here.

## SESSION LAYOUT — per-OS-user profiles + portable auth

Chrome's on-disk cookie jar is DPAPI-bound to the OS account that encrypted it (Windows). Sharing one profile directory across OS users (the interactive desktop user vs a local SSH user) was the 2026-07-08 failure mode: foreign launch → empty jar → logged-out X (503 shell / `status:"empty"` / home → `/`), and a close could rewrite the shared Cookies db as guest-only for the seeder too.

**Structural layout (shipped):**

| Path | Role |
|---|---|
| `profiles/<account>/users/<osUser>/` | Chrome `userDataDir` for that OS user only |
| `profiles/<account>/.owner` | Seeder slug (migration / diagnostics) |
| `state/x-auth.json` | Portable Playwright `storageState` (plaintext cookies, DPAPI-free) |

**On every `driver.launch`:** resolve the per-OS-user dir (one-time migration of a legacy flat `profiles/<account>/` Chrome tree into `users/<owner>/` when this OS user owns it; foreign users never inherit it) → launch → if the jar lacks `auth_token`/`ct0`, reseed from `state/x-auth.json`. **`login`** exports back into `x-auth.json` only when those auth cookies are present (never clobbers portable auth with a logged-out session).

Operators (any OS user, including the SSH user) just run the normal verbs — no manual reseed, no alternate profile account, no storageState code path at the CLI. If portable auth is missing/expired: `npm run cli -- login` on a headed workstation session refreshes both the profile and `x-auth.json`.

**Third failure case — server-side revocation, which the reseed heuristic cannot see.** The launch check keys on cookie **presence** (`auth_token`/`ct0`), so a session X has invalidated *server-side* passes it: the cookies are on disk, unexpired, and dead. No reseed fires, and portable auth is equally stale, so reseeding would not have helped. Live 2026-07-26 (`operator-portrait-match` deep X survey): a pre-nav jar check read healthy, `/home` redirected to the login wall, and the jar came back **empty after the nav** — X clears it on the redirect. **The tell is post-nav, never pre-nav**: check for the login-wall redirect, not for cookies. Only the logged-out profile view stays reachable, so a survey can silently degrade to public-shell data (no search, no deep scroll, no follow lists, no Articles tab) while every verb still returns `ok`. Recovery is the same headed `npm run cli -- login`; success line reads `seeded profile default + exported portable auth`, and `no X auth cookies` means the login did not take. **Agents cannot self-serve this** — the login is interactive and headed; a dispatched agent must stop and hand the command to the operator, and must not hold the headed window open afterward (PROFILE LOCK above).

**Fourth case, and the one that looks most like the third: THROTTLED, NOT LOGGED OUT.** A rate-limited session produces the same surface as a dead one — `/home` renders an empty shell, deep scroll returns nothing, the real-X unit smokes fail with *"expected > 0 tweets from live /home, got 0"* — and the reflex ("auth must have lapsed, go re-login") sends the operator to a headed login that fixes nothing and costs a round-trip. **The two are trivially separable and the discriminator is free: read the GraphQL HTTP status.** Live 2026-07-27, after ~3,200 sustained single-worker permalink fetches: `http: [429]`, `authCookie: true`, no login redirect, no login button — X was throttling a perfectly healthy session. `scratch/auth-verdict.ts` is the one-page-load probe that prints the verdict (it runs the shipped `src/x/parent/auth-wall.ts` + `tells.ts` modules, so it answers with the same logic the walk halts on); `parents` classifies it as `rate_limited` — **retryable, never a terminal verdict about a post** — while `auth_lost` halts the run. **Never let a throttle and a revocation share a status**, and never conclude "logged out" from an empty page: that is the silent-zeros defect wearing a third costume.

**A rig that cannot see a 429 reports `failed 0` while it degrades.** Same incident, and it is the argument for the ledger in one line: `scratch/fetch-parents.ts` catches only *thrown* exceptions, and a throttled fetch does not throw — the adapter returns `empty`, the script counts a successful fetch, and the log reads `failed 0`. Measured while X was returning 429s: **2.3 rows gained per fetch against the 11 baseline, and 20.4 s/fetch against 13.1** — i.e. a job running at a fifth of its yield and a third slower, reporting perfect health. **The tells are yield-per-fetch and seconds-per-fetch, not the failure count**, on any collector whose failure count comes from a bare `catch`. **Corollary for load accounting: `npm test` fires LIVE-X smokes** (`network-capture.test.ts`, `fiber.test.ts` each hit `/home`), so a tight edit-test loop is itself account traffic — budget it alongside whatever walk is running, and do not diagnose a throttle without counting your own test runs among its causes.

**`login` parks on a stdin prompt and holds the profile lock the entire time it waits.** A browser that has been logged into but not yet **Entered** is therefore a deadlock that looks like progress: the profile dir has been written, the operator believes the step is done, and every Chrome-bearing verb bounces with `Profile "<account>" is in use by pid <n>`. It cost two agent round-trips on 2026-07-26. **Diagnose with the `state/x-auth.json` mtime, never the profile-dir mtime** — the profile is written when the browser *opens*; the portable file is written only on *save*, so a fresh profile dir beside a months-old `x-auth.json` is the exact signature of a parked login. **And `x-auth.json` is pretty-printed**: a compact-JSON probe (`grep '"name":"auth_token"'`) returns a false empty on a perfectly healthy file and reads as "the login failed." Live 2026-07-26 — it nearly sent the operator back to redo a login that had already succeeded. Scan whitespace-tolerantly (`grep -oE '"name"[[:space:]]*:[[:space:]]*"[^"]+"'`) or parse the JSON; an auth check that cannot detect success is worse than no check, because it licenses the wrong action. **Prefer Enter to closing the window**: the close path runs the export against an already-closing context and may skip writing `x-auth.json` entirely, leaving the profile seeded but portable auth stale for the next OS user or session.

**Git under the SSH user** is a separate issue ("dubious ownership") — `git config --global --add safe.directory <path>` as that user; not an iron-rod concern.

**`login` is X-only. A third-party cookie session needs a dedicated account and a headed hold-open.** Lived 2026-08-29 (slop.cc): `login` always navigates to `x.com/login` and exports `x-auth.json`; it cannot seed Google/email/OAuth on another origin. `navigate`/`snapshot`/`eval` open the profile, act, and close — they cannot wait for a human OAuth click. Reflex: launch `driver.launch({ account: '<site>', headed: true })` on a **named account that is not `default`**, send the operator to the site's own login URL, let them complete credential UI, flush on close. `--account <site>` on later `snapshot`/`eval`/`navigate` reuses that jar. Leave `default` for X capture (PROFILE LOCK). Do not click provider buttons or type secrets; reseeding X cookies into the new profile is enough when the site’s login is “Continue with X.” Exhibit: `projects/slopcannon/scripts/seed-session.ts`. A username/password site takes the same shape: the operator types into the headed window, never the agent. `projects/slopcannon/scripts/hq/eyes.ts` (Slopcannon HQ) adds a headless step driver on that profile (`viewport:`/`view:`/`click:`/`js:`/`shot:`) and `--record`, which keeps every same-origin `/api` GET body. A local-only preview route can replay those bodies into the changed UI, with writes refused. That gives before/after screenshots on identical production data, without pointing local dev at the production database. The capture holds workspace data: keep it in the scratchpad.

## RECIPE — "there is no public API" is usually false; rung 2 finds the real one

> **`npm run cli -- <verb> --json` is not pure JSON on stdout**: npm prints its script banner first, so piping into a JSON parser fails on line 2. Read the `--out` file (or run `npx tsx src/cli/index.ts` directly). `scratch/shoot-file.ts <file.html> <prefix>` shoots a local HTML file at 1440×900 and 390×844 on headless Chrome, lock-free; the eyes path for a page the app cannot serve locally.
>
> **Pass `--url`, never a positional URL.** `extract "https://x"` silently drops the argument:
> it navigates nowhere and runs the X adapter against `about:blank`, returning `ok:true` /
> `status:"empty"` — indistinguishable from a page that genuinely had nothing. `--url` works
> correctly and follows redirects (verified through a `t.co` hop). Source and bundle behave the
> same, so this is arg handling, not the build. Open:
>.

**The highest-value non-X use of `extract`.** When a site's data sits behind a
JS-rendered SPA, a plain fetch (or `WebFetch`) returns the app shell and the obvious
conclusion — "no public API, blocked" — is usually wrong. The page still has to fetch
its own data. **Rung 2 buffers those responses before `goto`**, so one `extract` hands
you both the payload *and* the real endpoint contract.

```bash
npm run cli -- extract --url "<spa page that renders the data>" --out out.json --json
# then read payload.app_state.responses[] -> {url, data}
```

Live 2026-07-19 (17lands): the endpoint every public write-up names,
`api.17lands.com/card_data?...&format=..`, returns the SPA shell — **wrong host, wrong
path, wrong param**. Rung 2 revealed the real one in one shot:
`www.17lands.com/api/card_data?expansion=..&event_type=..&time_period=..`. Envelope
came back `content_class: spa_app_data`, `rung: 2`, `source: network:6-responses`.

Reflex: before concluding a source is inaccessible, run the ladder against the page a
human would look at. Inspect `responses[]` by `{url, type, len}` — **never dump the
payload** (these run to megabytes and will blow up a context window).

### The inverse failure: rung 2 WINS ON FURNITURE when the page has no data API

The same arbitration that makes the recipe above work — *first complete payload wins* —
misfires on a page whose content is **prose in the DOM, with no data endpoint at all**.
Rung 2 buffers whatever XHR the page happens to make, and a modern marketing/blog page
always makes some. It declares a complete payload, wins, and **rung 3 (readability →
markdown) never runs.**

Measured 2026-07-30 on `anthropic.com/news/…` (Next.js). `extract` returned `ok:true`,
`status:"ok"`, `content_class: spa_app_data`, `rung:2`, `source: network:3-responses`,
`warnings: []` — 82 KB of payload containing **zero words of the article**:

| captured "response" | bytes |
|---|---|
| `/api/country` (geo lookup) | 16 |
| HubSpot newsletter-signup form JSON | 13,553 |
| CDP/analytics project settings blob | 69,301 |

**This is the silent-zeros defect in the extraction ladder** — the same shape the X
collector notes catalog, one layer over. A furniture-only win is indistinguishable from
a real one at the envelope level: ok-first, no warning, big payload. An agent that
summarizes rather than reads reports "extracted the article" having extracted a signup
form. It is also a **context hazard for the opposite reason to 17lands** — not merely
large, but large *and* worthless.

- **The tell is `content_class`, and it is free.** Asked for an article and got
  `spa_app_data`? The ladder mis-arbitrated. Prose targets should land `article`.
  Check the class before you read the payload, not after.
- **For prose, reach for `snapshot`, not `extract`.** `snapshot <url> --out f.json` →
  read `payload.text` (rung 4, `snapshot:dom+text`). Same page, 22,987 chars of clean
  article text, one call. Read `payload.text` from the file — the raw envelope carries
  `dom_html` and will flood a context window.
- **A bot-challenge page is the third costume of the same defect: `ok:true` on a wall.**
  Measured 2026-09-03 on `talosintelligence.com/reputation_center/lookup?search=…` — a
  fresh `--account` profile got Cloudflare's interstitial and the envelope read
  `ok:true`, `content_class: page_snapshot`, `rung: 4`, `warnings: []`, a real
  `content_hash`, **`domBytes: 28779` and `textBytes: 269`**. Nothing in the envelope
  says "you were refused". An agent reporting from the status field alone would say the
  lookup returned nothing, which reads as *the domain is uncategorised* — a fabricated
  finding, from a page that never answered. **The tells are free and both are in the
  summary line: `title` (`Just a moment...`, `Attention Required!`, `Verifying you are
  human`) and a `textBytes` in the hundreds against a `domBytes` in the tens of
  thousands.** Check them before reading `payload.text`. Plain `WebFetch` on the same
  host returns 403, so a fetch failure and a rendered challenge are the same wall wearing
  two faces; neither is evidence about the target. **Anti-bot-fronted reputation and
  categorisation services (Talos, most filter vendors) are human-only checks — hand the
  URL to a person rather than spending calls proving the wall is still there.** The same wall fronts Florida's corporate register (`search.sunbiz.org`: 403, `Just a moment...`, 2026-10-09); the operator's own Chrome, driven through the Claude-in-Chrome tools in a new tab, passes it and reads the record, so use that before handing a URL back.
  `ftc.gov` walls headless Chrome differently: `ok:true`, rung 4, ~360 `textBytes` reading *"The request resembles an abusive automated request"* (2026-10-23); plain fetch there is a 403, and so is the RFI PDF on `downloads.regulations.gov`. Use search snippets, or the operator's own Chrome, instead.
- **X's own legal pages are reachable; X posts are not, by plain fetch.** A web `read` of `x.com/en/tos` returns a refusal stub, but `snapshot https://x.com/en/tos --account public` returns the full Terms (62 KB text, 2026-10-23), as does `legal.x.com/purchaser-terms`. `help.x.com` pages answer a plain fetch through their `.md` variants. Use a non-`default` account so the X profile lock stays free.
- **A static page's data can sit in an inline JSON script that no rung reads.** Measured
  2026-10-08 on a single-file gallery page: the whole 533-record catalog was
  `<script id="data">[…]</script>`, which is neither JSON-LD nor a window global, and the page makes
  no XHR. `extract` landed `article` / rung 3 with only the 20 rendered cards, `ok:true` and no
  warning. The data is in `snapshot`'s `payload.dom_html`: list the inline scripts by size and
  `JSON.parse` the large one. When a page's visible count (its title said 533) exceeds what the
  envelope holds, look for a JSON island before concluding the page paginates server-side.
- **Do not "fix" this by demoting rung 2.** It is right far more often than it is
  wrong, and the recipe above is the platform's highest-value non-X capability. The
  defect is that a *win* is not distinguishable from a *furniture win* — a candidate
  fix is a completeness heuristic that refuses to call a rung-2 payload complete when
  no captured response exceeds a prose threshold, or an `--expect article` flag that
  makes the caller's intent legible to the arbiter. Not built; a real gap.

## DATA-USE DISCIPLINE — read the payload's own terms before building on it

An extraction platform that ignores in-band licensing is a liability, and the terms are
often *inside the response*, not only on a ToS page nobody fetches.

Same 17lands run: the captured payload carried its own notice — *"This data is only for
use on 17Lands.com. The only data permitted for outside use (public or private) is
available at 17lands.com/public_datasets."* Note **"(public or private)"**: it excludes
personal use explicitly, so "it's just for me / it never leaves the tree" does not
reach it. The extracted copy was discarded and the build repointed.

Standing rules:
1. **Grep the payload for `copyright` / `notes` / `terms` / `license` before use.**
   Successful extraction is a capability answer, not a permission answer.
2. **A refusal to use one surface is not a dead end** — it is a prompt to look for the
   sanctioned one. Here the permitted path (`17lands-public.s3.amazonaws.com`,
   CC-BY 4.0) turned out to be a strict *superset*: raw draft/game/replay records
   rather than the aggregate the restricted endpoint served.
3. Own-property work is governed by `harden`'s registry + firewall; **third-party
   reads are governed by the payload's terms**. Different guard, same doctrine.

## X STATUS → ADMIN BLOG WORKFLOW

Canonical path for "pull this X status into an admin-only amore.build post":

```bash
cd projects/iron-rod
# 1. capture the conversation (Chrome; serialize)
npm run cli -- thread "https://x.com/<user>/status/<id>" --json
# 2. push store → amore.build capture (no Chrome)
npm run cli -- upload --type tweets --json
# 3. archive the focal id AND its thread context (MCP or POST /api/capture/archive?id=…)
#    so <Thread>/<Tweet> embeds survive staging prune
# 4. blog post with <Thread id="<id>" /> or <Tweet id="<id>" /> in markdown; adminOnly: true
```

`get --thread <id>` is the offline inspect (store only). Quote targets ride `quotedTweet` on upload and render as nested cards. **Do not parallel-launch `extract`/`thread`.** Prefer `thread` for conversation chains; plain `extract` is the single-status / non-X ladder path. After MCP `blog_create`, **re-list/get before trusting the success ack** — 2026-07-08 smoke saw a `success:true` that never appeared in `blog_list`/`blog_get` until a direct `POST /api/blog` with the same bearer wrote the post.


## Architecture (one driver core, one primitive, one envelope)

- **`src/contract/`** — the FROZEN type surface every module binds to (cli envelope + exit codes, artifact envelope, event bus, store, driver, RequestController, keystore). Change a contract deliberately; everything imports from here. The X-adapter surface (`src/x/contract.ts`) is a second frozen contract.
- **`src/core/`** — `DriverCore`: per-OS-user `launchPersistentContext(profiles/<account>/users/<osUser>, {channel:'chrome', headless:!headed})` under a SingletonLock arbiter (`state/locks/<account>.lock`); reseeds X auth from `state/x-auth.json` when the jar lacks `auth_token`/`ct0`. patchright baseline ⇒ `navigator.webdriver:false`.
- **`src/request/`** — `RequestController`, the six-atom primitive (route / capture / newContext / rawRequest / throttle / injectHeaders) both the extraction and hardening ladders stand on. `throttle` uses `route.fallback()` (composes with other route handlers); `newContext` needs a non-persistent Browser (high-volume public regime).
- **`src/store/`** — `CaptureStore` over better-sqlite3 (`state/captures.db`), dedup `ON CONFLICT DO NOTHING`, **canonical chatId** from `/i/chat/([^/?#]+)` (killed the "largest chat wins" heuristic). **`tweets.created_at` stores X's raw format verbatim** — `Fri Apr 03 23:59:11 +0000 2026`, weekday-first and year-LAST — so **every SQL date operation on it silently returns garbage**: `substr(created_at,1,4)` yields the weekday (`Fri`, `Mon`, …) not the year, and `min()`/`max()`/`ORDER BY`/`BETWEEN` sort lexicographically, which is astronomically wrong (live 2026-07-26: a range query reported `Apr 2026 → Sep 2023`, reversed and meaningless, and a "per-year" histogram came back as a day-of-week histogram — both *plausible-looking*, which is what makes it dangerous). **Parse in the client** (`Date.parse(created_at)` handles this format natively) and bucket there, or add a derived ISO column before doing time analysis. Assert the parse: count `isNaN` results and report them rather than dropping silently. **`captured_at` is the same trap wearing the other costume**: it stores ISO-8601 with `T`/`Z` (`2026-07-07T15:29:46.283Z`) while sqlite's `datetime('now')` returns space-separated (`2026-07-27 03:48:35`), so `captured_at > datetime('now','-3 minutes')` compares `'T'` (0x54) against `' '` (0x20) and returns **true for every row captured today**, at any hour. Same day 2026-07-26, it reported 6,823 rows "captured in the last 3 minutes" out of 7,087 total — a number just plausible enough to quote. **Neither timestamp column in this store is SQL-comparable; both must be parsed client-side.** Treat that as schema-wide, not per-column. **And `conversation_id` is NOT a column** — the columns are `id, author_id, author_handle, text, created_at, metrics_json, media_json, reply_to, quote_of, raw_json, captured_at`. The adapter *emits* `conversation_id` on the `social_thread` payload and this skill references it elsewhere, which makes `WHERE conversation_id = ?` the natural first query and a guaranteed `SqliteError: no such column`. Query a conversation by **`reply_to` / `quote_of`** against the root id; the value is recoverable per-row from `raw_json` (`conversation_id_str`) if you truly need it. **Reading a captured thread back is a different shape from capturing it** — the payload's field set is not the store's.

**`thread` returns X's ENGAGEMENT-RANKED replies, not a complete or random draw** — so it is a fine *reception* sampler and a bad *distribution* sampler. Live 2026-07-30: `thread` on a post with 446 replies + 527 quotes captured **37**, top-liked first. That is the right sample for "what does a scroller see" and the wrong one for "what fraction of people think X" — and replies to a brand account are hostile-selected besides, so the quiet-agreement cohort is absent by construction. Same doctrine as the scroll-vs-search division above: **state which population a captured slice can speak for, or the count silently becomes a percentage it never earned.** **A root permalink is not the whole conversation:** `thread` on the conversation root can miss a two-hop leaf, and `get --thread` is **direct-replies-only**. Hit the **leaf** permalink to recover the chain. Lived 2026-08-29 (`do-not-redeem-saar`): the plight-root dump missed *Too late, already did*; the vincit leaf permalink recovered `reply_to` two hops down. **Windows PowerShell `>` / `1>` recodes `--json` UTF-8 through the console OEM page** and mojibakes emoji in the artifact (`≡ƒÿö` for 😔✋). Verbs with `--out` write bytes; `thread` has no `--out` — inspect via `get --json` in a UTF-8 host, or Node, not a redirected dump as SoR for non-ASCII.
- **`src/keystore/`** — `Keystore`: SOPS+age decrypt at runtime (`sops --decrypt secrets/keystore.yaml`), no plaintext fallback. Holds the amore.build token; the X session is NOT here (it's the browser profile).
- **`src/daemon/`** — optional warm daemon (`node:http` on 127.0.0.1, `state/daemon.json`), idle-self-evicts. Endpoints `/health`, `/status`, `/events` (**NDJSON** stream — the CLI `--follow` and the future TUI subscribe). The CLI auto-detects: daemon reachable → dispatch; absent → embed one-shot.
- **`src/x/`** — the X `SiteAdapter` (adapter #1): `acquire/` (network-capture primary + Fiber fallback + DM scroll-back) → `parse/` (XRaw → store rows + `social_thread` payload) → `adapter.ts` (orchestrates the acquire chain, emits a broken-status diagnostic instead of a silent `[]`). `site-adapter.ts` wraps it onto the generic `SiteAdapter` seam (zero behavior change). **`parent/`** is the bulk reply-parent recovery surface the `parents` verb drives — `contract.ts` (the outcome domain + terminality), `tells.ts` (a second passive GraphQL tap + the PURE `classifyOutcome`, mapping X's own error codes / `TweetTombstone` / `TweetUnavailable` onto `ok|deleted|not_found|suspended|protected|rate_limited|network|unknown`), `auth-wall.ts` (the PURE post-nav `detectAuthWall`), `queue.ts` (file parse + the synchronous, therefore atomic, `ClaimQueue`), `walk.ts` (the Chrome-free, SQLite-free worker engine — all deps injected, so claim-atomicity and both halt paths are unit-tested over stubs with zero live traffic), `fetch.ts` (the live fetch, THROUGH the adapter), `early-exit.ts` (the dead-page cap — a PURE `detectTerminalDeadTell` plus a deps-injected probe wired into `AcquireOpts.earlyStop`; positive-evidence-only, guarded on nothing-rendered + X-has-answered + a consecutive-confirmation window, so absence can never trigger it and anything ambiguous falls through to the full-budget path), `block-ops.ts` (the non-payload GraphQL blocklist — a PURE `decideBlock` + an op census + a `RequestController.route` handler that `fallback()`s everything it does not block; the default set is A/B-cleared and the census names any configured op the page never requested), `ledger.ts` (the append-only JSONL), `probe.ts` (the PURE `readAccessVerdict` + a cold-context `probeAccess` — the clear/throttled/auth_lost discriminator, promoted out of `scratch/auth-verdict.ts` on its second consumer), `campaign.ts` (the PURE multi-leg supervisor: rate ladder, downshift sizing, halt classification, state fold — `scripts/parents-campaign.ts` is its live shell and holds nothing worth testing). The adapter answers *"did anything parse?"*; the ledger needs *"why not?"* — `tells` is the difference, laid alongside the adapter and never in place of it. **The ledger is the one artifact here not rebuildable from immutable inputs** — `npm run backup:ledger` snapshots it plus a `parent_attempts` dump out of the gitignored runtime dirs, then refreshes `<dest>/current/` from that snapshot (written last, so a part-way failure never overwrites a good `current/`). **archive/parent-ledger/current/ (originating house) is TRACKED in opus as of the operator ruling 2026-08-10** — that, not `--dest`, is what now covers disk failure; only `current/` is tracked because the ledger is append-only, so every timestamped snapshot is a superset of its predecessors and tracking all of them commits ~19 MB of near-duplicate per run against a git that is already the version store.
- **`src/extract/`** — the GENERIC extraction ladder (Phase 2, zero-per-site): `rungs/` (1 embedded structured-data: JSON-LD/OG/microdata + app-state via CDP → 2 network-capture: JSON/GraphQL the engine buffers before goto → 3 readability→markdown: `@mozilla/readability`+jsdom+turndown over `page.content()` → 4 rendered-text floor → 5 llm scaffold, **off the default path**), `classify` (content-class detection), `hash` (canonical-JSON `content_hash`), `engine` (arbitrates a matching `SiteAdapter` vs the ladder; **first *complete* payload wins, else the lowest-rung — highest-fidelity — partial**; the text floor is a non-authoritative partial; the generic path owns navigation + the response tap; adapters own their own nav — X navigates internally; merges rung-1 OG/JSON-LD signals into the winning article), `registry` (integrator-owned: X adapter + rungs 1-4; llm excluded). Every rung + adapter emits the uniform `ArtifactEnvelope` (`src/contract/envelope.ts`) with a typed payload per content_class (`src/contract/payloads.ts`: article/tabular/product/media/page_snapshot/structured-data/social_thread). The `SiteAdapter` seam is `src/contract/adapter.ts`.
- **`src/harden/`** — the OWN-SITE HARDENING surface (Phase 3), a new *consumer* of the committed spine (driver core + RequestController + envelope), NOT new spine: `registry.ts` (owned-property registry — auto-fed from the deploy tool's `config.json` + per-project `servers.json` + a built-in amore.build entry + a `state/harden-registry.json` hand-additions file, merged LIVE; `resolve()` returns a `NeedsConfirm` on an off-registry miss — a confirm, never a refusal), `scope.ts` (the per-run **origin firewall** — `context.route('**')` scope-limiter that aborts any request outside the run's declared origins so a run can't drift off-scope; `planRun` dry-run preview reporting the *clamped* run tier not the ceiling; `gentlePacing`), `src/harden/audit/checks.ts` (eleven pure `PassiveCheck`s — CSP/HSTS/nosniff/cookie-flags/cache-control/CORS-reflection/TLS-floor/version-disclosure/referrer-policy/permissions-policy/content-secrets, confirmed 2026-07-08, recounted 2026-10-23; recount if a check is added or removed — each emits BOTH a pass and a fail/warn, `baseline_key = check_id`), `src/harden/audit/baseline.ts` (`driftFindings` — live findings vs a declared `security_baseline[]`, modeled the way the deploy tool models health; `declareBaseline` — the inverse turn: a run's findings into `expect:'pass'` entries for the controls that held, open findings left undeclared so the baseline never pins evidence that would drift on every cert renewal), `src/harden/secrets.ts` (the credential scanner: high-precision patterns — AWS/GitHub/Google/Stripe/Slack/SendGrid/private-key/JWT/db-connection — plus one entropy-gated generic assignment with a placeholder blocklist; previews mask to first-6 + last-4, never the whole secret), `src/harden/recon.ts` (the surface map: a PURE BFS crawl loop over an injected fetch — pages, forms + fields, auth walls, off-scope filtering, truncation flag — feeding IDOR probe configs), `idor/index.ts` (broken-access-control: two own-account `AccessSession`s, horizontal + vertical probes, assert-and-remediate — never weaponizes; three trustworthiness guards, 2026-10-23: a positive control — the owner/admin session must first read the object, so a URL that 404s for everyone reads as a skipped `idor.control` finding, never as PASS; an admin-aware horizontal downgrade — an admin reading another user's object is an info-pass, not a critical; and a structural off-scope guard — `runAccessProbes(..., { allowedOrigins })` reports a probe URL outside the run's declared origins as `idor.scope` and never fires it, because a context's `APIRequestContext` bypasses the origin firewall), `findings.ts` (`buildReport` + `renderReportMarkdown`, house org pattern, origin column). The frozen contract is `src/contract/harden.ts` (`PassiveObservation.body?` added 2026-10-23: capped text body, text-like content only, for `content.secrets`).
- **`src/cli/`** — ok-first `--json` envelope (`ok` first key, siblings spread, no nested `data`), ratified exit codes (0 clean · 1 actionable · 2 infra · 64 usage · 69 external · 70 internal · 124 timeout). `dispatch(registry, argv)` is the entry; verbs export a `VerbDef`.

## Verbs

| Verb | Does |
|---|---|
| `status` | daemon state + profiles + capture counts |
| `login [account]` | headed Chrome → **X.com login only** → Enter → session seeded on disk (default `default`) |
| `serve [--idle <min>]` | optional warm daemon (event bus); blocks until SIGINT / idle-evict |
| `navigate <url> [--wait <sel>]` | drive the profile to a page |
| `extract [--url] [--out]` | **routes**: X target → X SiteAdapter → capture store (broken-status exit 1 preserved); any other URL → the generic fidelity ladder → a typed `ArtifactEnvelope` (`--out` writes the JSON; `empty` exits 1) |
| `snapshot <url> [--screenshot <f>][--pdf <f>][--out]` | whole-page capture → `page_snapshot` artifact (dom + text + redirect chain; guarded screenshot/pdf — pdf needs headless). **URL is positional** — `--url` is ignored and the verb errors `snapshot needs a <url>` (the inverse of `extract`, which drops a positional URL) |
| `thread <url> [--max-nav N]` | follow a conversation via the reply chain → store. Hit the **leaf** permalink for a deep reply chain; root + `get --thread` will miss it. No `--out` — do not PowerShell-redirect `--json` (OEM recode). Its `--json` stdout is the envelope on line 1 **then a human summary line**: parse line 1, not the whole stream. Long-form posts: read `raw_json` → `note_tweet.note_tweet_results.result.text` before blaming the parser for garbled spans (2026-10-01: the gaps were in X's own copy); X autolinks bare filenames (`manifest.py` → t.co), recover them from `entity_set.urls[].display_url` |
| `crawl <url> [--mode][--limit][--follow]` | profile scroll-crawl; `--follow` streams NDJSON progress |
| `parents --queue <f> [--workers N][--limit N][--preview]` | **parallel reply-parent recovery walk** — N lock-free `storageState` contexts over an atomic claim queue; every attempt writes an outcome+reason to an append-only JSONL ledger; halts ALL workers on the post-nav auth wall or a consecutive-fetch-failure burst. `--preview` reports the plan without launching Chrome. Refuses `--workers > 6`. Flags: `--pace` `--halt-burst` `--halt-burst-any` `--outcomes` `--db` `--post-limit` `--no-scroll` `--recycle` `--rate` `--dead-page-budget-ms` `--no-dead-page-cap` `--block-op` (repeatable) `--block-ops` `--no-block-ops` `--block-mode`. **`--pace` is the rate knob and the cap made it load-bearing** — mean added delay is `1.5 × pace`, so pace ≈ `(3600·N/target_per_hr − mean_fetch_s)·1000/1.5`. **Round trip** (ephemerides owns the corpus; iron-rod is transit only): `queue.ts --export` → `parents` → `merge-store.ts` (recovered posts) → `absorb-outcomes.ts` (the attempts) → `queue.ts` (re-tier) |
| `get [--user][--search][--thread][--limit]` | read the capture store (no Chrome) |
| `dm <url> [--max][--since Nh][--dir][--follow]` | DM/group-chat scroll-back, canonical chatId; `dm get [chatId]` reads |
| `eval <url> --script <js>\|-f <file> [--isolated]` | arbitrary JS; MAIN-world via CDP by default. **Use `-f <file>` for anything with quotes** — an inline `--script` passed through PowerShell arrives with mangled escapes and the page reports `SyntaxError: Invalid or unexpected token`, which reads as an eval defect and is not one (2026-09-17). A public site needs its own `--account <name>` so the X profile lock is never taken; Wikipedia pages carry ABSOLUTE hrefs, so match `/wiki/` with `new URL(href, location.href).pathname`, not a `^="/wiki/"` prefix. Live loop exhibit: `scripts/typesafe-bench/wikirace.ts` (~3.2 s per hop, browser-bound) |
| `upload [--type tweets\|gc\|all][--chat][--preview]` | push captures to amore.build (keystore token) |
| `clear [--tweets][--gc][--all]` | scoped store clear |
| `harden registry [list]` | print the auto-fed owned-property registry (no Chrome) |
| `harden audit <target> [--env <name>] [--all] [--go]` | passive posture audit + `security_baseline[]` drift → findings report. **Lock-free own browser context** (2026-10-23): the audit reads our sites, needs no X session, and never contends the profile a capture run holds — verified by auditing while a DM recovery cycle held the lock. `--all` sweeps every registered property at its default env (one browser, fresh context per target, gentle pacing on production, per-target reports + totals; envs marked `audit: false` are skipped and named in the payload — for properties that are not HTTP-auditable at all). **Dry-run by default**; `--go` runs it (origin firewall on, gentle pacing on prod). Off-registry → confirm, `--confirm` to proceed |
| `harden idor <target> --env test [--go]` | broken-access-control (two own accounts, two contexts). §7.3 clamp: a passive/prod ceiling → refuse-with-guidance. Needs two seeded test-account sessions + a config. Dry-run lists the probe URLs; each URL costs a positive-control read plus the replay. ownerMarkers match through HTML/JSON encoding (`normalizeProbeBody`) but stay case-sensitive — choose one unique to the account's own data |
| `harden ports <target> [--env <name>] [--ports <list>] [--go]` | TCP service state on the host a registered target resolves to — the declared IT+OT set (22, 80, 443, 3389, 502 Modbus, 2404 IEC 60870-5-104, 20000 DNP3, 44818 EtherNet/IP, 47808 BACnet) or `--ports`. Pure Node `net`, no Chrome; a declared set, never a range; `closed` (refused) and `filtered` (no answer) stay distinct — a dead service and a firewall drop read differently |
| `harden cves <target> [--env <name>] [--go]` | vulnerability intelligence: a fresh audit's `header.version-disclosure` fingerprints matched against OSV advisories — "nginx/1.18.0 disclosed" becomes the CVEs that version carries. Egress is product + version only (operator ruling 2026-10-23; no hostnames or identifiers leave the machine). **Craft: only Debian's OSV mirror indexes bare upstream versions** — Ubuntu/nginx @ 1.18.0 answers 0 (its ranges are distro-format like 1.18.0-6ubuntu14) while Debian answers 48, so the query always goes to Debian and the distro hint stays evidence. Debian records often lack CVSS scores, so severity defaults medium — the advisory IDs are the intelligence. Unmapped products stay visible as warns, never dropped |
| `harden authsession <target> --env test [--go] [--config\|--fixture <path>]` | the auth-session class (2026-10-23): fixation (login must rotate the session token — a planted token surviving authentication is a critical), logout invalidation (the session must die server-side — a cookie that still works is high), timeout (the session must expire — the check sleeps past the app's declared TTL, medium). ONE fresh anonymous context performs the login flow itself — no seeded accounts needed; the flow config (`anonymousUrl`/`loginUrl`/`logoutUrl`/`protectedUrl`/`sessionTtlMs`) mirrors the committed `qa/fixtures/harden/authsession-lab.json`. §7.3 clamp as IDOR |
| `harden input <target> --env test [--go] [--config\|--fixture <path>]` | the tier-3 canary (2026-10-23, the last contracted class): submit ONE benign marker (inert HTML — `CANARY_<b>bold</b>&"`, no script, executes nothing even reflected raw) into a reflecting input and classify the response — encoded (pass), raw (high fail: the surface is XSS-susceptible), absent (warn: nothing reflected, the check cannot certify). One GET through a fresh anonymous context; the config is `reflectUrl` with `{marker}` (committed `qa/fixtures/harden/input-lab.json`). §7.3 tier 3: the env's `authority_default` must be `active-input` (the lab's is). **Every `CheckClass` is now shipped**: security-header (11 passive checks), access-control (IDOR), auth-session, input-handling |
| `harden baseline <target> [--env <name>] [--go]` | run a fresh passive audit and declare the controls that hold as the target's `security_baseline[]` (complete entry into the hand-additions registry, only the baseline changed); open findings stay undeclared — an open finding is not a control that must hold. Every later audit drifts against it |
| `harden recon <target> [--env <name>] [--session <path>] [--limit N] [--go]` | bounded BFS surface map inside the origins (read-only GETs, own lock-free context, origin firewall on): pages + titles, forms with their fields, auth walls (401/403). `--session` authenticates via storageState (IDOR's machinery). Output feeds `harden idor` probe configs — object refs and privileged routes are what it finds |
| `secrets <path> [...] [--text "..."]` | top-level verb: scan files/directories (text-like, ≤1 MiB each) or a literal for exposed credentials on the shared scanner behind `content.secrets`; masked previews only; exits actionable on a match |

**`upload` → amore.build**: sends the structured `Tweet`/`Person` shape from `src/shared/types.ts` (the importer's contract — `user.profileImageUrl` → stored `avatarUrl`; `inReplyToTweet` is how the site builds thread trees; skeleton stubs with no text+author are filtered). **`merge:true` does NOT backfill existing records** — fidelity (avatar, linkage) lands only on FRESH inserts (re-upload after delete, or new captures). **Delete-then-reupload backfill must verify the delete landed** (`capture_get` → 404) before uploading: the site's blob store is read-modify-write, and an upload fired right after a delete can read a stale blob still containing the old record — merge then silently keeps it (bit 2026-07-07 twice; blob reads are eventually-consistent ~15-60s after a write, and un-busted probe URLs hit the edge cache — poll cache-busted). **Quote linkage (shipped 2026-07-07)**: `upload` sends `quotedTweetId` (from local `quote_of`) plus an embedded `quotedTweet` (from raw `quoted_status_result` — the fallback for a quote target not in the local store; the importer dedups by id) on the Tweet shape; the importer stores `quotedId` and renders an embedded quote card. `quotedFromRaw` maps the nested raw tweet with the same defensive paths as `rowToTweet` (core.* first, `note_tweet` long-form text, `core…avatar.image_url`, media via `mapRawMedia`). Real-data-verified on the wire; the live upload→render round-trip is the remaining gate. **Media is verified correct end-to-end** (2026-07-07): extraction → `media_json` (full pbs.twimg.com URLs + dimensions) → upload `photo→imageUrl`/`video→videoUrl` + variants; when embeds show missing media, suspect the SITE's export/render first — the one media outage to date was a site-side export drop, not this pipeline. `--preview` dry-runs offline.

## Own-site hardening (`harden` namespace)

The own-site-hardening surface: a "verify my own deployed sites behave correctly" checklist runner, pointed only at infrastructure we own. It rides the SAME driver core + RequestController + envelope — a second verb namespace on top, not new spine.

- **The `harden` name is deliberate — extend it, don't re-coin.** The namespace is `harden` throughout (CLI verb, `src/harden/`, `src/contract/harden.ts`, `HARDEN_STATE_DIR` → `state/harden/`, the `harden-probe.invalid` CORS marker) because the platform's own vocabulary for this surface is *own-site hardening*. An earlier, more evocative name for the same surface caused involuntary model-tier downgrades on routine reads — a `package.json` description was enough — and was renamed out 2026-07-28. **New checks, sub-verbs, types, and state paths inherit `harden`**; the failure mode last time was neutralizing one artifact while the naming convention stayed live, which re-minted the register within hours. Category + full exhibit:.
- **Doctrine: trust intent, engineer against accidents.** The registry/dry-run/firewall guard typos, wrong-env, and DoS-your-own-prod — never the operator's authority. Off-registry is a **confirm (`--confirm`), never a refusal**; every default is one flag from override.
- **Blast-radius surface (the real safety, not ownership-policing):** dry-run-first (`--go` commits, §7.6 ON); the per-run **origin firewall** (`context.route('**')` aborts any request outside the run's declared origins — a run can't drift off-scope mid-crawl, the capability only the Playwright re-platform gives); gentle pacing on `is_production` targets. The firewall is installed BEFORE `throttle` so both pacing and scope enforcement fire (throttle's route `fallback()`s into the firewall's).
- **Authority tiers (§7.3 conservative):** deployed/prod defaults `passive`-only; `active-auth` (IDOR) needs a named non-production env (`--env test`). A production control system's registry entry is hardcoded `is_production`. A clamp is **refuse-with-guidance**, never a crash.
- **The first harden-driven remediation shipped 2026-10-23** (a target's CSP, medium → pass, verified by re-audit): the audit's finding → repo nginx config → deploy. **The trap it exposed: a green deploy can silently skip host config** — `deploy.sh` never invoked `scripts/sync-nginx.sh` though the conf header claimed it did, so the CSP shipped to the repo but not the host; `nginx -T` (files, not runtime) proved the absence. Verify host-side changes by their effect on the served surface (re-audit), never by the deploy's exit code. A fleet sweep the same day found several registry entries that are not HTTP-auditable from the workstation and error on gather (marked `audit: false`).
- **Passive audit is content-verified** against amore.build (2026-07-07): real headers → CSP-absent FAIL + remediation, HSTS/nosniff/TLS-1.3 pass, CORS-`*`-no-creds a low WARN. Reports write to `state/harden/<id>-<env>-<ts>.md` (gitignored). The CORS probe uses an `Origin: https://harden-probe.invalid` marker (RFC 6761 — never resolves).
- **Baseline drift is live (2026-10-23):** `harden baseline <target> --env <env> --go` runs a fresh passive audit and declares the holding controls into the hand-additions registry (6 controls declared on the first target, 4 open findings left undeclared, and the next audit emitted 6 `baseline.drift.*` findings, all holding). **Live IDOR is exercised (2026-10-23):** the committed lab (`qa/fixtures/harden/` — start with its `start.sh`, a cookie-role app on `127.0.0.1:18084` with two storageState sessions and a matching `idor-lab.json`) is the standing way to exercise `withIdorSessions` end to end — `harden idor harden-lab --env test --go` runs the two sessions, the positive controls and both probe kinds against an app whose authorization is correct, so the findings read pass. Against a real target, two seeded own test accounts and a `state/harden/idor-<id>.json` config remain the operator-supplied inputs.

## Dev loop

```bash
cd projects/iron-rod
npm run cli -- status --json      # run a verb via tsx (no build)
npm test                          # node:test across src/**/*.test.ts
npm run typecheck                 # tsc --noEmit
npm run build:bin                 # esbuild → dist/iron-rod.mjs (Chrome + native deps out-of-band)
```

Conventions: ESM, extensionless relative imports, TypeScript strict, no org-system refs in source. Secrets only as SOPS-encrypted `secrets/keystore.yaml` (+ committable `.example.yaml`); `.sops.yaml` → workstation age recipient (Windows-primary). Runtime dirs `profiles/`, `state/`, `*.db` are gitignored; the whole `projects/iron-rod` tree is gitignored by opus (independent working copy). Real-X unit smokes that must not take the account SingletonLock still use a lock-free `chromium.launch() → newContext({storageState:'state/x-auth.json'})` context; production verbs go through the per-OS-user profile + portable-auth reseed path. **Ad-hoc scripts run under `npx tsx` from `projects/iron-rod` (so `../../iron-rod/src/core/index.ts` resolves): esbuild's `keepNames` injects a `__name` helper into any function it serializes for `page.evaluate`, which throws `ReferenceError: __name is not defined` in-page — pass the in-page code as a string (`page.evaluate(`(() => { … })()`)`) and interpolate values with `JSON.stringify`. Exhibit: `projects/slopcannon/scripts/probe-project-in-studio.ts` (opens a hosted project in the signed-in profile headless and records the studio's request log).**

## Phase roadmap (design §6 — live phase + status lives in current-state + the task)

spine + keystore + chatId ✓ → X-capture parity + retire old MCP/bridge/MV3 ✓ → general extraction ladder + envelope ✓ → own-site hardening (registry + origin firewall + passive audit + IDOR) ✓ → access-resilience rungs as-needed (Phase 4, demand-driven) → cross-device + first-class TUI. **Phases 0–3 SHIPPED; the live `harden` state lives in current-state + the task.**

*Companions:* [[knowledge/architecture/patterns/skill-authoring-disciplines]] (this skill follows it) · [[skill://opentui]] (the first-class TUI phase) · the platform design + task linked above.
