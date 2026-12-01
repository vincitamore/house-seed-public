#!/usr/bin/env python3
"""
Cursor sessionStart adapter over the house Claude Code SessionStart orient hook.

Claude Code SessionStart hooks print plain text to stdout (injected as context).
Cursor sessionStart expects JSON: {"additional_context": "..."}.

Also sets OPUS_ORIENT_LOADED=1 for downstream hooks in this session.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _resolve import canonical_hook, org_root, read_stdin_json  # noqa: E402


def main() -> None:
    data, _raw = read_stdin_json()
    # Hand the inner script clean, BOM-free JSON
    raw = json.dumps(data) if data else "{}"

    # Cursor resume / continue — skip re-orient (parity with Claude source==resume)
    if data.get("source") == "resume" or data.get("is_resume"):
        print("{}")
        return

    script = canonical_hook("session-start-orient.py")
    hook_dir = script.parent
    org = org_root()

    proc = subprocess.run(
        [sys.executable, str(script)],
        input=raw if raw.strip() else "{}",
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        cwd=str(org),
        env={
            **os.environ,
            "PYTHONPATH": str(hook_dir) + os.pathsep + os.environ.get("PYTHONPATH", ""),
            "ORG_ROOT": str(org),
            "PYTHONIOENCODING": "utf-8",
            # Presence: the canonical hook writes the house roster entry
            # (coord_presence.py); tag it with the real harness so the
            # roster distinguishes Cursor sessions from Claude Code ones.
            "HOUSE_HARNESS": "cursor",
        },
    )

    text = (proc.stdout or "").strip()
    err = (proc.stderr or "").strip()
    if not text:
        if proc.returncode == 0:
            print("{}")
            return
        print(
            json.dumps(
                {
                    "additional_context": (
                        f"(session-start orient failed rc={proc.returncode}"
                        + (f": {err[:300]}" if err else "")
                        + ")"
                    )
                }
            )
        )
        return

    out = {
        "additional_context": text,
        "env": {
            "OPUS_ORIENT_LOADED": "1",
            "ORG_ROOT": str(org),
        },
    }
    # ensure_ascii so Windows console hooks never trip on ↳ / em-dash
    print(json.dumps(out, ensure_ascii=True))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        # Fail open — never block session creation
        print(json.dumps({"additional_context": f"(session-start orient adapter error: {e})"}))
