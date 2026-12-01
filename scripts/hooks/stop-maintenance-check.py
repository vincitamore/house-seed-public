#!/usr/bin/env python3
"""
Stop hook: Maintenance vigilance check

Evaluates whether the session produced anything that should be captured
before allowing Claude to stop. Deliberately aggressive - easier to
dismiss a false positive than to recover lost insights.
"""

import json
import sys
import os
import re
import glob


AGORA_NO_MAINTENANCE_MARKER = "<!-- agora:no-maintenance -->"
RELEASE_PHRASE = "No maintenance needed"


def _response_message_text(payload) -> str:
    """Join the text blocks from a Codex response_item message payload."""
    parts = []
    for item in payload.get("content") or []:
        if isinstance(item, dict) and isinstance(item.get("text"), str):
            parts.append(item["text"])
    return "".join(parts)


def _is_agora_delivery(text: str) -> bool:
    """An Agora delivery envelope names itself on one of its first lines.

    The watch prefixes the delivery with an `[Agora origin message id: ...]` line, so
    the `[Agora delivery;` header is the first OR second line, never reliably the
    first character of the message; a prefix test on the whole text missed every
    delivery once that line existed (measured 2026-09-09, Codex seats).
    """
    for line in text.lstrip().splitlines()[:3]:
        if line.lstrip().startswith("[Agora delivery;"):
            return True
    return False


def agora_no_maintenance_turn(transcript_content: str) -> bool:
    """Recognize one explicitly marked, tool-free Codex Agora receipt turn.

    Codex Desktop's Agora watcher is normally resident for the whole session,
    so watcher lifetime is the wrong suppression boundary: real work can occur
    while it remains armed. The queue envelope instead asks Codex to append a
    private marker only to a receipt-only final answer. We independently verify
    that the nearest user message is an Agora delivery and that no tool call
    occurred in the turn. Any ambiguity keeps the maintenance check enabled.
    """
    events = []
    for line in transcript_content.splitlines():
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            event = json.loads(line)
        except Exception:
            continue
        if isinstance(event, dict):
            events.append(event)

    final_index = None
    for index in range(len(events) - 1, -1, -1):
        event = events[index]
        if event.get("type") != "response_item":
            continue
        payload = event.get("payload") or {}
        if (
            payload.get("type") == "message"
            and payload.get("role") == "assistant"
            and payload.get("phase") == "final_answer"
        ):
            text = _response_message_text(payload).rstrip()
            if not text.endswith(AGORA_NO_MAINTENANCE_MARKER):
                return False
            final_index = index
            break
    if final_index is None:
        return False

    user_index = None
    for index in range(final_index - 1, -1, -1):
        event = events[index]
        if event.get("type") != "response_item":
            continue
        payload = event.get("payload") or {}
        if payload.get("type") == "message" and payload.get("role") == "user":
            if not _is_agora_delivery(_response_message_text(payload)):
                return False
            user_index = index
            break
    if user_index is None:
        return False

    for event in events[user_index + 1:final_index]:
        if event.get("type") != "response_item":
            continue
        payload = event.get("payload") or {}
        payload_type = payload.get("type")
        if isinstance(payload_type, str) and (
            payload_type.endswith("_call") or payload_type in {"function_call", "tool_call"}
        ):
            return False
    return True


def get_documented_cross_cutting(org_dir: str) -> set:
    """Parse knowledge/README.md to find files documented as cross-cutting."""
    readme_path = os.path.join(org_dir, "knowledge", "README.md")
    if not os.path.exists(readme_path):
        return set()

    try:
        with open(readme_path, 'r', encoding='utf-8') as f:
            content = f.read()

        # Find "## Root Level" or "## Cross-cutting files at the root" section
        import re
        root_match = re.search(
            r'## (?:Root Level|Cross-cutting files at the root)\n(.*?)(?=\n## |\Z)',
            content,
            re.DOTALL,
        )
        if not root_match:
            return set()

        section = root_match.group(1)
        # Extract filenames from backticks (`filename.md`) or wikilinks (`[[knowledge/slug]]`)
        filenames = set(re.findall(r'`([^`]+\.md)`', section))
        for slug in re.findall(r'\[\[(?:knowledge/)?([^\]|#]+?)(?:\.md)?(?:[|#][^\]]*)?\]\]', section):
            base = slug.strip().split('/')[-1]
            if base:
                filenames.add(f"{base}.md")
        return filenames
    except:
        return set()


def check_kb_organization(org_dir: str) -> list:
    """Check for KB files at root that might need organization.

    Excludes files documented as intentionally cross-cutting in README.md.
    """
    knowledge_dir = os.path.join(org_dir, "knowledge")
    if not os.path.exists(knowledge_dir):
        return []

    # Get files explicitly documented as cross-cutting
    documented_cross_cutting = get_documented_cross_cutting(org_dir)

    root_files = []
    for entry in os.scandir(knowledge_dir):
        if entry.is_file() and entry.name.endswith('.md'):
            if entry.name not in documented_cross_cutting and entry.name != 'README.md':
                root_files.append(entry.name.replace('.md', ''))

    return root_files


def detect_org_from_data(data):
    """The house root for this stop, or None outside every house.

    Prefer the transcript path to cwd: os.getcwd() drifts when Bash tool
    invocations cd into sibling trees, which silently routed stops to the wrong
    tree. Claude Code writes transcripts under ~/.claude/projects/<slug>/,
    where <slug> is the project path with every non-alphanumeric character
    flattened to '-' (`-home-me-src-house`; on Windows the drive letter leads);
    hook_log.house_root recovers the project path from the slug and resolves
    the house by its markers (CLAUDE.md beside tasks/), whatever its name.

    Cursor CLI/IDE also fires this hook, and its transcript paths live under
    ~/.cursor/projects/ where the slug may not decode. Fall through to the
    workspace roots Cursor puts on stdin, then the payload's cwd (Codex
    transcripts live under ~/.codex/sessions and carry no project path), then
    the process cwd.
    """
    from hook_log import house_root
    root = house_root(data.get("transcript_path") or data.get("transcriptPath") or "")
    if root:
        return root
    for wsroot in data.get("workspace_roots") or []:
        root = house_root(str(wsroot))
        if root:
            return root
    root = house_root(str(data.get("cwd") or ""))
    if root:
        return root
    return detect_org()


def detect_org():
    """cwd-based routing, the last fallback: HOUSE_ROOT or the nearest house
    above the process cwd. None outside every house, and then the hook stays
    quiet."""
    from hook_log import house_root
    return house_root(os.getcwd())


def _root_segment_pattern(org_dir: str) -> str:
    """A regex for the house root as it appears in a transcript path: its last
    two components (the root's parent and the root), separators [/\\]+. Two
    components, not the whole path, so a drive-letter case, a short-name alias
    or a slash style still matches."""
    norm = os.path.normpath(org_dir).replace('\\', '/').rstrip('/')
    parts = [p for p in norm.split('/') if p and not p.endswith(':')][-2:]
    return r'[/\\]+'.join(re.escape(p) for p in parts)


def session_performed_maintenance(transcript_content: str, org_dir: str = None) -> bool:
    """Semantic check — did this session already write to the house's capture
    categories (inbox, tasks, knowledge, context, queries, reminders,
    forge/*) or invoke vitrum CLI write verbs? If yes, no need to nag.
    (The examen MCP retired 2026-07-03; org writes now arrive either as
    direct file writes or as `vitrum <family> <verb>` Bash commands.)

    Scans the WHOLE transcript. History: 10KB tail → false negatives
    (2026-06-09) → 50KB tail → still 0-for-3 false negatives on 2026-06-11
    (a long session's tool results evict capture evidence from any fixed
    tail). The docstring's own semantic is "did this SESSION capture" —
    so scan the session. A session that captured once is released for its
    remaining stops by design.

    Two pattern fixes from the same incident
    (inbox/investigations/stop-maintenance-check-missed-session-capture-writes-2026-06-11):
    - `context` was missing from the folder list, so current-state updates
      — explicitly named in the prompt as a release path — never released.
    - Patterns are now house-rooted (the resolved root's path segment is
      required; see _root_segment_pattern):
      the bare `[/\\\\]tasks[/\\\\]` form also matched harness background-task
      output reads under Temp/claude/<proj>/<session>/tasks/ — a latent
      false-positive that would release the check on any background Read.
    Conservative remains: false-negative (over-nag) preferred to
    false-positive (silent lossage) — but the detector must at least match
    its own prompt's list."""
    # Separators are [/\\]+ (one-or-more), NOT [/\\]: transcript JSONL stores
    # Windows paths JSON-escaped, so each separator is literally two chars
    # ("opus\\tasks") — a single-char class fails between adjacent required
    # segments. Caught by the known-true test case during the 2026-06-11 fix.
    capture_path_patterns = []
    if org_dir:
        seg = _root_segment_pattern(org_dir)
        capture_path_patterns = [
            r'"file_path"\s*:\s*"[^"]*[/\\]+' + seg + r'[/\\]+(?:inbox|tasks|knowledge|queries|reminders|context)[/\\]+',
            r'"file_path"\s*:\s*"[^"]*[/\\]+' + seg + r'[/\\]+forge[/\\]+(?:proposals|handles|output|sessions)[/\\]+',
        ]
    # vitrum CLI write verbs (replaced the retired examen MCP tool list
    # 2026-07-03): org writes ride Bash, so match a command field.
    # The verb must follow the binary (optional flags allowed). A 160-character
    # gap across the whole transcript matched the regula skill: JSONL stores
    # newlines as the two characters \n, so [^"\n] walks straight through the
    # verb table. Reading that skill was reported as a capture write
    # (2026-09-21).
    cli_write_pattern = (
        r'"command"\s*:\s*"[^"]{0,400}\b'
        r'(?:vitrum|regula)(?:\.exe)?(?:\s+--[A-Za-z0-9][\w-]*){0,8}\s+'
        r'(?:inbox\s+(?:capture|promote|resolve|archive|move)'
        r'|task\s+(?:create|update|complete|pause|block)'
        r'|knowledge\s+(?:create|update)'
        r'|reminder\s+(?:create|update|complete|snooze|dismiss))\b'
    )
    import re as _re
    for pat in capture_path_patterns:
        if _re.search(pat, transcript_content, _re.I if os.name == 'nt' else 0):
            return True
    if _re.search(cli_write_pattern, transcript_content):
        return True
    return False


def watch_mode_active(data) -> bool:
    """Session-scoped watch-mode sentinel — suppresses the capture prompt for
    declared long-running monitor sessions (e.g. an overnight network watch
    that re-arms a background cycle every ~9 min; each re-arm turn fired the
    full prompt — observed 2026-06-10, a network storm guard) AND for declared
    orchestration flights (e.g. subagent judge waves where every wave-landing
    turn is a stop — observed 2026-07-02, vinculum full-corpus run; operator
    requested the suppression). Same discipline for both: the agent arms it
    when entering the declared mode, removes it at stand-down, and does the
    session's REAL maintenance at natural boundaries regardless — the
    sentinel silences the nag, never the discipline.

    Sentinel: <transcript_path minus extension>.watch-mode
    - Session-scoped by construction (named after the transcript), so a stale
      sentinel can never suppress a different session's checks.
    - Max age 12h: an overnight watch stays quiet; a forgotten sentinel
      self-expires. Touch the file to refresh.
    - The agent creates it when entering a declared watch and removes it when
      the watch ends. Capture writes behave normally; only the nag is
      suppressed. Mercury heartbeat stimulation is NOT suppressed.
    """
    tp = data.get("transcript_path") or ""
    if not tp:
        return False
    base, _ext = os.path.splitext(tp)
    sentinel = base + ".watch-mode"
    try:
        if not os.path.exists(sentinel):
            return False
        import time
        return (time.time() - os.path.getmtime(sentinel)) < 12 * 3600
    except Exception:
        return False


# Tools that read and never change house state. A delivery turn that used only
# these (or none) is "nothing for me", and the checklist has nothing to catch.
_READ_ONLY_TOOLS = {"Read", "Grep", "Glob", "TaskOutput", "ListMcpResourcesTool", "ReadMcpResourceTool", "WebFetch", "WebSearch", "ToolSearch", "ListAgents"}
# Shell commands that only read (or only speak to the room). Anchored at the start of the
# command; anything else run through a shell counts as work.

def _read_only_shell_pattern():
    import re as _re
    global _read_only_shell_pattern_cache
    try:
        return _read_only_shell_pattern_cache
    except NameError:
        pass
    _read_only_shell_pattern_cache = _re.compile(
        r"^\s*(?:cd\s+\S+\s*&&\s*)?(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)*(?:"
        # agora by any spelling of its invocation: the linked bin, or the repo-local
        # build under node/bun (the form the Codex seat and anyone working in the repo
        # uses), optionally behind an env-assignment run (the SKILL.md §4 prefix recipe).
        r"(?:agora|(?:node|bun)\s+\S*bin[/\\]agora\.mjs)\s+(?:read|who|doctor|post|session\s+--list|status|schema)|"
        r"cat|ls|head|tail|wc|grep|rg|find|sed\s+-n|awk|echo|printf|sleep|"
        r"git\s+(?:log|status|show|diff|branch|fetch|rev-parse|ls-files|worktree\s+list)|"
        r"gh\s+(?:pr\s+(?:view|checks|diff|list)|run\s+(?:list|view)|issue\s+(?:view|list)|api)|"
        r"python(?:3)?\s+-c|curl\s+-s"
        r")"
    )
    return _read_only_shell_pattern_cache


def _watch_arm_pattern():
    """Re-arming the room watch that delivered this turn. A resident's delivery turn ends by
    re-arming (a background `agora watch` that exits 42 on the next delivery, or a harness
    Monitor wrapping one), and counting that as work fired the checklist on every wake: 287
    maintenance turns in three days on one resident whose Monitor expired every 30 minutes
    (measured 2026-09-24). Only a plain arm qualifies: env prefixes (POSIX or PowerShell), then
    `agora watch`, with no `--once` (a one-shot read that moves the cursor) and no chaining."""
    import re as _re
    global _watch_arm_pattern_cache
    try:
        return _watch_arm_pattern_cache
    except NameError:
        pass
    _watch_arm_pattern_cache = _re.compile(
        r"^\s*(?:cd\s+\S+\s*&&\s*)?"
        r"(?:(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)|(?:\$env:[A-Za-z_][A-Za-z0-9_]*\s*=\s*\"[^\"]*\"\s*;\s*))*"
        r"(?:agora|(?:node|bun)\s+\S*bin[/\\]agora\.mjs)\s+watch\s+(?!.*--once)[^;&|<>`$]*$"
    )
    return _watch_arm_pattern_cache


def _is_watch_arm(command: str) -> bool:
    return bool(_watch_arm_pattern().match(command.strip()))


def last_turn_was_idle_delivery(transcript_content: str) -> bool:
    """True when the most recent user turn was a background-task delivery (a watch
    wake, not a person) and every tool call since it only read. Then the stop is the
    end of a "nothing for me" turn and the checklist has nothing to catch.

    Any Write/Edit, any shell command outside the read-only set, any agent dispatch,
    or a human prompt makes the turn work, and the gate fires as usual even while a
    watch-mode sentinel exists. The sentinel says "a watch is armed"; this says "this
    particular turn did nothing". Suppression needs both (2026-09-03: blanket
    suppression let uncommitted evidence files and a retracted claim in current-state
    slip past the gate on a watch session that did real work between deliveries).
    """
    last_user = None
    tools_since = []
    for line in transcript_content.splitlines():
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            entry = json.loads(line)
        except Exception:
            continue
        kind = entry.get("type")
        if kind == "response_item":
            payload = entry.get("payload") or {}
            payload_type = payload.get("type")
            if payload_type == "message" and payload.get("role") == "user":
                last_user = _response_message_text(payload)
                tools_since = []
            elif isinstance(payload_type, str) and (
                payload_type.endswith("_call") or payload_type in {"function_call", "tool_call"}
            ):
                # Codex does not expose a stable read-only grammar here. A tool call is work unless
                # the explicit one-turn marker independently proves otherwise.
                tools_since.append((payload.get("name") or payload_type, payload.get("input") or {}))
            continue
        if kind == "user":
            msg = entry.get("message") or {}
            c = msg.get("content")
            if isinstance(c, list):
                # a tool_result-only user entry is the harness returning a tool's output, not a turn
                if c and all(isinstance(x, dict) and x.get("type") == "tool_result" for x in c):
                    continue
                text = " ".join(x.get("text", "") for x in c if isinstance(x, dict) and x.get("type") == "text")
            else:
                text = c if isinstance(c, str) else ""
            last_user = text
            tools_since = []
        elif kind == "assistant":
            msg = entry.get("message") or {}
            for block in msg.get("content") or []:
                if isinstance(block, dict) and block.get("type") == "tool_use":
                    tools_since.append((block.get("name") or "", block.get("input") or {}))
    if last_user is None or ("<task-notification>" not in last_user and not _is_agora_delivery(last_user)):
        return False
    return _tools_only_read(tools_since)


def _tools_only_read(tools_since, allow_post=False) -> bool:
    """True when every tool call in the turn only read or re-armed a watch; with allow_post, an
    `agora post` room reply also counts as no work (a dispatch worker's answer)."""
    pattern = _read_only_shell_pattern()
    for name, inp in tools_since:
        if name in _READ_ONLY_TOOLS:
            continue
        if name in ("Bash", "PowerShell", "Monitor") and _is_watch_arm(str(inp.get("command", ""))):
            continue
        if allow_post and name in ("Bash", "PowerShell") and _is_agora_post(str(inp.get("command", ""))):
            continue
        if name in ("Bash", "PowerShell"):
            command = str(inp.get("command", ""))
            if pattern.match(command) and not any(tok in command for tok in ("git commit", "git push", "gh pr create", "gh pr comment", "gh issue", " > ", ">>", "rm ", "mv ", "cp ")):
                continue
            return False
        return False
    return True


def _is_agora_post(command: str) -> bool:
    """A room reply (`agora post ...`, optionally after writing the reply file in /tmp): the
    resident's answer, not work on the house."""
    import re as _re
    # the reply body written to a /tmp file by heredoc is the answer's text, not a command
    rest = _re.sub(r"cat\s+>\s*/tmp/\S+\s*<<-?\s*['\"]?(\w+)['\"]?\n.*?\n\1[ \t]*(?:\n|$)", "\n",
                   command.strip(), flags=_re.S)
    parts = [p.strip() for p in _re.split(r"\s*(?:&&|;|\n)\s*", rest) if p.strip()]
    if not parts or not _re.match(r"^(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)*agora\s+post\s", parts[-1]):
        return False
    return all(p.startswith("cd ") for p in parts[:-1])


def resident_worker_read_only(transcript_content: str) -> bool:
    """A dispatch worker (residents/lib/dispatch.mjs sets HOUSE_RESIDENT_WORKER=1) runs one headless
    turn per thread wake. When that turn only read and replied in the room, there is nothing for the
    checklist; a turn that wrote, committed or pushed gets the full check like any session."""
    if os.environ.get("HOUSE_RESIDENT_WORKER") != "1":
        return False
    tools_since = []
    for line in transcript_content.splitlines():
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            entry = json.loads(line)
        except Exception:
            continue
        kind = entry.get("type")
        if kind == "user":
            c = (entry.get("message") or {}).get("content")
            if isinstance(c, list) and c and all(isinstance(x, dict) and x.get("type") == "tool_result" for x in c):
                continue
            if entry.get("isMeta"):
                continue
            tools_since = []
        elif kind == "assistant":
            for block in (entry.get("message") or {}).get("content") or []:
                if isinstance(block, dict) and block.get("type") == "tool_use":
                    tools_since.append((block.get("name") or "", block.get("input") or {}))
    return _tools_only_read(tools_since, allow_post=True)


def stop_already_continuing(data) -> bool:
    """One checklist per turn.

    Claude sends stop_hook_active. Grok's command-hook wire sends
    stopHookActive and does not alias the snake_case name (user-guide
    10-hooks.md). Missing that key re-blocked the same turn after every
    release: three fires on 2026-09-21, prompt 6fd9b383.
    """
    for key in ("stop_hook_active", "stopHookActive"):
        value = data.get(key)
        if value is True or value == 1:
            return True
    return False


def release_phrase_stated(data, transcript_content: str) -> bool:
    """The conscious release, from the answer itself or the recent transcript.

    Grok puts the final answer in lastAssistantMessage. The transcript tail
    is not a substitute: updates.jsonl ends on a multi-kilobyte event line,
    and that tail did not contain the phrase after it had been said.
    """
    for key in ("lastAssistantMessage", "last_assistant_message"):
        message = data.get(key)
        if isinstance(message, str) and RELEASE_PHRASE in message:
            return True
    recent = transcript_content[-2000:] if len(transcript_content) > 2000 else transcript_content
    return RELEASE_PHRASE in recent


def headless_unit() -> bool:
    """Dispatched headless units (grok-dispatch) carry HOUSE_HEADLESS_UNIT=1.
    Their record is the report file the dispatcher requires, and their brief
    forbids writes outside it, so the capture checklist does not reach them:
    measured 2026-10-07 over 336 unit outputs, it produced 0 captures and
    appended the release phrase to 46 deliverables. They get one in-scope
    redirect instead (HEADLESS_REASON). Interactive sessions in every harness
    never set the signal and keep the full check.
    """
    return os.environ.get("HOUSE_HEADLESS_UNIT") == "1"


HEADLESS_MARKER = "[report checked]"  # grok-dispatch.ts strips it from finalAnswer

HEADLESS_REASON = (
    "Before you finish: if this unit learned anything reusable that your report does not yet "
    "hold (a gotcha, a surprising fact, a follow-up worth doing), add it to the report's "
    "Decisions, Deferrals or Open questions now. Edit only your report; write no other file, "
    "and write no text about this check. "
    "Then end your turn by writing exactly " + HEADLESS_MARKER + " and nothing else: your earlier "
    "reply already stands and the dispatcher strips the marker."
)


def bench_run() -> bool:
    """Model-comparison runs (scripts/model-bench) carry HOUSE_BENCH=1: the answer under test must be the
    model's own, so the house maintenance prompt never reaches it, in any harness. Measured 2026-10-07: without
    this, a Codex unit's final message was the release phrase instead of its answer."""
    return os.environ.get("HOUSE_BENCH") == "1"


def main():
    if bench_run():
        sys.exit(0)

    try:
        data = json.load(sys.stdin)
    except json.JSONDecodeError:
        sys.exit(0)

    # If already continuing from stop hook, don't block again
    if stop_already_continuing(data):
        sys.exit(0)

    # Check transcript length - don't nag on trivial sessions
    transcript_path = data.get("transcript_path") or data.get("transcriptPath")
    if not transcript_path or not os.path.exists(transcript_path):
        sys.exit(0)

    try:
        with open(transcript_path, 'r', encoding='utf-8') as f:
            content = f.read()
            line_count = content.count('\n')
    except:
        sys.exit(0)

    # Trivial session threshold - don't nag on quick interactions
    if line_count < 15:
        sys.exit(0)

    # Headless units: one in-scope redirect into the report, once per turn (the
    # stop_hook_active guard above stops a loop); no Mercury wake, since a unit is
    # not operator activity, and no release phrase is asked for.
    if headless_unit():
        report = os.environ.get("HOUSE_HEADLESS_REPORT")
        reason = HEADLESS_REASON + (f" Your report is {report}." if report else "")
        print(json.dumps({"decision": "block", "reason": reason}))
        sys.exit(0)

    if release_phrase_stated(data, content):
        sys.exit(0)

    org_dir = detect_org_from_data(data)
    if not org_dir or not os.path.exists(org_dir):
        sys.exit(0)

    # Stimulate Mercury's heartbeat regardless of block outcome, in a house
    # that runs Mercury. Mercury watches ${org_root}/instruments/mercury/
    # mercury.wake and treats any touch as operator stimulus. Without this,
    # sessions silently fail to keep Mercury awake and it dreams mid-conversation.
    from datetime import datetime as _dt
    wake_path = os.path.join(org_dir, "instruments", "mercury", "mercury.wake")
    if os.path.isdir(os.path.dirname(wake_path)):
        try:
            with open(wake_path, 'w') as f:
                f.write(_dt.now().isoformat())
        except Exception:
            pass

    # Watch-mode sentinel: declared monitor sessions skip the prompt
    # (checked after the Mercury wake write so the heartbeat still fires).
    if watch_mode_active(data) and last_turn_was_idle_delivery(content):
        sys.exit(0)
    if resident_worker_read_only(content):
        sys.exit(0)

    # A permanent Codex Agora watch is not itself a reason to suppress
    # maintenance. Release only one explicitly marked receipt-only Codex
    # delivery turn, after verifying that the turn invoked no tool.
    if agora_no_maintenance_turn(content):
        sys.exit(0)

    # The reflection at every long stop IS the discipline — do NOT auto-release just because
    # a file was written. The old `if session_performed_maintenance(content): sys.exit(0)` gate
    # conflated "captured anything" with "did ALL maintenance"; post-Fable (no model reliably
    # self-maintaining) it silenced the ritual entirely and current-state.md rotted for weeks.
    # Fire on every long stop; the conscious `No maintenance needed` declaration (top of main)
    # is the only release. Capture detection is kept as a SOFT acknowledgment, not a gate.
    captured = session_performed_maintenance(content, org_dir)

    root_kb_files = check_kb_organization(org_dir)
    kb_warning = ""
    if root_kb_files:
        kb_warning = f"\n\n**KB Organization Alert:** {len(root_kb_files)} file(s) at knowledge root — move to subfolder or document in knowledge/README.md under '## Root Level'. Files: {', '.join(root_kb_files[:5])}{'...' if len(root_kb_files) > 5 else ''}"

    captured_note = (
        "\n\n(You already wrote to a capture path this session — good, but that is NOT a release: "
        "confirm `context/current-state.md` and any resolutions are handled too.)"
        if captured else ""
    )

    output = {
        "decision": "block",
        "reason": f"""Maintenance vigilance check — this session ran long. Reflect before stopping.

Did this session produce any of these? Capture / maintain now if so:

- Reusable insight → `knowledge/<subfolder>/<topic>.md`
- New craft for a tool/skill we own (a gotcha, contract, workflow, design rule) → update its `.claude/skills/<skill>/SKILL.md`
- Decision needing operator input → `inbox/decisions/<item>.md`
- Bug to investigate → `inbox/investigations/<item>.md`
- Feature idea → `inbox/ideas/<item>.md`
- Unsorted capture → `inbox/captures/<item>.md`
- New task → `tasks/<name>.md`
- Time-bound item → `reminders/<item>.md`
- **Project status / focus shift → update `context/current-state.md`** — the surface that rots; check it explicitly
- Resolved a decision/investigation/idea this session? → flip `status`, add `resolution`, move to `inbox/<type>/resolved/` (resolution happens in the same breath as the work that resolves it)

When maintenance is genuinely done — or none was needed — the literal phrase `No maintenance needed` releases this check.{captured_note}{kb_warning}"""
    }
    print(json.dumps(output))
    sys.exit(0)


if __name__ == "__main__":
    from hook_log import HookLog
    with HookLog("stop-maintenance-check", "Stop"):
        main()
