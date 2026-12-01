#!/usr/bin/env python
"""
PostCompact hook: record which capsule items the compaction summary left out.

Claude Code hands this hook the summary it wrote (`compact_summary`). Each capsule
item (open background task ids, uncommitted edited files, the operator's last prompt)
is checked by literal match against it; the misses are stored on the capsule so the
restore hook can flag them, and counted in the hook-exec log. The hook has no
decision control and cannot change the compaction.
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
    import compact_capsule as cc
    log['trigger'] = data.get('trigger')
    summary = data.get('compact_summary') or ''
    log['summary_chars'] = len(summary)
    cap = cc.load(data.get('session_id'))
    if not cap:
        log['capsule'] = 'none'
        return
    cap['summary_missed'] = cc.missed_by(cap, summary)
    cap['summary_chars'] = len(summary)
    cc.save(cap)
    log['summary_missed'] = cap['summary_missed']


if __name__ == "__main__":
    from hook_log import HookLog
    with HookLog("post-compact-record", "PostCompact") as log:
        try:
            main(log)
        except Exception as e:
            log['capsule_error'] = str(e)[:200]
    sys.exit(0)
