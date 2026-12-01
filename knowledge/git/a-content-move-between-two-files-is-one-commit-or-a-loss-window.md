---
type: knowledge
created: 2026-08-27
updated: 2026-08-27
tags:
  - git
  - concurrency
  - data-loss
  - migration
  - gotcha
---

# A content move between two files is one commit, or it is a loss window

Moving content from file A to file B — archive rotation, splitting a document,
extracting a module — is **one logical operation across two files**. Commit only the
deletion side and the content exists in no committed state at all. It is present in
exactly one place: an uncommitted working-tree file, which any reset, checkout,
`git stash`, or clean discards without warning.

Both files look perfectly correct on disk throughout. The defect is invisible to
inspection and lives entirely at the commit boundary.

## The lived case (2026-08-27)

`context/current-state.md` was migrated from 22,961 → 5,949 words, with ~19,500 words
moved verbatim into `context/previous-state.md`. The migrating agent was told not to
commit, and did not.

A **concurrent session** then ran `git add` over paths that happened to include
`context/current-state.md`, sweeping the agent's in-progress edit into that session's
own unrelated commit. Resulting state:

- `current-state.md` — the ~19,500-word **removal**: committed.
- `previous-state.md` — the archive **receiving** that content: uncommitted.

Every one of those words now existed only in an untracked-by-HEAD working-tree file.
A `git reset --hard`, a branch switch, or a stray clean at that moment would have
destroyed the entire archive half of the migration while the deletion stayed committed
and pushed. Caught by checking `git diff HEAD --stat` on both paths and committing them
together.

## Why the usual defenses miss it

- **Reading the files tells you nothing.** Both are correct. The content is all there.
- **The lint passes.** Word counts, ordering, structure — all fine on disk.
- **Nobody made a mistake in the move itself.** The migration was correct; only its
  commit granularity was wrong, and the wrong granularity was imposed by a *different*
  session that had no idea the move was in flight.

## Rules

1. **Stage and commit both sides together.** For any move, the staged set must contain
   the source and the destination. If you can only stage one, stop and find out why.
2. **After a move, check both paths against HEAD**, not against your expectations:
   `git diff HEAD --stat -- <src> <dst>`. If one is clean and the other is dirty, the
   move is half-committed. That asymmetry is the whole tell.
3. **On a shared tree, assume another session may commit your working tree.** Broad
   `git add` from a concurrent session captures whatever is dirty, including work it
   knows nothing about. This is a strong argument for enumerated staging
 — and for finishing a
   move quickly rather than leaving it dirty across many tool calls.
4. **Never instruct an agent to "do the move but don't commit" on a contended tree**
   without accepting this risk. Either let it commit both files atomically, or commit
   promptly yourself on its behalf. The window is the danger, and the window is
   proportional to how long the working tree stays dirty.

## `git add <paths>` controls what you ADD, not what you COMMIT

The enumerated-staging rule above is necessary and **not sufficient**, which took a third
incident today to notice.

`git commit` commits the whole index. Naming paths on `git add` controls only what *you*
put there. Anything already staged rides along: your own earlier `git add`, a `git mv`,
another session, or a subagent working in the same tree.

Exhibited 2026-08-27. A commit adding two scripts:

```
git add scripts/republish-media.ts scripts/label-pdf-fields.ts && git commit -F -
```

shipped a **third** change: a 258-line deletion of `scripts/pdf-coordinate-picker.html`,
staged minutes earlier by a different unit that owned it. Enumerated paths, correct
ownership, and still the wrong commit. The deletion was right; its attribution was not,
and the owning unit's report is the only reason anyone knows.

**The safeguard is not at `add` time, it is at `commit` time:**

```
git add <paths>
git diff --cached --name-status     # READ THIS. It is the actual commit contents.
git commit -F -
```

One line, and it is the only thing that sees the whole index. I ran it on most commits
today and skipped it on exactly the one that went wrong, which is the usual shape of a
control that is applied by memory rather than by structure.

Corollary: `git status --short` is not a substitute. It shows staged and unstaged
together, and the eye slides over the staging column. `--cached` shows only what will
actually be committed, which is the question.

## Related, same root: `index.lock` here is a live sibling, not a crash

Git's own error is actively misleading in a tree with concurrent writers:

```
fatal: Unable to create '.../.git/index.lock': File exists.
Another git process seems to be running in this repository ...
If it still fails, a git process may have crashed in this repository earlier:
remove the file manually to continue.
```

That last line is correct advice for a single-operator repository, where a stale lock
really is usually crash residue. **In this tree it is wrong by default.** Several Claude
sessions commit to one working tree routinely, so the overwhelmingly likely explanation
is that a sibling is mid-commit *right now*, and deleting the lock corrupts an index
another process is actively writing.

Observed 2026-08-27: a commit failed on the lock, and `git log` showed an unrelated
sibling's commit landing in the same second. Waiting and retrying succeeded; the lock
had already cleared on its own.

The order to follow here:

1. **Do not delete it.** Not as a first move, not as a second.
2. `ls .git/index.lock` again. If it is gone, retry the command. That is the normal case
   and it resolves in seconds.
3. If it persists, look for the owner before concluding anything: `git log -1` for a
   sibling's fresh commit, and the presence of other live sessions. A lock whose mtime is
   seconds old is a running process.
4. Only a lock that persists with no live writer and a demonstrably old mtime is residue,
   and that judgment needs the evidence, not the assumption.

Same root as the rest of this article: the tree has more than one writer, and every
default in git's UX assumes it does not.

Corollary for tooling: any automated migration between two files must commit both or
neither. See
[[../architecture/patterns/agent-authored-disciplines-should-be-structural-not-vigilance-dependent]]
and [[../claude-tooling/subagents/a-running-agents-output-file-is-a-draft-until-it-reports]].
