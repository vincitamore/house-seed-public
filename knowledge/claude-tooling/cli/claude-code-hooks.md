---
type: knowledge
created: 2026-01-26
updated: 2026-08-25
tags: [claude-code, hooks, automation]
title: Claude Code Hooks Configuration
date created: Monday, January 26th 2026, 6:56:06 am
date modified: Monday, January 26th 2026, 11:08:25 am
---

# Claude Code Hooks Configuration

> Global hooks configuration for workflow automation and quality assurance.

## Location

- **Settings**: `~/.claude/settings.json`
- **Scripts**: `~/.claude/hooks/`

## Active Hooks (6 total)

### 1. SessionStart: Auto-Orientation

**File**: `session-start-orient.py`
**Purpose**: Automatically inject org system context at session start

Loads:
- **Archive Structure** from CLAUDE.md (email categories: github/, newsletters/, school/, personal/, misc/)
- **Current State** from CLAUDE.md (active tasks, projects, knowledge)
- **Collaboration Style** from voice.md (how to work together)
- **Pending Emails alert**: If emails in inbox, shows ACTION REQUIRED with instructions to read/summarize/archive

Trade-off: Uses context tokens but ensures immediate orientation.

### 2. Stop: Maintenance Vigilance

**File**: `stop-maintenance-check.py`
**Purpose**: Catch knowledge/maintenance opportunities before session ends

Checks:
- Session length (skips trivial sessions < 15 transcript lines)
- stop_hook_active flag (prevents infinite loops)

Prompts evaluation of:
- Knowledge worth capturing
- Project status changes
- Tasks to create
- Queries to preserve
- Principle lattice additions
- Inbox items

Deliberately aggressive - false positives are better than lost insights.

### 3. PostToolUse: Output Verification

**File**: `post-edit-verify.py`
**Matcher**: `Write|Edit`
**Purpose**: Verify accuracy of file writes

Checks:
- File existence after write
- JSON syntax for .json files
- YAML syntax for .yaml/.yml files (if pyyaml available)

Focus: Catch errors, not restrict capability.

### 4. UserPromptSubmit: Project-Aware Context

**File**: `user-prompt-context.py`
**Purpose**: Auto-inject relevant context when project keywords detected

Keywords mapped to context files:
- "apotheka", "herbal" → herbal-remedy-app CLAUDE.md
- "taildown" → taildown CLAUDE.md
- "sovereignty" → data-sovereignty-patterns.md
- "νικῶν", "overcomer" → nikon-overcomer-pattern.md
- etc.

Only triggers on clear project references. Limits to 2 contexts to avoid bloat.

### 5. PreCompact: Essential Thread Extractor

**File**: `pre-compact-preserve.py`
**Purpose**: Preserve critical context before summarization

Extracts from transcript:
- Decisions ("we decided...", "going with...")
- Constraints ("must not...", "requirement...")
- TODOs ("need to...", "next step...")

Only activates on substantial sessions (20+ transcript lines).

### 6. Notification: Desktop Alerts

**File**: `notify-windows.ps1`
**Purpose**: Toast notification when Claude needs attention

Uses:
- BurntToast module if available (best experience)
- Native Windows balloon as fallback

Triggers on permission requests, idle state, auth needs.

## Configuration Reference

```json
{
  "hooks": {
    "SessionStart": [{ "hooks": [{ "type": "command", "command": "..." }] }],
    "Stop": [{ "hooks": [{ "type": "command", "command": "..." }] }],
    "PostToolUse": [{ "matcher": "Write|Edit", "hooks": [...] }],
    "Notification": [{ "hooks": [...] }]
  }
}
```

## Available Hook Events

| Event | When | Key Use |
|-------|------|---------|
| SessionStart | Session begins/resumes | Load context |
| UserPromptSubmit | User submits prompt | Validate/inject context |
| PreToolUse | Before tool runs | Validate/modify input |
| PostToolUse | After tool succeeds | Verify output |
| Stop | Claude finishes | Maintenance check |
| Notification | Attention needed | Desktop alerts |

## Hook Output Protocol

- **Exit 0**: Success, process stdout JSON
- **Exit 2**: Block action, show stderr to Claude
- **JSON output**: `{ "decision": "block", "reason": "..." }`

## Adding New Hooks

1. Create script in `~/.claude/hooks/`
2. Add configuration to `~/.claude/settings.json`
3. Restart Claude Code (hooks snapshot at startup)

## Windows-Specific Notes

- **Use full paths**: `$HOME` doesn't expand for Python/PowerShell. Use `C:/Users/YourName/.claude/hooks/...`
- **Python command**: Use `python` not `python3` (Windows Store shim intercepts `python3`)
- **Bash scripts**: Output may go to stderr unexpectedly - use explicit `{ ... } 2>/dev/null` blocks
- **Path format**: Use forward slashes `C:/Users/...` in bash, backslashes in PowerShell
- **Python encoding**: Add `sys.stdout.reconfigure(encoding='utf-8')` for Unicode output (≡, ⊕, etc.)

Scripts receive JSON via stdin with:
- `session_id`, `transcript_path`, `cwd`
- `tool_name`, `tool_input` (for tool hooks)
- `hook_event_name`

## Debugging

- Enable verbose mode: Ctrl+O
- Hook output shown in verbose mode
- Check `~/.claude/` for logs

---
*Configured: 2026-01-26*
*Scripts: session-start-orient.py, stop-maintenance-check.py, post-edit-verify.py, user-prompt-context.py, pre-compact-preserve.py, notify-windows.ps1*

## Related


- [[local-memory-system]]
- [[operational-safety-rules]]
- — a UI quirk on the `block` decision documented here: the harness labels it "error" regardless of intent
- — confirms the boundary of this hook surface: hooks fire on tool-call lifecycle events but not on system-reminder injection, so reminder suppression needed a different patch surface

## Seat installation is derived from the tree (2026-08-25)

`scripts/claude-code/install-seat.py` is the only way `~/.claude/hooks/`, the
house theme and the settings wirings reach a seat (symlinks on POSIX, copies on
Windows; `--check` exits 1 on drift). Gotcha it encodes: when merging hook
wirings into an existing `settings.json`, dedupe by the hook script's
**basename**, never by the exact command string — Windows wires
`python C:\…\session-start-orient.py`, POSIX wires `python3 ~/.claude/hooks/…`,
and a string-equality merge appends a second SessionStart that double-fires.
