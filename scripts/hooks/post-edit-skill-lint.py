#!/usr/bin/env python3
"""
PostToolUse hook (Write|Edit|MultiEdit): edit-time check for the prompt surface.

Hands the hook payload to scripts/skill-lint/edit-check.ts (the one implementation) and
returns its advice to the session as additionalContext. Advisory only: it never blocks,
because the forge gate is where a push is refused. Silent for every file that is not a
skill, a subagent, CLAUDE.md or the memory index.

The house root is found from the edited file's path (walking up to the directory that
holds scripts/skill-lint/edit-check.ts), then HOUSE_ROOT (or the older OPUS_ROOT), then
the house that holds the session's cwd (CLAUDE.md beside tasks/); the installed copy in
~/.claude/hooks is a copy, so it cannot know where it came from.
"""
import json
import os
import shutil
import subprocess
import sys

CHECK = os.path.join("scripts", "skill-lint", "edit-check.ts")
PROMPT_SURFACE = ("SKILL.md", "CLAUDE.md", "MEMORY.md")


def house_root_for(file_path):
    d = os.path.dirname(os.path.abspath(file_path))
    for _ in range(12):
        if os.path.exists(os.path.join(d, CHECK)):
            return d
        up = os.path.dirname(d)
        if up == d:
            break
        d = up
    cands = [os.environ.get("HOUSE_ROOT"), os.environ.get("OPUS_ROOT")]
    try:
        from hook_log import find_house_root
        cands.append(find_house_root(os.getcwd()))
    except Exception:
        pass
    for cand in cands:
        if cand and os.path.exists(os.path.join(cand, CHECK)):
            return cand
    return None


def main():
    try:
        raw = sys.stdin.read()
        data = json.loads(raw)
    except Exception:
        return
    if data.get("tool_name") not in ("Write", "Edit", "MultiEdit"):
        return
    fp = (data.get("tool_input") or {}).get("file_path") or ""
    norm = fp.replace("\\", "/")
    if not (norm.endswith(PROMPT_SURFACE) or "/.claude/agents/" in norm or "/claude-code/agents/" in norm):
        return
    root = house_root_for(fp)
    bun = shutil.which("bun")
    if not root or not bun:
        return
    try:
        r = subprocess.run([bun, os.path.join(root, CHECK)], input=raw, capture_output=True,
                           text=True, encoding="utf-8", timeout=25, cwd=root)
    except Exception:
        return
    msg = (r.stdout or "").strip()
    if msg:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PostToolUse", "additionalContext": msg}}))


if __name__ == "__main__":
    try:
        from hook_log import HookLog
        with HookLog("post-edit-skill-lint", "PostToolUse"):
            main()
    except ImportError:
        main()
