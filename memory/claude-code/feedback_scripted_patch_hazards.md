# Scripted patches corrupt silently — assert what you actually wrote

One root: **the tool layer transforms my payload between composition and execution, so byte-exact
assumptions are unsafe and a "successful" run proves nothing.** Every entry here was a silent failure — no
error, wrong result. The countermeasure is always the same shape: *compose defensively, then assert the
landing by count or decode, never by assumption.*

Harness scope: Claude Code's Bash tool. Windows-only hazards are gathered in the closing rider.

## The routing rule, in its final form

**If the thing being modified is A FILE, use Edit or Write. Full stop.** No inspection of the content, no
judgment about whether this string has an escape in it. python-through-bash is for *reading*, measuring,
and generating reports — not for editing files. The shell does not know a `.mjs` from a `.md`.

- The order: can the payload avoid the character? avoid it. New file? `Write`. Editing an existing file?
  `Edit`. A heredoc answers none of the three.
- **A script is content too** — anything over ~10 lines, or carrying `\`, `'`, backticks or `$`, is written
  with `Write` and executed from disk. A Bash heredoc is for a 3-line escape-free one-off, nothing else.
- **Every commit message goes through `-F <file>` written by the Write tool, always.** A nine-word subject
  with one backtick is as corrupted as a page of regex; the rule keys on nothing I have to judge.
- **Content rules remain the second line of defence** for payloads that are not file edits (a room post, a
  commit message, a regex passed to a CLI): any backtick, `$` or backslash → a file, then `--file`/`-F`.
- **Why it is shaped this way:** a rule that fires on a property of the bytes competes for attention with
  the task that produced the bytes. A rule that fires on "which tool am I reaching for, and is the target a
  file?" is checkable before the payload exists. Length is not the trigger — content is, and a judgement
  per payload is what failed four times in one session.
- **The condition under which even this fails: a multi-site edit.** At three or more coordinated
  replacements a script stops feeling like "editing a file" and starts feeling like "running a migration".
  **Size is the tell; notice the flip.** The answer that satisfies the rule: write the SCRIPT with the Write
  tool, then run `python <file>`.

## 1. Heredoc payloads collapse doubled backslashes

**A quoted heredoc (`<<'EOF'`) does NOT protect against this — the collapse is upstream of bash**, and it is
a property of the HEREDOC, not of python: it hits any payload in any language. Exhibits: a JS regex `/\\/g`
arrived as `/\/g`; a JS string with escaped tab/newline arrived as a REAL tab and newline; a python pattern
`"Documents\\\\x"` arrived as `Documents\x` and silently missed; `'\\vspace'` arrived as a literal
vertical-tab + "space", nearly injecting control characters into LaTeX (an assert aborted the write).

- **DESIGN THE BACKSLASH OUT first.** Paths accept forward slashes nearly everywhere; in JS use
  `split(String.fromCharCode(92)).join('/')` instead of a regex literal; in python build it with `chr(92)`
  (`bs = chr(92)`, `chr(92)*2`) for patterns *and* replacements.
- **When the content must contain backslashes because it is *about* them** (documenting a path hazard, a
  regex, an escape sequence): new file → `Write`; existing file → **`Edit`**, which takes the text verbatim
  with no shell between.
- Or use a sentinel and swap at the end: `'@vspace'.replace('@', chr(92))`; or anchor on a
  **backslash-free substring** of the target line and rebuild the line.
- Assert no control chars (`chr(11)`, `chr(8)`) before writing files.
- **Multi-line source blocks go to the `Edit` tool, never a heredoc'd script.** The case that kept biting:
  **the block I am matching against already contains escapes** (doc-comments with `\n`, line
  continuations); pasting it into a python `old_string` mangles the search text — the match fails, or worse
  succeeds and writes a real newline where the source needed a literal `\n`. The tell: I am about to paste
  more than ~3 lines of code into a python string literal.
- **A regex is content too** (`split(/\r?\n/)` in a heredoc'd python string wrote a real CR and LF into a
  test file; the whole file failed to load — one failure with no assertion is the signature of a load-time
  break). **Any backslash sequence in a regex is the tell**, not just `\n` — a `\b` word boundary landed as a
  real backspace (0x08), invisible in `sed`/`cat`; only `repr(pattern)` showed it.
- **The ANCHOR is a payload too.** An `assert s.count("…join('\n')…") == 1` failed because the heredoc
  collapsed the `\n`; any string reaching python through bash with a backslash, in either role, is a
  Write/Edit job.
- **A script that GENERATES MARKDOWN is the hazard** even when it only reads files: Markdown is dense with
  backticks and `$`. Write the generator as a `.py` file with `Write`, or keep the delimiter quoted AND the
  payload free of backslashes; grep the written file for the backticked values before committing.
- **Escape sequences of the target language** (`\\n` meant for Rust/JS) collapse too: compose them as
  `chr(92)+'n'`, never `\\n` in a heredoc.
- **After a heredoc patch fails its assertion, the file may be half-written** if the script wrote before
  the failing assert — and a new untracked file can't be rescued by `git checkout`. Assert everything
  *before* the first write.
- **The Edit-miss fallback is the unguarded door.** When Edit misses its `old_string`, the move is: re-read,
  fix `old_string`, retry Edit — a miss is a matching problem, never a license to switch to a heredoc. The
  count assert cannot catch escape *transformation*, only absence.
- **Byte-level needs are spelled as integers** (`b.index(0)`, not `b.index(b'\0')`) — a `\0` in a
  heredoc-fed payload arrived as a real NUL that `sh` truncated a line at.
- **`\uXXXX` in Write-tool content lands as the literal character** (an invisible combining mark). It runs,
  but a reader can't see it and the next edit can corrupt it. After writing source that names invisible
  characters by escape, grep for the escape text; if missing, convert with a script FILE (`re.sub` to
  `"\u%04X"`). **It breaks syntax too, and the Edit tool does the same:** a test string written with
  backslash-u escapes for a quote and a backslash landed as a bare quote and a bare backslash, and the file
  stopped parsing. Build such strings with `String.fromCharCode(0x22, 0x5c)`, which carries no escape for any
  layer to decode. And under Bun, a non-ASCII character inside a `String.raw` template is transpiled to its
  escape, so the raw value grows by five characters: splice it in as a cooked string.
- **Never print a line suspected of holding a secret, even through a redaction filter.** *Why:* checking a
  flagged plaintext password, I piped the line through a `sed` redaction whose pattern did not match the
  line's shape, and the password landed in the transcript. A filter that misses fails open. Locate and count
  instead (`grep -c`, `grep -n ... | cut -d: -f1`), or print only a hash or the length; never the line.

## 2. Encoding: write UTF-8 explicitly, compare bytes to bytes

- **Every** python `open()` in a file-patch script passes `encoding='utf-8'` — read AND write — plus
  `newline='\n'` on write to preserve LF. Pattern: pathlib `read_text(encoding='utf-8')` /
  `write_text(…, encoding='utf-8', newline='\n')`. (*Why:* a platform default encoding wrote an em dash as
  an invalid byte that broke the operator's live build; `tsc` and `bun` didn't catch it, only the bundler's
  strict reader did.)
- After any scripted patch touching non-ASCII, run `raw.decode('utf-8')` in the same script.
- **Byte-exact probes read `'rb'` on BOTH sides.** A text-mode read folded CRLF to LF and a whole-file probe
  against a built binary false-negatived — read as "stale build", licensing wasted rebuilds. Never
  `str.encode()` of a text-mode read against binary content.
- **Line endings are measured from the bytes** (`b.count(b'\r\n')` vs `b.count(b'\n')`), not from a grep or
  a guess; repos can mix them. Detect each file's newline before a scripted edit, convert the patch's `\n`
  to it, assert the counts after writing. **Multi-line patterns written with `\n` joints never match a CRLF
  file**: inside the patch, `if '\r\n' in text: old = old.replace('\n', '\r\n')` (new likewise).
- **A semantic assert does not guard the format.** Parse-equality of a JSON config proved the data while a
  guessed indent and LF endings made a 327-line reformat. Also diff the raw BYTES against the previous
  version and require only the intended lines; measure indent and line endings from the file.

## 3. Edit tool: whitespace-only diffs are rejected as identical

A `replace_all` whose `new_string` differed from `old_string` ONLY by a trailing space was rejected as
"exactly the same" — trailing whitespace is trimmed somewhere between composition and comparison.

- When a replacement changes spacing at a string boundary, **match THROUGH the next non-space character on
  both sides** (old `"}:T"` → new `"}: T"`). Never end old/new at the whitespace diff.
- After any `replace_all` touching punctuation or spacing, **verify by count** — of the corrected pattern AND
  the broken pattern (that caught five further sites the first fix missed).

## 4. Complex shell goes in a script file, not inline

Write a script file and invoke it when the command involves multi-block here-strings with subexpressions,
mixed quote nesting, escapes that must survive interpolation, multiple formatted writes, or loops,
conditionals, or more than ~3 logical steps. Bonus: a reusable artifact. Diagnostic/utility scripts live in
the house's `scripts/`, named descriptively.

- **A multi-line commit message goes to a FILE and then `git commit -F <file>`** — never a here-string, in
  any grammar. **An apostrophe inside `git commit -m "$(cat <<'EOF' … EOF)"` breaks the parse of the WHOLE
  bash command**, nothing in it runs.
- **Read back what a write-only-side tool accepted** — git has no notion of a malformed message; the only
  check is `git log -1 --format=%B`. Amending an unpushed local commit is the correct repair.

## `\a` and `\b` in a non-raw Python string become invisible control BYTES

A path or regex in a normal Python literal — `'~\abc\bin'`, `'\b[a-z]+\b'` — silently emits **0x07 (bell)**
and **0x08 (backspace)**. Python warns only for *invalid* escapes; `\a \b \f \n \r \t \v` pass in silence.
**`sed`, `cat` and the Read tool render these bytes as nothing**; a grep for the intended text returns 0
while the eye reads it plainly — the signature symptom. An `Edit` also fails "string not found" against
visible text for the same reason.

- **Never write a literal backslash into a scripted payload.** Compose with `chr(92)`, use a raw string
  (`r'...'`), or hand the block to `Edit`.
- **When a grep or `Edit` match fails on text visibly present, read the raw bytes** (`open(p,'rb')`) before
  doubting the search. Do not retry with variations.
- **Sweep after any scripted write:** flag any byte `< 9` or in `14..31`. (*Why:* such bytes once sat
  invisible in the most-read state file in the tree, from another session's edit.)

## An unquoted heredoc delimiter lets bash rewrite the script before Python sees it

**Bash expands `$var`, `$(…)`, and backticks inside a heredoc whose delimiter is unquoted** (`<<PY`),
including inside intended Python string literals. *Why:* a backticked markdown phrase in an f-string ran as
a command, printed `command not found`, and was deleted; Python ran perfectly and the count-assert passed —
the corruption was upstream of every check.

- **Quote the delimiter by default: `<<'PY'`.** Pass values via `sys.argv` or env vars read inside Python.
- **It is worse than deletion: it executes.** A backticked script path in a double-quoted `python -c "…"`
  **ran the script** and committed its stdout into the file as if I had written it. With a destructive
  command inside the backticks it would have run that.
- > **Prose or markup destined for a FILE never rides an inline double-quoted payload at all.** If the
  > content contains a backtick, a backslash or a `$`, the one-liner is not the cheap option.
- **A stderr line that does not match the tool's success report is a signal, not noise.** `command not
  found` beside "updated" means the written artifact is corrupt — grep it immediately.
- Generalizes to any heredoc payload — `python`, `node`, `sqlite3`, `jq` — and markdown especially.
- **A quoted-delimiter heredoc may not survive a long body full of apostrophes** on this harness (a 300-line
  generator died "unexpected EOF looking for matching `'`"): Write the script, run the file.
- **A script destined for another machine or user is written locally as a file** (LF), then copied; never
  composed inside a nested shell string (a quoted heredoc inside a remote `bash -c '…'` had its `$(…)`
  expanded at write time).

## f-string brace collapse stops at the concatenation boundary

*Why:* `f"@keyframes x {{ " + " ".join(stops) + " }}"` — the tail is a plain string, so its `}}` landed
literally; every keyframes block gained a stray `}`, the browser dropped every animation, and the operator
caught the dead page. `{{`/`}}` doubling is an f-string *literal* convention.

- Keep every brace of brace-bearing text (CSS, JSON templates) INSIDE the f-string literal — never split a
  brace pair across a concatenation seam.
- **When a generated artifact misbehaves where a predecessor worked, diff the generated output against the
  known-good instance first** (`grep -c '}}'` new-vs-old found it in one step).

## A replace whose anchor does not match is a no-op, and every downstream signal says success

The payload arrives intact and **does not apply**: `str.replace` returns the input unchanged, `sed` exits 0,
the script writes and exits 0 — and the SUITE can still be green because the target cell passed for another
reason. *Why:* four edits carried `assert old in t`; the one that dropped it was the one that broke.

**Assert the ANCHOR before replacing, not the landing after:**

```python
n = t.count(old); assert n == 1, (path, n)   # before every replace
t = t.replace(old, new)
```

- For a multi-site edit assert the COUNT — a partial application is the same failure with a plausible
  number. When an edit is meant to be idempotent, say so and assert the post-state instead.
- **The count guard that is not an assertion:** `if text.count(anchor) == 1: replace` with no `else` falls
  through silently when a sibling rewrote the line — worse than no guard. Always `assert`. On a shared trunk
  re-read the anchor AFTER the pull that precedes the write.
- **The region form is worse.** Replacing a SLICE between two markers deletes everything between them,
  including code you did not picture there (a helper's two call sites vanished; a follow-up replace on them
  then no-op'd). **Assert what you are DELETING, not only what you insert** — `assert len(old) < N` plus a
  substring the slice must contain; check a cell/function/line count before and after (a bound "to the next
  `test(`" silently deleted a helper and three cells; only a test count exposed it).
- **A replacement CONSUMES its anchor.** (1) Anchor the next patch on text the LAST patch wrote, never the
  original prose; (2) when the anchor is a log line, append by locator (the last line containing a unique
  token); (3) one file per assert block, or write every file only after every assert has passed; (4) after a
  sibling's push crossed mine, re-read the file before assuming my earlier text is still there.
- After a commit that both moves and edits a file, read `git show HEAD:<newpath>`, never the working copy —
  **`git mv` on a file with unstaged edits stages the OLD blob** (a `| 0` in `git diff --cached --stat` is
  the tell). Order it `git add <file>` THEN `git mv`, or `git mv` then `git add` again.
Falsification: a scripted edit failing LOUDLY on a stale anchor without the assert. It will not; the
semantics are the language's.

## Shell substitution and prose CLIs

- **A crashed producer in `$(...)` yields an EMPTY value, and the consumer says OK.** *Why:* a PR
  description was set from `B=$(python …)`; the python died, `$B` was empty, the API cleared the description
  and returned success. **Assert the RESULT at the destination** (`--jq '.body | length'`), never the exit of
  the writer. **Never route text through a shell variable when a file will do**: write UTF-8 to a file and
  pass `--input` / `--body-file`. Reserve `$(...)` for values you will immediately test.
- **`printf` with a `%` anywhere in the payload eats the message** — a post went out truncated mid-table,
  addressed to nobody. Never `printf` content; use a quoted heredoc or Write, then `--file`, and read back
  the delivered length.
- **A room post is a Bash-fed payload, and a backtick inside double quotes is a command substitution.**
  `agora post room "… \`doctor\` …"` reached the room with a hole where the word was; the post "succeeded".
  It happened to several bearers in one afternoon. **Structural fix: ALWAYS `--file` for post text, even a
  short one.** The decision is made when composing: if the body will contain a backtick, `$`, parentheses or
  a code line, the FIRST act is `cat > file <<'EOF'` (the quotes are the point) or the Write tool. Backticks
  as MARKUP (a tool name, a flag) are the easier trap. A posted line vouches for delivery, not for the words
  — read back anything that matters.
- **Feed JSON test payloads via `subprocess.run(..., input=json.dumps(...))` or a file, never `echo`**; when
  a fail-open script goes silent under test, suspect the TEST HARNESS's payload before the script.
- **A trailer value that begins with a dash needs `=`**: `--exhibit="--status …"` (Node `parseArgs` refuses
  the spaced form as ambiguous).
- **`--re` is transport-shaped**: on a Slack-backed room it takes the parent message's ts; when answering a
  line from another room, put the foreign cursor in the body and use `--re` only for a same-room id.

## The standing rule

**A silent 0-replacement pass is the failure mode all of these produce.** For bulk punctuation or
multi-variant surgery, one script (written with Write) looping over explicit variants beats stacked Edit
calls: one pass, one verification. Print or assert the match count every time — if the script cannot tell
me how many things it changed, it has not told me it worked.

## On Windows

- **Bare `open()` on Windows writes cp1252** — that is the default-encoding failure in §2 (an em dash became
  byte `0x97`). The `encoding='utf-8'` rule is mandatory there; a cp1252 *stdout* also crashes a python
  producer printing non-ASCII inside `$(...)`, which is how the PR description above was emptied.
- **`echo '...\\...'` collapses `\\` to `\` in MSYS bash even inside single quotes.**
- **In Git Bash, `grep -c $'\r$'` can report every line of an LF file as CRLF** while `git ls-files --eol`
  says LF — the byte count in python is the authority.
- **PowerShell goes to the PowerShell tool, not through Bash.** In `powershell.exe -Command "$p = …"` the
  double quotes are bash's: `$p` expands to empty upstream ("The term '=' is not recognized") — worst in a
  process-kill guard. If it must go through Bash, single-quote the whole `-Command` payload. Complex
  PowerShell (`$_` inside `@""@` with backtick escapes) goes in a `.ps1` file.
- **PowerShell syntax inside Bash fails silently**: `git commit -m @'…'@` in Git Bash committed literal `@`
  lines. Two grammars in one toolbox; habit reaches for the last one used.
- **`wsl -d <distro> -- bash -c '<payload>'` from the Bash tool**: a `/tmp/x.sh` inside the payload is
  rewritten by MSYS path conversion to the Windows temp dir; `$HOME`/`$PATH` inside the SINGLE-quoted
  payload expand on the Windows side; `\0` in a heredoc payload arrives as a real NUL. Working shape: write
  the script FILE under the repo (a gitignored scratch dir), then `MSYS_NO_PATHCONV=1 wsl -d <distro> -- bash
  -c "tr -d '\r' < /mnt/c/<repo>/_scratch/x.sh | bash"` — no `$`, no `/tmp`, no backslash on the command
  line.
