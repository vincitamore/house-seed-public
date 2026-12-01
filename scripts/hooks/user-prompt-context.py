#!/usr/bin/env python
"""
UserPromptSubmit hook: mid-session house signals.

Inside a house (the nearest ancestor of the cwd holding CLAUDE.md beside
tasks/, or HOUSE_ROOT): touches Mercury's wake file where Mercury runs, and
adds a throttled origin delta plus any pushed notices to the prompt context.
Quiet when there is nothing to say.
"""

import json
import sys
import os

sys.stdout.reconfigure(encoding='utf-8')


def main():
    try:
        json.load(sys.stdin)
    except Exception:
        sys.exit(0)

    from hook_log import house_root
    root = house_root(os.getcwd())
    if not root:
        sys.exit(0)

    # Stimulate Mercury's heartbeat, in a house that runs Mercury. This is the
    # strongest "operator is actively talking" signal: it fires on every prompt.
    wake_path = os.path.join(root, 'instruments', 'mercury', 'mercury.wake')
    if os.path.isdir(os.path.dirname(wake_path)):
        from datetime import datetime as _dt
        try:
            with open(wake_path, 'w') as f:
                f.write(_dt.now().isoformat())
        except Exception:
            pass

    # Throttled mid-session origin re-check (phase 2 of the coordination
    # plane): >=30 min between fetches, emit ONLY when there is a delta or
    # the fetch failed — quiet when in sync (the session-start line already
    # covered orientation; this catches long sessions drifting behind).
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import coord_presence
        parts = []
        line = coord_presence.origin_delta(root, throttle_min=30,
                                           quiet_when_synced=True)
        if line:
            parts.append(line)
        # Push notices dropped since the last read (consume-on-read;
        # cheap dir listing, no throttle needed).
        nl = coord_presence.format_notices(coord_presence.notices())
        if nl:
            parts.append(nl)
        if parts:
            print(json.dumps({
                "hookSpecificOutput": {
                    "hookEventName": "UserPromptSubmit",
                    "additionalContext": "\n".join(parts),
                }
            }))
    except Exception:
        pass
    sys.exit(0)


if __name__ == "__main__":
    from hook_log import HookLog
    with HookLog("user-prompt-context", "UserPromptSubmit"):
        main()
