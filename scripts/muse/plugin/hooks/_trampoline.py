"""Shared trampoline for the opus-house Muse hooks.

Muse installs a plugin by copying it into its cache, so logic kept here would
drift from the tree. Each hook file is named for its part and only calls run();
this finds the opus root and hands over to a canonical script in the tree,
whose stdout is the hook output. SessionStart parts go to
scripts/muse/session_start.py --part <name>; the stop and post-tool-use
parts go to scripts/muse/hooks_adapter.py --event <name>.
"""

import json
import os
import subprocess
import sys
from pathlib import Path


def _org_root(payload: dict) -> Path | None:
    for c in (os.environ.get("ORG_ROOT"), payload.get("cwd"), payload.get("workspace_root"), os.getcwd()):
        if not c:
            continue
        p = Path(c).resolve()
        for d in [p, *p.parents]:
            if (d / "CLAUDE.md").is_file() and (d / "scripts" / "muse" / "session_start.py").is_file():
                return d
    return None


def run(hook_file: str) -> None:
    part = Path(hook_file).stem
    raw = sys.stdin.buffer.read()
    try:
        payload = json.loads(raw.decode("utf-8-sig") or "{}")
    except (UnicodeDecodeError, json.JSONDecodeError):
        payload = {}
    root = _org_root(payload if isinstance(payload, dict) else {})
    if root is None:
        sys.exit(0)  # not inside opus: contribute nothing
    if part in ("stop", "post-tool-use"):
        script = root / "scripts" / "muse" / "hooks_adapter.py"
        argv = [sys.executable, str(script), "--event", part]
    else:
        script = root / "scripts" / "muse" / "session_start.py"
        argv = [sys.executable, str(script), "--part", part]
    if not script.is_file():
        sys.exit(0)
    proc = subprocess.run(
        argv,
        input=raw,
        capture_output=True,
    )
    sys.stdout.buffer.write(proc.stdout)
    sys.exit(0)
