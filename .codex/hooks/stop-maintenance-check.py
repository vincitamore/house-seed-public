#!/usr/bin/env python3
"""
Cursor stop adapter over the house Claude Code Stop maintenance hook.

Adaptations Cursor requires:
- Cursor sends `loop_count`; Claude expects `stop_hook_active` (map loop_count > 0)
- Cursor's CLI does not populate `transcript_path`, but it DOES write a JSONL
  transcript at ~/.cursor/projects/<slug>/agent-transcripts/<cid>/<cid>.jsonl —
  resolve it from conversation_id so the Claude script's length + release-phrase
  gating works unchanged
- Claude's {"decision":"block","reason":...} becomes Cursor's followup_message

Set OPUS_CURSOR_HOOK_DEBUG=1 to append a diagnostic line per invocation to
.cursor/hooks/hook-debug.log.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _resolve import canonical_hook, org_root, read_stdin_json  # noqa: E402

DEBUG_LOG = Path(__file__).resolve().parent / "hook-debug.log"


DEBUG_LOG_MAX_LINES = 400


def debug(event: str, **fields) -> None:
    """Diagnostic trail. On by default — this hook fails silently by design, so
    the log is the only way a future breakage is visible. Set
    OPUS_CURSOR_HOOK_DEBUG=0 to silence. Trimmed so it cannot grow unbounded."""
    if os.environ.get("OPUS_CURSOR_HOOK_DEBUG") == "0":
        return
    try:
        entry = {"ts": time.strftime("%Y-%m-%dT%H:%M:%S"), "event": event, **fields}
        with DEBUG_LOG.open("a", encoding="utf-8") as f:
            f.write(json.dumps(entry, ensure_ascii=True, default=str) + "\n")
        lines = DEBUG_LOG.read_text(encoding="utf-8").splitlines(keepends=True)
        if len(lines) > DEBUG_LOG_MAX_LINES:
            DEBUG_LOG.write_text(
                "".join(lines[-DEBUG_LOG_MAX_LINES:]), encoding="utf-8"
            )
    except Exception:
        pass


def find_cursor_transcript(conversation_id: str) -> str | None:
    """Cursor CLI writes <cid>.jsonl under a per-project agent-transcripts dir."""
    if not conversation_id:
        return None
    projects = Path.home() / ".cursor" / "projects"
    if not projects.is_dir():
        return None
    for candidate in projects.glob(
        f"*/agent-transcripts/{conversation_id}/{conversation_id}.jsonl"
    ):
        if candidate.is_file():
            return str(candidate)
    return None


def enrich(data: dict) -> dict:
    out = dict(data)

    loop_count = out.get("loop_count")
    if isinstance(loop_count, int) and loop_count > 0:
        out["stop_hook_active"] = True

    tp = out.get("transcript_path")
    if not tp or not os.path.exists(str(tp)):
        tp = os.environ.get("CURSOR_TRANSCRIPT_PATH") or ""
    if not tp or not os.path.exists(tp):
        tp = find_cursor_transcript(
            out.get("conversation_id") or out.get("session_id") or ""
        ) or ""
    if tp:
        out["transcript_path"] = tp

    # detect_org_from_data falls through to workspace_roots when the transcript
    # path carries no documents-opus marker
    roots = out.get("workspace_roots") or []
    root = str(org_root()).replace("\\", "/")
    if root and root not in [str(r).replace("\\", "/") for r in roots]:
        out["workspace_roots"] = list(roots) + [root]

    return out


def to_cursor_output(payload: dict) -> dict:
    """Normalize Claude Stop JSON to Cursor-native followup_message."""
    if not payload:
        return {}
    if payload.get("followup_message"):
        return {"followup_message": payload["followup_message"]}
    if payload.get("decision") == "block" and payload.get("reason"):
        return {"followup_message": payload["reason"]}
    hso = payload.get("hookSpecificOutput") or {}
    if hso.get("decision") == "block" and hso.get("reason"):
        return {"followup_message": hso["reason"]}
    return payload


def main() -> None:
    data, raw_in = read_stdin_json()
    if not data:
        debug("bad-json", raw=raw_in[:800])
        print("{}")
        return

    debug("stdin", payload=data)

    if data.get("status") in ("aborted", "error"):
        debug("skip", reason=f"status={data.get('status')}")
        print("{}")
        return

    enriched = enrich(data)
    tp = enriched.get("transcript_path")
    debug(
        "resolved",
        transcript_path=tp,
        transcript_exists=bool(tp and os.path.exists(str(tp))),
        stop_hook_active=enriched.get("stop_hook_active"),
    )

    script = canonical_hook("stop-maintenance-check.py")
    hook_dir = script.parent
    org = org_root()

    proc = subprocess.run(
        [sys.executable, str(script)],
        input=json.dumps(enriched),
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
        },
    )

    stdout = (proc.stdout or "").strip()
    debug("inner", rc=proc.returncode, stdout_len=len(stdout), stderr=(proc.stderr or "")[:300])

    if not stdout:
        print("{}")
        return

    try:
        payload = json.loads(stdout)
    except json.JSONDecodeError:
        print(json.dumps({"followup_message": stdout}, ensure_ascii=True))
        return

    out = to_cursor_output(payload)
    debug("output", keys=list(out.keys()))
    print(json.dumps(out, ensure_ascii=True))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        debug("exception", error=str(e))
        print("{}")  # fail open
