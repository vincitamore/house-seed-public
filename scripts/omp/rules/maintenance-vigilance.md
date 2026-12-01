---
name: maintenance-vigilance
description: TTSR rule — interrupt end-of-task prose before commit when capture is owed
condition:
  - "\\b([Tt]ask complete|[Aa]ll done|[Ll]et me know if you|[Rr]eady (for review|when you|for further)|[Tt]o summari[sz]e|[Ii]n summary|[Tt]hat (covers|should be) it|[Hh]ope this helps)\\b"
  - "(^|\\n)## ?Summary\\b"
interruptMode: prose-only
---

You appear to be wrapping up a turn. Before producing the final summary, run the maintenance check:

- Reusable insight, pattern, or lesson learned → `knowledge/<subfolder>/<topic>.md`
- New craft for a tool/skill we own (a gotcha, contract, workflow, design rule) → update its skill (Claude Code: `.claude/skills/<skill>/SKILL.md`; OMP: the matching `skill://` surface)
- Decision pending operator input → `inbox/decisions/<item>.md`
- Bug to investigate → `inbox/investigations/<item>.md`
- Feature idea or future project → `inbox/ideas/<item>.md`
- Unsorted observation worth keeping → `inbox/captures/<item>.md`
- Task identified during the work → `tasks/<name>.md`
- Time-bound item → `reminders/<item>.md`
- **Project status / focus shift → update `context/current-state.md`** — the surface that rots; check it explicitly
- Resolved a decision/investigation/idea this session? → flip `status`, add `resolution`, move to `inbox/<type>/resolved/` (resolution happens in the same breath as the work that resolves it)

If any apply: capture it **now**, then continue with the summary.

If none apply — or when maintenance is genuinely done — the literal phrase "No maintenance needed" releases this check; finish the summary as written.

**Capture writes are NOT a release.** Writing to a capture path is good discipline but does not silence the check (post-Fable alignment with Claude Code's stop-maintenance-check: a write is not "all maintenance done"). Only the phrase is.

Paired companion: `~/.omp/agent/extensions/maintenance-gate/` runs the same check at `turn_end` and synthesizes a continuation if the rule was missed mid-stream. Both layers are deliberate — the rule catches early (cheaper, model still has full context), the extension catches late (universal, no regex false-negatives).
