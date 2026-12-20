#!/usr/bin/env python3
"""Muse Code Stop and PostToolUse adapter for the house.

Maps a Muse hook payload onto the payload the house hook scripts expect,
runs the house script, and translates its result into Muse's output contract:

  --event stop           scripts/hooks/stop-maintenance-check.py
                         Blocks only when the house script blocks, with its
                         text as the reason. Without a readable transcript
                         it emits nothing and never blocks.
  --event post-tool-use  scripts/hooks/post-edit-skill-lint.py
                         Advisory only, for write/edit calls on a
                         prompt-surface file; never blocks.

The binary's schema export (muse schema generate-json-schema, stable and
experimental) names the hook events in $defs/HookEventName ("stop",
"postToolUse") but defines no hook stdin payload and no hook stdout output
shape. Field names are therefore accepted under their plausible spellings
(snake_case and camelCase, house and Muse tool names), and any payload that
cannot be mapped with confidence degrades to silence.

  python3 scripts/muse/hooks_adapter.py --event stop < payload.json
  python3 scripts/muse/hooks_adapter.py --check   # run the fixtures
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

ORG = Path(__file__).resolve().parents[2]
HOOKS = ORG / "scripts" / "hooks"
FIXTURES = Path(__file__).resolve().parent / "fixtures"
OUT_CAP = 16_000  # bytes of stdout per hook; Muse's ceiling is 16,384
PROMPT_SURFACE = ("SKILL.md", "CLAUDE.md", "MEMORY.md")

# Muse / house spellings of the write and edit tools, mapped to the names
# the house PostToolUse script accepts.
WRITE_TOOLS = {
    "write": "Write",
    "write_file": "Write",
    "muse.write_file": "Write",
    "edit": "Edit",
    "edit_file": "Edit",
    "muse.edit_file": "Edit",
    "multiedit": "MultiEdit",
    "multi_edit": "MultiEdit",
}


def restored_env() -> dict:
    env = dict(os.environ)
    # Muse scrubs hook env to a whitelist that keeps HOME but drops
    # USERPROFILE; Python on Windows resolves Path.home() from USERPROFILE.
    if "USERPROFILE" not in env and env.get("HOME"):
        env["USERPROFILE"] = env["HOME"]
    env["HOUSE_HARNESS"] = "muse"
    env["ORG_ROOT"] = str(ORG)
    env["OPUS_ROOT"] = str(ORG)
    env["PYTHONIOENCODING"] = "utf-8"
    env["PYTHONPATH"] = str(HOOKS) + os.pathsep + env.get("PYTHONPATH", "")
    return env


def first(data: dict, *keys):
    for key in keys:
        value = data.get(key)
        if value not in (None, ""):
            return value
    return None


def resolve_under_org(value, base=None) -> str | None:
    """Absolute form of a payload path; relative paths resolve against the payload's
    cwd when given (Muse sends tool paths relative to it), else against ORG."""
    if not value:
        return None
    p = Path(str(value))
    if not p.is_absolute():
        p = (Path(str(base)) if base else ORG) / p
    return str(p)


def find_muse_transcript(session_id) -> str | None:
    """Muse session logs: ~/.local/share/muse/sessions/<Y>/<M>/<D>/<id>/session.jsonl."""
    if not session_id:
        return None
    home = os.environ.get("HOME") or os.path.expanduser("~")
    if not home:
        return None
    base = Path(home) / ".local" / "share" / "muse" / "sessions"
    if not base.is_dir():
        return None
    for candidate in base.glob(f"*/*/*/{session_id}/session.jsonl"):
        if candidate.is_file():
            return str(candidate)
    return None


def run_house(script: Path, payload: dict, timeout: int = 45) -> str:
    try:
        proc = subprocess.run(
            [sys.executable, str(script)],
            input=json.dumps(payload),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            cwd=str(ORG),
            timeout=timeout,
            env=restored_env(),
        )
    except (OSError, subprocess.SubprocessError):
        return ""
    return (proc.stdout or "").strip()


def emit(payload: dict, text_key: str) -> None:
    """Write one JSON object, truncating its text field to stay under the cap."""
    raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    if len(raw) > OUT_CAP and isinstance(payload.get(text_key), str):
        text = payload[text_key]
        while text and len(json.dumps({**payload, text_key: text}, ensure_ascii=False).encode("utf-8")) > OUT_CAP:
            text = text[: len(text) * 3 // 4]
        payload = {**payload, text_key: text}
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    if len(raw) <= OUT_CAP:
        sys.stdout.buffer.write(raw + b"\n")


# --- Stop -----------------------------------------------------------------


def stop_payload(data: dict) -> dict | None:
    """House Stop payload, or None when no readable transcript exists."""
    transcript = resolve_under_org(
        first(data, "transcript_path", "transcriptPath", "transcript_file", "transcriptFile")
    )
    if not transcript or not Path(transcript).is_file():
        transcript = find_muse_transcript(first(data, "session_id", "sessionId", "sessionID"))
    if not transcript or not Path(transcript).is_file():
        return None
    out = dict(data)
    out["transcript_path"] = transcript
    out["cwd"] = resolve_under_org(first(data, "cwd", "workspace_root", "workspaceRoot")) or str(ORG)
    roots = data.get("workspace_roots") or data.get("workspaceRoots") or []
    out["workspace_roots"] = [str(r) for r in roots] + [str(ORG)]
    message = first(data, "lastAssistantMessage", "last_assistant_message", "lastMessage")
    if isinstance(message, str):
        out["lastAssistantMessage"] = message
    active = first(data, "stop_hook_active", "stopHookActive")
    if active is not None:
        out["stop_hook_active"] = bool(active)
    elif isinstance(data.get("loop_count"), int):
        out["stop_hook_active"] = data["loop_count"] > 0
    return out


def handle_stop(data: dict) -> None:
    payload = stop_payload(data)
    if payload is None:
        return  # no readable transcript: stay silent, never block
    stdout = run_house(HOOKS / "stop-maintenance-check.py", payload, timeout=45)
    if not stdout:
        return
    try:
        result = json.loads(stdout)
    except json.JSONDecodeError:
        return
    if isinstance(result, dict) and result.get("decision") == "block" and result.get("reason"):
        emit({"decision": "block", "reason": str(result["reason"])}, "reason")


# --- PostToolUse ----------------------------------------------------------


def post_tool_use_payload(data: dict) -> dict | None:
    """House PostToolUse payload, or None when the call is not a prompt-surface edit."""
    raw_tool = str(first(data, "tool_name", "toolName", "tool") or "")
    tool = WRITE_TOOLS.get(raw_tool) or WRITE_TOOLS.get(raw_tool.lower())
    if tool is None:
        return None
    tool_input = first(data, "tool_input", "toolInput", "input", "args", "arguments")
    if not isinstance(tool_input, dict):
        return None
    file_path = resolve_under_org(first(tool_input, "file_path", "filePath", "path"), data.get("cwd"))
    if not file_path:
        return None
    norm = file_path.replace("\\", "/")
    if not (norm.endswith(PROMPT_SURFACE) or "/.claude/agents/" in norm or "/claude-code/agents/" in norm):
        return None
    mapped: dict = {"file_path": file_path}
    # Muse's edit tool names its spans find/replace; the house check reads
    # old_string/new_string (or content for a whole-file write).
    old = first(tool_input, "old_string", "oldString", "find")
    new = first(tool_input, "new_string", "newString", "replace")
    if isinstance(old, str):
        mapped["old_string"] = old
    if isinstance(new, str):
        mapped["new_string"] = new
    content = tool_input.get("content")
    if isinstance(content, str):
        mapped["content"] = content
    edits = tool_input.get("edits")
    if isinstance(edits, list):
        mapped["edits"] = [
            {
                "old_string": str(first(e, "old_string", "oldString", "find") or ""),
                "new_string": str(first(e, "new_string", "newString", "replace") or ""),
            }
            for e in edits
            if isinstance(e, dict)
        ]
    return {"tool_name": tool, "tool_input": mapped}


def handle_post_tool_use(data: dict) -> None:
    payload = post_tool_use_payload(data)
    if payload is None:
        return
    stdout = run_house(HOOKS / "post-edit-skill-lint.py", payload, timeout=40)
    if not stdout:
        return
    try:
        result = json.loads(stdout)
        advice = str((result.get("hookSpecificOutput") or {}).get("additionalContext") or "")
    except (json.JSONDecodeError, AttributeError):
        advice = stdout  # plain-text advice from the house script
    if advice.strip():
        text = advice.strip()
        while text:
            payload = {"hookSpecificOutput": {"hookEventName": "PostToolUse", "additionalContext": text}}
            if len(json.dumps(payload, ensure_ascii=False).encode("utf-8")) <= OUT_CAP:
                sys.stdout.buffer.write(json.dumps(payload, ensure_ascii=False).encode("utf-8") + b"\n")
                return
            text = text[: len(text) * 3 // 4]


# --- Fixture check ---------------------------------------------------------


def check() -> int:
    cases = [
        ("stop-with-transcript.json", "stop", "block"),
        ("stop-no-transcript.json", "stop", "silent"),
        ("post-tool-use-skill.json", "post-tool-use", "advisory"),
        ("post-tool-use-ordinary.json", "post-tool-use", "silent"),
        # Captured from a live Muse 1.4.3 session (2026-10-06), retargeted at a real surface:
        # the measured payload shape must yield advice, not merely stay legal.
        ("post-tool-use-real-edit-surface.json", "post-tool-use", "advice"),
        ("post-tool-use-real-reminder.json", "post-tool-use", "silent"),
    ]
    ok = True
    for name, event, expect in cases:
        fixture = FIXTURES / name
        proc = subprocess.run(
            [sys.executable, str(Path(__file__).resolve()), "--event", event],
            stdin=fixture.open("rb"),
            capture_output=True,
            cwd=str(ORG),
            timeout=60,
        )
        out = proc.stdout.decode("utf-8", errors="replace").strip()
        size_ok = len(proc.stdout) <= 16_384
        if expect == "silent":
            good = out == ""
        elif expect == "block":
            try:
                good = json.loads(out).get("decision") == "block" and bool(json.loads(out).get("reason"))
            except json.JSONDecodeError:
                good = False
        elif expect == "advice":
            try:
                parsed = json.loads(out)
                good = parsed.get("decision") != "block" and bool(
                    (parsed.get("hookSpecificOutput") or {}).get("additionalContext", "").strip()
                )
            except json.JSONDecodeError:
                good = False
        else:  # advisory: silent, or non-blocking hookSpecificOutput JSON
            if out == "":
                good = True
            else:
                try:
                    parsed = json.loads(out)
                    good = parsed.get("decision") != "block" and "hookSpecificOutput" in parsed
                except json.JSONDecodeError:
                    good = False
        good = good and size_ok and proc.returncode == 0
        ok &= good
        print(f"{'OK  ' if good else 'FAIL'} {name}: {len(proc.stdout)} bytes, expect {expect}")
    return 0 if ok else 1


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--event", choices=("stop", "post-tool-use"))
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    if args.check:
        raise SystemExit(check())
    if not args.event:
        ap.error("--event or --check is required")
    try:
        raw = sys.stdin.buffer.read().decode("utf-8-sig", errors="replace").strip()
        data = json.loads(raw) if raw else {}
    except (OSError, json.JSONDecodeError):
        return  # unparseable payload: stay silent, never block
    if not isinstance(data, dict):
        return
    try:
        if args.event == "stop":
            handle_stop(data)
        else:
            handle_post_tool_use(data)
    except Exception:
        return  # an adapter failure must never block or break the session


if __name__ == "__main__":
    main()
