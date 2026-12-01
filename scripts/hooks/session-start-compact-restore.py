#!/usr/bin/env python
"""
SessionStart hook (matcher "compact"): put the compaction capsule back into context.

Runs right after a compaction, beside session-start-orient.py (each hook's text has
its own 10,000-character cap). Restores the capsule that pre-compact-preserve.py
wrote for this session, only if it was written within CAPSULE_TTL_S and not already
restored, then marks it restored so a later compaction with no fresh capsule never
replays a stale one.
"""

import json
import os
import sys
import time
from datetime import datetime

sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


def main(log):
    try:
        data = json.load(sys.stdin)
    except ValueError:
        return
    if data.get('source') != 'compact':
        return
    import compact_capsule as cc
    cap = cc.load(data.get('session_id'))
    if not cap:
        log['restored'] = 'no capsule'
        return
    try:
        age = time.time() - datetime.fromisoformat(cap['written_at']).timestamp()
    except (KeyError, ValueError):
        age = None
    if cap.get('restored_at') or age is None or age > cc.CAPSULE_TTL_S:
        log['restored'] = 'stale' if not cap.get('restored_at') else 'already restored'
        return
    text = cc.render(cap)
    cap['restored_at'] = datetime.now().astimezone().isoformat(timespec='seconds')
    cc.save(cap)
    log.update(restored='yes', chars=len(text), missed=len(cap.get('summary_missed') or []))
    print(json.dumps({'hookSpecificOutput': {'hookEventName': 'SessionStart', 'additionalContext': text}}))


if __name__ == "__main__":
    from hook_log import HookLog
    with HookLog("session-start-compact-restore", "SessionStart") as log:
        try:
            main(log)
        except Exception as e:
            log['capsule_error'] = str(e)[:200]
    sys.exit(0)
