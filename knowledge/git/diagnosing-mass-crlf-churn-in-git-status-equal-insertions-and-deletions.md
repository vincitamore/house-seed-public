---
type: knowledge
created: '2026-05-20'
updated: '2026-05-20'
tags:
  - git
  - crlf
  - gitattributes
  - diagnosis
  - windows
  - line-endings
  - repository-hygiene
title: Diagnosing mass-CRLF-churn in git status (equal insertions and deletions)
---
# Diagnosing mass-CRLF-churn in git status (equal insertions and deletions)

## The signature

When `git status` shows thousands of "modified" files with no recent code changes, run `git diff --stat | tail -1`. If you see:

```
17987 files changed, 1668015 insertions(+), 1668015 deletions(-)
```

— **exactly equal insertions and deletions** — every line was "deleted" and "added back" with a different line ending. That's mass CRLF/LF churn, not real edits.

## Confirmation

```bash
# zero result = all "diffs" vanish once line endings are ignored
git diff --ignore-cr-at-eol --ignore-space-at-eol --stat | tail -1

# concrete check on one file
git ls-files --eol -- some/modified/file.md
# i/lf  w/crlf  attr/         ← index has LF, workdir has CRLF, no attribute governing it
```

If `i/lf w/crlf` and the repo has no `.gitattributes`, no `core.autocrlf` set globally or locally, you've found it.

## Cause

Something rewrote text files with CRLF endings. On Windows the usual suspects are:

- **Pascal/Lazarus stack** (`fpcupdeluxe`, `fpcup.ini`, IDE saves) — Windows-native, defaults to CRLF
- **PowerShell `Out-File` / `Set-Content`** — default encoding writes CRLF
- **VS Code with `files.eol: "\r\n"`** + a format-all or save-all operation
- **Editors that auto-detect majority line ending** when CRLF appears once and propagate it
- **File sync tools** (OneDrive, Dropbox, robocopy with certain flags) on cross-platform transfers

Git on a fresh Windows install often has `core.autocrlf=true` by default (convert on commit/checkout). If that gets unset and a tool writes CRLF, the mismatch surfaces.

## Fix

The minimal three-step fix that doesn't commit 17K line-ending-only changes:

1. **Add `.gitattributes`** at repo root:
   ```
   * text=auto eol=lf

   *.png binary
   *.jpg binary
   *.pdf binary
   *.exe binary
   *.dll binary
   *.gba binary
   # ... explicit binary markers for anything git might miscategorize
   ```
   This tells git "store LF in the repo; treat CRLF in workdir as equivalent." After staging this file, `git status` immediately stops flagging the CRLF files as modified — git considers them clean.

2. **Stage real work separately**, then `git checkout -- .` to revert the CRLF-noise files in workdir (only safe if confirmed-zero real content diff via step 1's `--ignore-cr-at-eol` check).

3. **Optional physical rewrite**:
   ```bash
   git add --renormalize .
   git commit -m "Normalize line endings to LF"
   ```
   Rewrites every text file's workdir copy to LF in one commit. Noisy in `git log` but produces a clean physical state.

## Why this matters beyond aesthetics

A repo with 17K "modified" files in `git status` is operationally broken: legitimate uncommitted work is invisible inside the noise. `--ignore-cr-at-eol --ignore-space-at-eol` reveals the real diffs (`3 files changed, 84 insertions(+), 2 deletions(-)` in the case that motivated this article — two task edits and a runtime state file). Without that filter, the real work is lost in the noise and at risk of being reverted with `git checkout`.

## The general pattern (cross-domain)

"Symmetric-volume diff" is a useful diagnostic shape beyond git. Any time you see a "change" report where the magnitude of additions exactly matches the magnitude of deletions across a large surface, suspect a representation change rather than a content change. Examples beyond line endings:

- A JSON re-serialization that reorders keys (every key "added" and "deleted")
- A code reformatter that changes indentation style across a file (every line "changed")
- A character encoding round-trip (UTF-8 ↔ UTF-16) showing every byte as different

The fix is always the same shape: locate the canonical representation, declare it in a config (`.gitattributes`, `.editorconfig`, `prettier.config`), and accept that legacy artifacts may stay in the old form until touched.

## Related

- `*text=auto eol=lf` is git's canonical cross-platform setting; see [Git docs: gitattributes](https://git-scm.com/docs/gitattributes#_text)
- For Windows-native workflows that want CRLF in workdir but LF in repo: `core.autocrlf=true` works without `.gitattributes`, but is per-clone (not enforced for collaborators). `.gitattributes` is the durable answer.
- The `git ls-files --eol` command (used above for diagnosis) is one of git's least-known commands but the most useful one for line-ending questions.
- — the single-file form of the same Windows-writes-CRLF root cause (SOPS refuses to match creation rules when `.sops.yaml` has CRLF).

