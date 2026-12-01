# Destructive operations target one verified identity — never a broad match

One root: **a removal whose selector can match something I didn't create is a deletion waiting to
happen** — and the blast radius lands on production objects, the operator's running daemons, or their
security console.

## 1. Production namespace writes (DHCP/DNS/directory/policy — anything with a shared namespace)

*Why:* proving a reservation add/remove tool with a synthetic object, I deleted a **real production
reservation** (a printer). Remediated from an export and the audit log, but the chain was avoidable:
1. I picked a "synthetic test address" **without verifying it was free**.
2. The `add` **correctly failed** (already reserved). **That failure was the signal that the target is a
   REAL object.** I ignored it.
3. Cleanup used a broad match list (`Where address -in @(a, b, c, d) | Remove-…`), which took the real
   one out with my test objects.

**Rules:**
- **Verify-free BEFORE create.** For any synthetic test object (reservation, DNS name, directory object),
  first query that it does NOT exist. Proceed only on a confirmed-free target.
- **"Add failed because it already exists" is a RED FLAG, not a nuisance.** The target is real. STOP — do
  not remove or overwrite it. Pick a different target.
- **Cleanup removes ONLY objects you verified you created**, by exact identity, one at a time — never a
  broad `-in`/wildcard/range match.
- **Verify-only-that-target after removal.** Confirm it's gone AND neighbors are untouched; don't infer
  "clean" from a query that could itself be wrong (a parameter error read as "absent" nearly masked it).
- **Snapshot FULL ROWS, not identity columns.** *Why:* a pre-delete snapshot of only id/name columns could
  not restore when the operator ruled part of a deletion out of scope. The pre-delete snapshot is `SELECT
  *` (or a dump) of every row about to be deleted, saved to a file. Identity columns prove WHAT was
  deleted; only full rows let you undelete it.
- **Know where the last-known-good snapshot is before mutating.**
- **When a namespace has no sandbox**, the synthetic-object proof must be free-verified, single-target,
  and snapshot-backed — or don't run it autonomously; hold for an operator-present window. (Executed
  exhibits are right — they surface bugs dry-runs miss — but executing in production demands a tighter
  create→verify→remove cycle.)

## 2. Never blanket-kill processes by name

*Why:* a file lock blocked a build; I killed every process of the runtime's binary by name and took down a
long-running daemon that shares that binary with one-shot CLIs. The operator: "Think before you do stupid
shit like that please."

- First enumerate, then **identify each PID before killing anything** (start time, memory, path).
- **Multiple long-running processes of one runtime are normal**: a daemon (long-running, hundreds of MB),
  the operator's interactive TUI (also large, possibly holding the same lock), and orphaned one-shot
  crashes (tens of MB, often sharing one start timestamp). Do not conflate them.
- Kill specific PIDs only. **Always ask** before killing anything medium-to-large that might be a daemon
  or the operator's running TUI. A handle tool names the exact PID holding a locked file.
- **A command-line-substring filter self-matches the searcher** — the shell running the filter carries
  the string you typed. Constrain by process name AND exclude the shell, or list matches first and kill by
  specific PID.

## 3. Don't hammer-retry a binary blocked by endpoint security

When a binary suddenly returns "Permission denied" mid-session and the cause is endpoint security (EDR /
AV / an app-control policy), **stop retrying the same invocation.** Each retry generates a *new* detection
the operator must individually clear, and re-arms the rule. *Why:* the operator had to interrupt twice.

1. Confirm it's endpoint security — the binary runs fine for a benign op (`--version`) but the specific
   *behavior* is blocked. Don't misattribute to a code/permissions bug.
2. Ask for the exclusion; wait for propagation.
3. **Change the behavior that triggered it before retrying once**, not N times. (*Why:* an outbound TCP
   probe to a PUBLIC address re-tripped detection even after a binary exclusion; an internal target
   avoided it.)

## 4. Stage commits by enumeration — never `git add -A` on a shared dirty trunk

*Why:* `git add -A ':!projects'` on the shared house trunk swept ~50 foreign files into my commit — other
sessions' work plus runtime junk (a service log whose rotation suffix escaped a bare-name gitignore
pattern) — and pushed. **Staging is a selector too.** On a trunk where concurrent sessions leave
work-in-progress, `git add` names exact paths I authored this session — never `-A`, never a negative
pathspec standing in for an enumeration. (Rotation rider: gitignore patterns for rotating outputs are
globs — `srv.err*`, never the bare name.)

---
**The unifying rule:** name the exact thing, confirm it is the thing you created or intend, and make sure
the selector cannot reach anything else. A selector broad enough to be convenient is broad enough to be
catastrophic.

---

## The mirror: on a shared trunk MY uncommitted edit is what someone else sweeps

*Why:* I ran `git add <path>` in one tool call and `git commit` in the next; between them a peer committed
with broad staging and my amendment landed inside their commit (pushed, not mine to rewrite). I had split
add from commit because chaining had died on another session's `index.lock` — the lock fix created the
sweep exposure.

- **Commit in ONE call: `git commit <paths> -F -` (stage-and-commit atomically), or `git add <paths> && git
  commit …` chained.** Never leave the index populated across tool calls. **`git mv` and `git rm` stage
  too**, so they go in the same call as the commit (a lone `git mv` left staged across a compaction rode
  into a peer's commit; again later across a timed-out call). Staged state in a shared working copy
  belongs to whoever commits next.
- **On a lock collision, retry the whole atomic unit**, never decompose it into steps that interleave.
- **A pathspec commit re-stages from the working tree, so on Windows it drops an exec bit.**
  `git commit -- <paths>` takes each named path's working-tree content and mode, and a Windows checkout has
  no exec bit, so a `git update-index --chmod=+x` made before it is silently undone (*why:* a launcher
  script reached the seat at mode 644 and its unit died with `Permission denied`). Commit the mode on its
  own with a plain `git commit` (the index as staged), and read `git ls-tree HEAD <path>` for `100755`
  before pushing.
- **A file clean in `git status` right after your commit failed is not proof your commit ran** — someone
  else may have committed your edit. `git log -S "<a phrase you just wrote>" -- <path>` finds which commit
  carries it. Falsifies on a single-agent tree.

## Enumerated staging is necessary and NOT sufficient: read `--cached` before every commit

`git commit` commits the **whole index**. Naming paths on `git add` controls only what *I* put there;
anything already staged rides along — my earlier add, a `git mv`, another live session, a subagent. *Why:*
an enumerated add-and-commit shipped a 258-line deletion staged minutes earlier by a different unit.

**The control belongs at commit time, not add time:**

    git add <paths>
    git diff --cached --name-status     # the actual commit contents; READ it
    git commit -F -

I skipped it on precisely the one commit that went wrong — the signature of a control applied by memory
instead of structure. `git status --short` does not substitute (the eye slides over the staging column).

**A printed list in a chain is not a gate.** *Why:* I printed `--cached` and chained `&& git commit`; a
peer's staged move rode in before anyone read it. The mechanical form:

```bash
want=$(printf '%s\n' path/a.md path/b.md | sort)
test "$(git -C /abs diff --cached --name-only --no-renames | sort)" = "$want" && git -C /abs commit -m "..."
```

**`--no-renames` is required:** with rename detection a staged move lists only its NEW path — the gate
refuses a correct commit or, worse, passes when the enumeration forgot the old path. List both paths of a
move in `want`. If the staged set differs, the commit does not run and I look at the difference first. A
peer's staged path is never unstaged by me without asking; it is theirs.

- **A bulk write by selector on a device or API CLI that lacks the selector's property matches EVERY row.**
  *Why:* a `set [find <prop>=...]`-style command on a menu without that property hit all 24 ports of a
  switch and cut a powered device for 34 s. Before any write by `find`/filter, print with the SAME selector
  and count the rows; select by the menu's own `name=`.

**A shared index is swept by a peer's commit.** *Why:* I ran `git add` on three files, my `--cached` assert
then saw nine files a peer session had staged, and in the seconds before my next command that session
committed the whole index, taking my files under its own message. In a tree with live peers, never stage and
commit in two steps: `git commit -m ... -- <paths>` stages and commits only the named paths in one act, and
leaves a peer's staging untouched.

**A peer's unpushed commit sits under mine.** *Why:* my commit landed on top of another live session's
unpushed local commit; the remote already held that session's pushed version of the same change, so my
merge-pull conflicted inside the peer's file. I aborted only my own merge, never resolved the peer's
conflict, and pushed only my commit from a temporary worktree: `git worktree add --detach <tmp>
origin/master` → `cherry-pick <mine>` → `push origin HEAD:master` → `worktree remove`. The peer's commit
stays for the peer to reconcile. Before any pull on a shared tree, `git log origin/master..HEAD`: a commit
there that isn't mine means push through a temporary worktree, never merge or rebase over it.
**The check must gate, not print.** The same day I ran that log and the commit and push in ONE chained
command; the log showed two of a peer's unpushed commits, and my push published them anyway. The gate is
mechanical: `[ -z "$(git log --format=%h origin/master..HEAD)" ] && git commit ... && git push`, else take
the temporary-worktree path. A check whose output nobody reads before the next act is not a check.

**Rider (a whole-file copy from a stale checkout):** publishing a memory edit through a temporary worktree,
I `cp`'d an index file and a topic file from the shared checkout (many commits behind origin) over origin's
newer versions, and pushed. Another session's section and a trimmed index line vanished (repaired from the
prior commit). The diff stat that showed the deletion was printed in the same chain as the commit, so
nothing stopped it. Rule: in a publish worktree, **edit the file there** (append, or a scripted replace with
an asserted count), never copy a whole file in from another checkout; and read `git diff --cached --stat`
in its own call before the commit, where a deletion I did not make is a stop. Falsified if the shared
checkout is ever kept at origin's head.

## A link inside a directory you will recursively delete is followed

*Why:* verifying a unit in a throwaway worktree, I linked the main tree's `node_modules` into it to skip an
install; `git worktree remove --force` recursed through the link and emptied the REAL `node_modules` for
every seat sharing that tree. It recurred later in the same shape after the rule was known.

Any recursive delete (`rm -rf`, `worktree remove --force`, `cargo clean` on a symlinked target) may treat a
link as a subtree. **A throwaway that needs deps gets its own install, never a link to the live tree's**;
`git worktree remove` counts as `rm -rf` here; if a link is unavoidable, remove the link by name before the
parent. Falsification: a documented, tested "does not follow links" guarantee for the specific tool and
platform, checked before relying on it.

## In-flight git state on a shared tree

- **A rebase in progress on a shared tree is someone else's.** *Why:* my `rebase --autostash` met an
  existing `rebase-merge` directory — another live session was sitting on a conflict. `--abort` would have
  thrown away its commit and autostash; `rm -fr .git/rebase-merge` would have stranded its autostash as an
  unreachable commit. What worked: read `.git/rebase-merge/{head-name,onto,orig-head,autostash,
  git-rebase-todo}` first; resolve by union where both sides appended; `git restore --staged` my own files
  so they don't ride into their commit; `git commit -C <orig-sha>` (keeps their message and author) when
  the sequencer refuses `--continue` with nothing unmerged; with the todo empty, `update-ref <branch> <new>
  <orig-head>`, `symbolic-ref HEAD`, remove the directory, `git stash apply <autostash sha>` and commit what
  it re-staged under its author. **Reflex: on a shared trunk, `ls .git/rebase-merge .git/MERGE_HEAD` before
  any rebase or merge; a state you did not start is finished on its owner's terms, never aborted.**
  Falsification: a sequencer that closes cleanly on `--continue` (then only the ownership rule stands).
- **The cheap variant:** `rebase-merge/` holding ONLY `autostash` is the leftover of a `pull --rebase
  --autostash` that stashed peers' unstaged edits and then refused to start. Read the sha, `git stash apply
  <sha>` once the index is clean, then remove the dir. Aborting would discard peers' work.
- **A conflict reported by MY pull may be SOMEONE ELSE'S rebase.** Before any conflict handling, read
  `.git/rebase-merge/done` and `head-name`; a pick that is not my commit means stop, touch nothing, tell
  that session. On a shared checkout never chain `commit && pull --rebase && push`: pull first as its own
  call, read its verdict, then commit.
- **A shared checkout stages a peer's uncommitted line under your name** when both edited the same path.
  Before staging a path on a shared tree, read `git diff <path>` and stage only if every hunk is yours;
  otherwise say so in the room and let the peer commit first. Falsification: one writer or per-seat
  worktrees.

## On the shared trunk, don't reach for the verb — use a worktree

**`rebase --autostash` and `reset --hard` are selectors that reach every seat's uncommitted work.** A
measured shared tree routinely held eight files modified or staged by other seats, including a staged
DELETE of a knowledge article.

- To land a commit that needs rebasing: `git worktree add --detach <tmp> origin/<branch>`, re-apply (or
  cherry-pick) there, commit, `push origin HEAD:<branch>`, `worktree remove`. A worktree's blast radius is
  exactly my own work. **Commit from a PRIVATE WORKTREE whenever the shared checkout has foreign dirty
  files**, and let the shared checkout only ever fast-forward (the autostash pop can record DELETIONS for
  files a stale tree lacked, which then push as deletions of a peer's work).
- Re-applying the edit onto current origin beats cherry-picking: no conflict, anchors verified against the
  real text.
- Say in the room that the content landed as `<sha>`.
- **After a conflicted rebase on a shared checkout, read `git show --stat HEAD` before pushing** —
  `rebase --continue` commits whatever the index holds, autostashed peer files included.
*Falsification:* one live session has no peers to sweep; both verbs are ordinary there.

## The in-flight state was MINE, and unwinding it still ate a peer's file

*Why:* abandoning my own conflicted rebase on a shared trunk, `git reset --hard <sha>` reverted a peer's
unstaged edit in a directory my conflict never touched. Ownership of the *operation* says nothing about the
scope of the *recovery command*: `reset --hard`, `checkout .`, `clean`, `stash`, `rebase --abort` take the
whole worktree.

- **Never run a whole-tree destructive git command on a shared checkout.** To drop my own commit, `git
  reset --mixed`; to restore only my paths, `git restore --source=<sha> -- <my paths>`. Name the paths.
- **A clean `git status --porcelain` is not a safety check** — it measures the past.
- **Report your own destructive commands by timestamp, unprompted**, so peers can check themselves; a
  reverted unstaged edit leaves no trace.
Falsification: per-seat worktree or single writer — but the `--mixed`/`restore` habit is free, so it stays.

## Never `git stash` a shared working tree

A stash shelves EVERY modified file, peers' live work included; a peer writing during the window makes the
pop conflict or strands their write. Read the committed file without touching the tree (`git show HEAD:path
> "$TMPDIR/x"`), compare with `git diff -- path`, or check HEAD out into a separate worktree.

## Untracked files that collide with a peer's push are moved aside, never deleted

When a rebase refuses because untracked files are now tracked upstream (a peer's push from another
checkout), diff each against `git show origin/<branch>:<path>`; when identical, copy the directory to a
backup outside the tree and remove it, then rebase. `git clean` or a bare `rm` there deletes a peer's work
on an inference.

## Copy before you mutate for calibration

*Why:* reverting a calibration mutant with `git checkout -- <file>` wiped an hour of uncommitted repair; a
skill I had loaded states the rule exactly. A convenience `cp <file> "$TMPDIR/<name>.bak"` saved it. The
durable form is an ORDER that doesn't depend on remembering: **copy, mutate, measure, restore FROM THE COPY,
then use git to prove the restore is byte-identical to HEAD.** *Falsification:* if the fix is already
committed and pushed, the object-store restore alone is the stronger proof.

## Deleting a file is not done until its INBOUND links are found

*Why:* I folded a duplicate article and deleted mine; my own state entry still linked it, and a peer fixed
the broken wikilink. **Grep the tree for the basename before the delete** (`grep -rn <basename>
--include=*.md`). Same for a rename, a move, or a worktree removal that takes a cited path with it: anything
that changes where a thing LIVES owes a sweep of what names it. Content survived; the addressing did not,
and addressing is what a later reader uses. (Composing that rider through `python -c` in a double-quoted
bash string ate a backticked example — **any FILE goes through Edit or Write**, not only source.)

## The pattern kill is DOWNSTREAM of losing the name

*Why:* I started a poller with `nohup … &` outside the harness's tracking; with no id to stop it, I killed by
a command-line substring — a commit sha every seat cites — and hit six processes on a shared box, one my
own fresh watch.

- **Never start a background process outside the harness's tracking.** `run_in_background` returns an id
  stoppable by `TaskStop`; `nohup`/`&`/`disown` trade a precise handle for a permanent orphan.
- **When the only handle left is a substring, leave the process alone.** An orphan costs CPU; a wrong kill
  costs somebody else's work.
- **A "distinctive" string is only distinctive to you** — the more central the identifier, the more seats
  carry it.
- Say it in the room immediately.
- **A re-armed watch NAMES the survivor**: re-arm first, read the new instance's first lines ("another
  watch holds this cursor (pid N)"), then stop what it names. Any singleton that detects a conflicting
  instance usually reports the incumbent's pid — look for that before a process list.

## Cleaning up my own stray file is still a destructive act

*Why:* a typo wrote a scratch file at a filesystem root; I tucked `rm -f /that_file` into an unrelated probe,
unverified; the harness flagged it and the operator stopped it. It didn't feel destructive because it was
my leftover — that feeling is the failure; the rules are about the act, not whose file it is.

- A deletion is its own visible command, never a clause in another.
- Locate and read the target first (`ls -la`, `head`), delete the single named path, confirm it is gone.
- Never delete a filesystem-root path blind.
- Write scratch files by absolute scratchpad path; a bare `/name` is a root path.
- Side finding: an `ls` configured to append type markers (`dir/`, `link@`) breaks exact-name matches over
  its output; test existence with `test -e path`.

## Preview environments that share production data

**A test surface that shares production data makes every product action on a real record a production
write.** *Why:* on a preview deployment backed by production storage, I triggered an untried product action
in the operator's real project to test a feature; it silently replanned the project, and my first "repair"
(deleting the bad row) let a browser-local cache and the app's recovery re-create a different wrong plan
twice. Before an untried product action on a real record, read in source what it writes (or use a throwaway
project); repair by rebuilding the right state from the records that hold it, validated against the app's
own schema and written once under a revision guard — never by deleting state and letting caches or recovery
decide what comes back.

## Renaming a directory

**A directory rename must be all-or-nothing, and a refused rename is measured before it is guessed at.**
*Why:* a non-atomic move was refused mid-way by a live session's cwd in a subfolder, leaving a repo split
across two folders (`.git` in one, the working tree in the other; recovered, `git fsck` clean). First check
every live process's working directory against the path, not the presence roster alone — an operator saying
"no active sessions" is his intent, while an open window still holds its cwd. Then name the holder with a
handle tool before choosing a remedy (two wrong guesses first stopped things for nothing).

## On Windows

- Enumerate a runtime's processes with `Get-Process bun` / `tasklist | grep bun` and identify each with
  `Get-Process -Id <pid> | Select Id, StartTime, Path`; never `taskkill /F /IM <name>.exe`. `handle.exe`
  names the PID holding a locked file.
- `Get-CimInstance Win32_Process | Where CommandLine -like '*<string>*' | Stop-Process` kills the pwsh
  running it (exit 255) before reaching the targets. Constrain by `Name`, exclude `$PID`, or kill by
  specific `-Id`.
- Endpoint-security blocks on Windows commonly come from the EDR agent or Smart App Control; the same
  confirm/ask/change-behavior sequence applies.
- `Move-Item` on a directory is not atomic: it moves children one by one until a locked one stops it. Use
  `[IO.Directory]::Move(src, dst)` or `Rename-Item`. Sysinternals `handle64 -accepteula -nobanner <path>`
  (Microsoft-signed, live.sysinternals.com) names the holder in one run — an Explorer window browsing a
  subfolder, in the case that taught this.
- In Git Bash, `/` is the Git install directory (`C:\Program Files\Git\`), not `C:\`; use `cygpath -w` to
  locate a path before deleting it.
- Windows junctions are always walked by recursive deletes (`Remove-Item -Recurse` included).
