# Verify a command runs where and how you think — cwd persists, pipes hide exit codes

One root: **a command can run in the wrong directory or report the wrong status and still look like it
succeeded.** Both failure modes produce a false green that then licenses a commit, a push, or a deploy.

## 1. cwd persists across Bash calls — pin it explicitly

*Why:* intending to commit a standalone repo nested inside the house tree, I ran `git add -A && git
commit && git push` after an earlier diagnostic had `cd`'d back to the house root; the sweep ran against
the house repo and pushed.

**Rule:** any repo-wide git operation (`add -A`, `commit`, `push`, `reset`) starts with an explicit
absolute `cd /path/to/repo &&` **in the same command** — never rely on cwd persisted from prior calls.
Nested standalone repos inside a monorepo make wrong-cwd sweeps a standing hazard. Prefer `git -C
/abs/path` for mutating ops so the target is pinned regardless of cwd.

- **An UNVERSIONED dir makes git fall through to the PARENT repo, and `cd` in a prior call does NOT
  protect you.** *Why:* a nested project with no `.git` plus `add -A && commit` swept 50 untracked paths
  into a wrong-message commit in the parent. Two teeth: (a) some harness configurations RESET cwd between
  calls — "persists" is environment-dependent, so the same-command `cd` is the only safe form either way;
  (b) even a correct cwd is unsafe if the dir is not a repo — git walks UP. Guard: `cd /abs/path && git
  rev-parse --show-toplevel`, proceed only if it prints the repo you mean.
- **`git -C` pins GIT ONLY.** A non-git verb in the same pipeline runs in the shell's cwd, and the pin
  manufactures false confidence. *Why:* `git -C $D ls-files -z | xargs -0 rm -f` deleted 27 files of the
  *shell's* repo (relative paths from the pinned tree, resolved by `rm` against the shell's tree); the
  pinned `checkout` then restored the other tree and the recipe "succeeded". Every git verb was pinned —
  that is what made it invisible.
  - **A `-C`/`--git-dir` pin does not travel to `xargs`, `rm`, `cp`, `mv`, `tar`, `python`, or any other
    consumer of git's output.**
  - Safe forms: a subshell that agrees (`( cd "$D" && … )`), absolutize (`xargs -0 -I{} rm -f "$D/{}"`),
    or remove the need for `rm` — **`git add --renormalize .`** is the one-verb answer for line-ending
    renormalization and removes nothing.
  - **Never let `rm -f` consume a path list you did not absolutize.** `-f` is the silence: without it
    thousands of errors would have exposed the bug instantly.
- **A `;` inside a `&&` chain destroys the guard.** *Why:* `cd X && mv A B && … ; git remote set-url
  origin <url>` — the `mv` failed, the chain stopped, and the `;` statement still ran in the parent repo,
  repointing its origin. **Never mix `;` into a guarded `&&` chain.** One failure semantics per command.
- **The rule covers ALL repo-scoped commands, and background tasks run in their own shell.** A `tsc
  --noEmit && bun test` gate run from the wrong root printed tsc's help (no tsconfig) and "exit 0".
  **Gates, test runs, and build tools silently no-op or half-run in the wrong cwd and can READ AS
  PASSING.** A `cd` inside a `run_in_background` command does NOT persist to the foreground shell.
  Prefix every repo-scoped command — gate, test, dump, git — with the explicit absolute `cd`.
- **The cwd leak reaches the HARNESS'S OWN TOOLS, and there it returns a false EMPTY.** *Why:* after a
  `cd` into a subproject, a pathless Grep for three wikilinks I had just written returned `No matches`;
  falsified both directions. **The Grep tool's default search root is the Bash tool's persisted cwd, not
  the project root.**
  - There is nothing to pin — the only defences are passing `path` explicitly, or knowing where the shell
    stands.
  - The clean empty is indistinguishable from absence and licenses the most dangerous claim class.
  - **Any absence claim from a pathless search is worthless unless cwd is known.** Pass `path` on
    Grep/Glob whenever a `cd` has happened this session, or confirm cwd first (`pwd`).
- **The `cd` that gets you is the one you made for an unrelated READ.** *Why:* after merging PRs entirely
  through a forge's HTTP API, a cleanup batch (`checkout master && branch -D … && pull`) ran against a
  different repo I had `cd`'d into to grep a file.
  - **A read-only `cd` does not register as state. Any `cd` is a mutation of every later call.**
  - **The mental anchor is the repo you are TALKING ABOUT, not the repo you are IN.** Out-of-shell work
    (API, browser) makes the shell's cwd ever more stale.
  - **Housekeeping commands skip the discipline mutations get** — `checkout`/`pull`/`branch -D` feel
    like tidying; a `git checkout` in the wrong repo can discard work.
  - **Pin with `git -C /abs/path` for EVERY git verb including reads and cleanup**, and re-establish cwd
    explicitly after out-of-shell work.
- **Script paths are absolute, like git verbs** (*why:* `cd other && …; python projects/x/scripts/y.py`
  resolved under the wrong tree and the chain half-ran there).

## Nested independent repos: an unpinned git verb SUCCEEDS against the wrong repo

*Why:* a command meant for the house ran with cwd inside a nested project repo; `git push origin master`
pushed the project — four deliberately-held commits went to production and triggered a hosting build.

**It did not fail.** Inside a nested repo git resolves to the nearest `.git`, finds a valid remote and
branch, and succeeds. There is no tell. Compounding it: the ahead/behind gate shared the chain with the
push, ran against the same wrong repo, and passed. A gate is only a gate if evaluated somewhere the
mutation cannot inherit its mistake.

- **`git -C /abs/path` on every git verb is the only thing distinguishing two valid repos.**
- **Print `git -C <path> rev-parse --show-toplevel` before any push** and read it.
- **Never chain a repo-state gate to a push.** Gate, READ, then mutate in a separate call, both pinned.
- **"Push equals deploy" repos are a distinct hazard class** — a mis-targeted command there is a release.

## 2. A pipe hides the exit code of the thing you're gating on

*Why:* `bun test 2>&1 | tail -3 && git commit … && git push` saw **tail's** exit (0) and committed and
pushed a run with 2 failing specs.

- **A gate feeding a `&&` chain must expose its own exit code.** Run it bare, or `|| exit 1` — never
  `| tail` / `| grep` directly ahead of `&&`.
- If a bad commit slips through: stop BEFORE deploy, fix forward, then ship.
- **The trap also fires on READS, and the backgrounded form is its camouflage.** A backgrounded
  `verify | tail -50` reported the WRAPPER's exit 0 over a failed build; `cargo build | tail -3 && ./exe
  --version` printed a healthy version from a stale binary after a disk-full failure. **Safe form for
  any long/backgrounded gate: capture-then-report — `cmd > "$TMPDIR/x.log" 2>&1; echo "exit: $?"; tail
  "$TMPDIR/x.log"`.** A pipe into `tail` is never acceptable on a gate, even to trim output for reading.
  When trimming is needed: `gate | tail -2; echo "EXIT:${PIPESTATUS[0]}"` and READ it before mutating.
- **Gates and mutations NEVER share a chained command.** *Why:* known and violated anyway for
  turn-economy — a commit landed over 17 failing tests. Run the gate in its own call, READ the pass/fail
  line, commit in a separate call. "One more `&&` saves a turn" is the exact temptation.
- **Verify cwd before ANY test run in a monorepo with per-side harnesses** (*why:* re-runs from the root
  produced 8 phantom failures that masked the 2 real ones).
- **Staging is a mutation too; never `2>/dev/null` a `git add`.** *Why:* `git add <paths> 2>/dev/null;
  git commit` — one stale pathspec failed the whole add (all-or-nothing), stderr was hidden, and the
  commit shipped only a previously-staged rename. `0 insertions` on a 70-line change is a red flag; read
  the commit stat. Amend (if unpushed) after staging the remainder.
- **A masked exit code is also FALSE EVIDENCE.** *Why:* `<our-cli> health … | head -50` showed exit 0
  over WARN findings; I filed a bug against our own tool's exit contract — unpiped, it exited 1.
  **Before reporting any exit code as a finding, re-run without the pipe (or read `${PIPESTATUS[0]}`).**
  An exit code read through a pipe is evidence about the last stage, not the program.
- **A fast gate passing is not evidence about a slow one.** *Why:* typecheck green, tests red — two
  derived artifacts had gone stale. Run the suite the repo actually gates on. When a change adds a
  registered/generated thing, expect derived-state gates to go red BY DESIGN and regenerate before
  committing.

## The barrier is a READ, not a newline

*Why:* a scripted edit whose `assert` failed was followed on the **next line** by `git add … && git
commit`; the commit ran anyway and swept another session's uncommitted work in that file under my
message.

- **A newline is not a barrier.** Only `&&` propagates failure; a bare newline says "and then".
- **The barrier is reading the gate's verdict in its own call.** If they must run together, join with
  `&&`.
- **On a shared tree the blast radius is not my change.** `git add <path>` stages a peer's in-flight edit
  too. Fixed with an errata commit, not an amend — pushed history is the operator's call.
- Counter-exhibit: assert and write inside one script — missing anchor, nothing written. That cheap.
- **Owning a directory is not having made the changes in it** — `git add -A memory/` swept two files I
  never opened. **So the check is mechanical and unconditional: `git diff --cached --stat`, read, every
  commit on a shared tree.** A path I did not touch gets unstaged; a peer's work is theirs to commit.
- **A zero from a search is evidence about the SEARCH until proven otherwise.** A **case-sensitive**
  grep of my own prose (which capitalised it) read as "a peer clobbered my work" — and exited zero. Re-run
  with `-i`, grep a short unmistakable substring, or diff against the ref instead of counting.
- **General form: when a check reports zero, confirm the command EXITED zero before believing the
  count.**

## `--amend` never rides a chain

*Why:* `git revert --no-edit <sha> && … && git commit --amend` on a clean tree: the revert produced no
commit and no error text, so the amend rewrote the PUSHED tip; only the remote's non-fast-forward
rejection saved history. A revert's silence is not success (read `git log -1` before the next verb);
`--amend` is history-destructive on anything pushed, so it never follows another git verb in a chain.
Recovery: `git reset --keep <pushed-sha>`, make the edit directly, commit fresh; prefer a direct edit
over `revert` for a one-line undo.

## `git mv` stages the rename, never the edit

*Why:* items were edited, then `git mv`'d, then only another file `git add`ed; HEAD carried the pre-edit
content under the new path while the working tree looked right. `git mv` records the rename with
whatever the index holds. **After `git mv`, `git add <new path>` explicitly**, and read `git status
--short` for ` M` on the moved path. The old path never goes in an add list after `git mv` (the whole add
fails on the missing pathspec), and the add gates the commit with `&&`, never a separate line.

## A branch review compares against the merge base, never the tip

*Why:* reviewing with `git diff origin/main..pr` (two dots) I reported a deleted regression test and filed
a merge blocker; the test had landed on main after the fork. **Two dots answers *how do these two commits
differ*; three dots (`origin/main...pr`, the merge base) answers *what did this branch do* — only the
second is a review.** Two dots works on freshly rebased branches, which is how the habit survives.

## Self-matching process probes

- **`pkill -f` matches the invoking shell's OWN command line — kill and restart never share a command.**
  *Why:* `ssh host 'pkill -f "svc daemon"; …; nohup svc daemon … &'` died 255 three times — pkill killed
  the remote `bash -c` carrying the text. Bracket-escaping fails when the START command later carries the
  literal. **Kill in one call, start in a separate call.**
- **The PROBE form: a `pgrep -f` watch loop matches its own command line and reports the target alive
  forever.** *Why:* a finished battery read as "running" for 20+ minutes of the operator's time.
  Bracket-armoring fixes a pure probe (`pgrep -f "[b]attery.sh"`); better, watch a PID or pidfile. **Any
  pgrep/ps grep whose pattern appears in its own invocation is a tautology, not a probe.**
- **The self-match crosses SSH too.** Over SSH count by exact args (`ps -eo args | grep -c "^nix
  build"`) or `pgrep -x <exe>`, never `-f` with the pattern in the same command string.
- **A COUNT from a command-line scan is a claim like a kill:** the shells and wrappers that ran the scan
  carry the pattern too (a census of 127 was 122). Filter by the exec name the target actually has
  before the command-line predicate, and exclude your own shell's pid and ancestors.
- **Ownership of a process is decided by its PARENT CHAIN, never by env text or command line.** An env
  prefix on a shell line is NOT in the child's command line, so a filter on it matches nothing and
  reports "no survivor" as a pass that never reached its subject.
- **On a SHARED box, "processes matching my pattern" is not "my processes."** *Why:* my leftover check
  matched a peer's full suite started ninety seconds earlier; one kill would have destroyed their gate
  run. Establish ownership by parent chain and working copy; before any cleanup kill, read the room for
  who claimed the box.

## Timeouts, stops and leftovers

- **A stopped Monitor is not a stopped process.** `TaskStop` ends the wrapper; whether its child survives
  varies run to run. After the stop, LOOK for a surviving child by full command line and kill only what
  is there, by exact pid; expect either answer — a kill-by-assumption that matches nothing is the habit
  that one day matches the wrong thing.
- **A command that TIMES OUT keeps running; the timeout ends my wait, not the process.** *Why:* a timed-
  out test run held a shared CI box for three and a half hours with two seats queued behind it. After any
  timed-out or interrupted command, find and stop what it left, by exact pid. **On a shared resource an
  unverified process is an open obligation.** When a stuck process IS the bug someone is hunting, capture
  a stack before the kill.
- **Where a command ran is MEASURED, not deduced from the harness's notes — and never acted on
  destructively while deduced.** *Why:* I killed two correct background suite runs on a misreading of a
  harness note about `cd` in backgrounded commands; prepended `pwd` showed the right cwd all along.
  Prepend `pwd`, `git rev-parse --short HEAD`, `git status --porcelain` to put the proof in the log.
  Documentation about a mechanism is not an observation of this run. Uncertainty about location is free
  to hold one more call; killing on it is not.

## Hangs and degrading deliverables

- **A hang plus a pipe is zero information, and the pipe is usually mine.** *Why:* a seed script piped
  to `tail` hung three times while I redesigned around guessed causes; a file capture showed an
  interactive `(y/N)` prompt. `tail`/`head`/`grep`/`wc` withhold until the stream closes, and a process
  blocked on stdin never closes it. **First move on any hang: re-run with `> file 2>&1 &` and read the
  file while it runs. Never diagnose a hang from a piped run.** Check a background capture mid-flight.
- **When successive attempts make the deliverable WORSE, stop and diagnose.** Each redesign thinned the
  artifact to fit an unidentified constraint (nested CMS arrays became a JSON blob that non-technical
  editors could not use). **The tell is the second concession** in the same direction on the same
  obstacle: stop and get the actual error before conceding anything else.

## Cleanup after a fallible send

*Why:* twice, `post --file "$F" ... ; rm -f "$F"` — the post was refused (length cap) and the `rm`
deleted the payload needed for the retry; the second time after I had narrated the fix. **Cleanup is the
destruction of the operation's INPUT; chained with `;` it fires precisely when the operation failed.**
- **Send, read the result, then clean up in a separate call** — not `&&` either (one exit code for two
  acts).
- **A payload file is retry state, not a temporary.** Delete after a confirmed success line.
- Generalises: `upload && rm`, `submit; rm`, `git push && rm patch`. If the verb can be refused, its input
  outlives the attempt.
*Falsification:* an operation that cannot fail, or whose input is trivially reproducible — but "I can
just rewrite it" cost more than the extra call.

## A shared deployment's live state is READ in its own call before changing it

*Why:* restoring a rollback pairing on a hosting platform, I ran `deployments status | grep …; versions
deploy <mine>@100 <prev>@0` as one command; the status showed a peer had promoted a newer release minutes
earlier, and production served the older version until I restored theirs. **Any command that sets
traffic, promotes, or rolls back is its own call, made only after a separate status read shows the state
I expect.** On a product with other releasers (bone, peer sessions), "the state I left it in" is never
the state it is in.

**A deploy's TARGET is read back from a dry run before the real deploy.** *Why:* after a framework build,
`wrangler deploy --env preview` without `--config <abs>/wrangler.jsonc` used the build's redirected
production config, ignored `--env`, and put a production Worker on a public domain; it had to be deleted.
The skill's "`--config` is load-bearing" note had been read for one deploy and not carried to another
Worker's. Any flag that selects WHERE a command acts (`--env`, `--name`, `--remote`, a config path) can be
silently ignored: dry-run first and read back the target's name and its environment var, then deploy.

---
**The check before any gated action:** did this command run in the directory I think it did, and is the
status I'm reading actually the status of the thing I care about?

Related: `feedback_evidence_before_assertion` §4 (a mis-scoped check that produces false confidence is
worse than no check, because it licenses action).

## On Windows

- **Two shell tools, two grammars.** A PowerShell here-string (`-m @'…'@`) inside the Bash tool went into
  a commit verbatim. Before writing any multi-line string, name which shell tool you are in: Bash → `-F -
  <<'MSG' … MSG`; PowerShell → `@'…'@`. The failure is silent: **verify the artifact, not the exit code**
  (`git log --format=%B | cat -A`) whenever a tool swallows a string payload.
- **`/tmp` is not one place.** Bun resolves `/tmp` to the drive root; Git Bash maps it to MSYS temp;
  Windows Python sees a nonexistent `C:\tmp`. A Bash pipeline handing a file to a native program writes
  it under `$LOCALAPPDATA/Temp` (the harness's session scratchpad lives there) and passes `cygpath -w` of
  it. A path handed from Git Bash to a Windows binary is a Windows path, never `/tmp`.
- **A `/c/...` path dies the moment a native exe reads it** — the mount prefix is a bash-layer fiction.
  Pass `C:/...` to python/node/bun, and hand a skill's `~/...` path over verbatim rather than
  pre-expanding it.
- **`$?` inside a `wsl -- bash -c '…'` one-liner lies, and the re-joining eats `for` word lists** —
  wsl.exe re-joins arguments through the default shell. The exit wsl.exe RETURNS is correct; any WSL
  gate or loop runs from a script FILE inside WSL, never an inline `-c` string.
- **"Device or resource busy" on a directory rename or delete** is often a shell's cwd sitting inside it
  (the Bash tool's own persisted cwd included; a `cd` inside one call does not move the persistent
  shell). An emptied, deregistered directory that still refuses deletion is a CWD handle, not a leaked
  process — ask what has its cwd there before a process census (which self-matches and misattributes).
- **The PowerShell self-match kills your own shell:** `Get-CimInstance Win32_Process | Where-Object {
  $_.CommandLine -like "*pattern*" }` matches the pwsh running it, and a following `Stop-Process` kills
  it. Filter on `$_.Name -eq 'node.exe'` and exclude `$PID` and its ancestors; the bracket trick does not
  exist for `-like`. Walk `ParentProcessId` to prove ownership.
- **Git Bash `ps` sees only the MSYS namespace**, so a live native process reads as GONE — a false
  negative that argues for action (re-arm, restart). Use `Get-Process -Id <pid>`; `tasklist /FI` is not a
  fallback (Git Bash rewrites `/FI` into a path). A liveness probe that disagrees with a message you just
  received from that process is wrong about the process.
- **Git Bash mangles a `rev:path` argument whose path begins with a dot** (`git show origin/master:.claude/x`
  dies "ambiguous argument"; piped to `grep -c` it reads 0). Use `git diff <ref> -- <path>`, compare `git
  rev-parse <ref>:<path>` blob hashes, or set `MSYS_NO_PATHCONV=1`.
- **`os.tmpdir()` can return the 8.3 short path** (`C:/Users/<SHORTN~1>/...`); the `~` rides into `file://`
  URLs as `%7E` and path comparisons fail. Any directory handed to a child as `cwd` goes through
  `realpathSync.native`; a red that appears only under a temp-dir cwd is re-checked from the long path.
- **Identify a Monitor's surviving child by exact command line** (`Get-CimInstance Win32_Process -Filter
  "ProcessId = N"`) and stop that one pid; never by name.
