#!/usr/bin/env python
"""
PreCompact hook: write the compaction capsule and log what triggered the compaction.

A PreCompact hook cannot add context (Claude Code lets it only block, and this one
never blocks), so the capsule goes to disk and session-start-compact-restore.py puts
it back after the compaction. What the capsule holds and why: compact_capsule.py.

The hook-exec log line carries `trigger` (manual | auto), `idle_min` (minutes since
the last assistant reply: ~55 means the idle compaction that runs before the prompt
cache expires) and `context_tokens`.
"""

import json
import os
import sys

sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


def main(log):
    try:
        data = json.load(sys.stdin)
    except ValueError:
        return
    log['trigger'] = data.get('trigger')
    path, sid = data.get('transcript_path'), data.get('session_id')
    if not path or not sid or not os.path.exists(path):
        log['capsule'] = 'no transcript'
        return
    import compact_capsule as cc
    cap = cc.build(path, sid, data.get('trigger'), data.get('custom_instructions'))
    cc.save(cap)
    cc.prune()
    log.update(idle_min=cap['idle_min'], context_tokens=cap['context_tokens'], scan_ms=cap['scan']['ms'],
               open_tasks=len(cap['open_tasks']), prompts=len(cap['prompts']),
               dirty=sum(1 for e in cap['edited'] if e['git'] not in ('clean', 'gone')))


if __name__ == "__main__":
    from hook_log import HookLog
    with HookLog("pre-compact-preserve", "PreCompact") as log:
        try:
            main(log)
        except Exception as e:      # never block or break a compaction
            log['capsule_error'] = str(e)[:200]
    sys.exit(0)
