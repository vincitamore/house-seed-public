#!/usr/bin/env python
"""Tests for compact_capsule.py on a synthetic transcript.  python scripts/hooks/test-compact-capsule.py"""

import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compact_capsule as cc  # noqa: E402

FAILS = []


def check(name, cond):
    print(('ok    ' if cond else 'FAIL  ') + name)
    if not cond:
        FAILS.append(name)


def user(text, **kw):
    return {'type': 'user', 'timestamp': '2026-10-13T18:00:00Z', 'message': {'role': 'user', 'content': text}, **kw}


def tool_use(tid, name, inp):
    return {'type': 'assistant', 'timestamp': '2026-10-13T18:00:01Z',
            'message': {'role': 'assistant', 'content': [{'type': 'tool_use', 'id': tid, 'name': name, 'input': inp}],
                        'usage': {'input_tokens': 10, 'cache_read_input_tokens': 1000, 'cache_creation_input_tokens': 5}}}


def tool_result(tid, text):
    return {'type': 'user', 'timestamp': '2026-10-13T18:00:02Z',
            'message': {'role': 'user', 'content': [{'type': 'tool_result', 'tool_use_id': tid, 'content': text}]}}


def said(text):
    return {'type': 'assistant', 'timestamp': '2026-10-13T18:00:03Z',
            'message': {'role': 'assistant', 'content': [{'type': 'text', 'text': text}]}}


def notif(task, status):
    return user(f'<task-notification>\n<task-id>{task}</task-id>\n<status>{status}</status>\n</task-notification>')


def write(lines, pad=0):
    fd, path = tempfile.mkstemp(suffix='.jsonl')
    with os.fdopen(fd, 'w', encoding='utf-8', newline='\n') as f:
        for d in lines:
            if d == 'PAD':
                f.write(json.dumps({'type': 'attachment', 'attachment': {'type': 'pad', 'x': 'p' * pad}}) + '\n')
            else:
                f.write(json.dumps(d, separators=(',', ':')) + '\n')   # Claude Code writes compact JSON
    return path


def main():
    tmp = tempfile.mkdtemp()
    os.environ['CLAUDE_CONFIG_DIR'] = tmp
    gone = os.path.join(tmp, 'deleted.txt')
    lines = [
        user('BEFORE the boundary: must not appear'),
        tool_use('t0', 'Bash', {'command': 'old', 'description': 'old launch'}),
        tool_result('t0', 'Command running in background with ID: oldtask01. Output is being written to: x'),
        {'type': 'system', 'subtype': 'compact_boundary', 'compactMetadata': {'trigger': 'auto'}},
        'PAD',
        user('first prompt after the boundary'),
        user('This session is being continued...', isCompactSummary=True),
        user('Stop hook feedback: ...', isMeta=True),
        tool_use('t1', 'Bash', {'command': 'long', 'description': 'a long build'}),
        tool_result('t1', 'Command running in background with ID: livetask1. Output is being written to: y'),
        tool_use('t2', 'Agent', {'description': 'research agent', 'prompt': 'go'}),
        tool_result('t2', 'Async agent launched successfully. (internal)\nagentId: a0123456789abcdef (internal'),
        tool_use('t3', 'Bash', {'command': 'grep transcripts', 'description': 'a grep'}),
        tool_result('t3', 'RESULT "Command running in background with ID: quoted99. Output'),
        notif('a0123456789abcdef', 'completed'),
        tool_use('t4', 'Write', {'file_path': gone, 'content': 'x'}),
        said('Work in progress. <preserve>keep this exact sha 1234abcd</preserve>'),
        user('second prompt, the latest'),
        {'type': 'attachment', 'timestamp': '2026-10-13T18:05:00Z',
         'attachment': {'type': 'queued_command', 'prompt': 'a queued prompt'}},
        said('Last words before the compaction.'),
    ]
    path = write(lines, pad=4000)

    cap = cc.build(path, 'sess1', 'auto', None)
    texts = [p['text'] for p in cap['prompts']]
    check('prompts after the boundary only', 'BEFORE the boundary: must not appear' not in texts)
    check('meta and summary lines are not prompts', not any('continued' in t or 'Stop hook' in t for t in texts))
    check('prompts in order, queued included',
          texts == ['first prompt after the boundary', 'second prompt, the latest', 'a queued prompt'])
    ids = sorted(t['id'] for t in cap['open_tasks'])
    check('open tasks: launched and not finished, quoted launch ignored', ids == ['livetask1'])
    check('edited file recorded as gone', cap['edited'] and cap['edited'][0]['git'] == 'gone')
    check('preserve block captured', cap['preserves'] == ['keep this exact sha 1234abcd'])
    check('last thing said', cap['last_said'] == 'Last words before the compaction.')
    check('context tokens from the last usage', cap['context_tokens'] == 1015)

    cc.CHUNK = 1500                              # force the boundary line to straddle a chunk edge
    cap2 = cc.build(path, 'sess2', 'auto', None)
    check('boundary found across a chunk edge', [p['text'] for p in cap2['prompts']] == texts)
    cc.CHUNK = 8 * 1024 * 1024

    cc.save(cap)
    nxt = write([{'type': 'system', 'subtype': 'compact_boundary'}, notif('livetask1', 'completed'),
                 user('after the second compaction')])
    cap3 = cc.build(nxt, 'sess1', 'manual', None)
    check('task carried from the previous capsule is closed by its notice', cap3['open_tasks'] == [])

    cap['summary_missed'] = cc.missed_by(cap, 'summary mentions nothing useful')
    check('summary misses: the open task and the last prompt',
          'task livetask1' in cap['summary_missed'] and 'last operator prompt (verbatim)' in cap['summary_missed'])
    text = cc.render(cap)
    check('render under budget and flags the misses',
          len(text) <= cc.RENDER_BUDGET + 40 and 'does not mention' in text and 'livetask1' in text)

    big = dict(cap, prompts=[{'ts': '', 'text': 'z' * 700}] * 5, last_said='y' * 700,
               preserves=['w' * 400] * 6, open_tasks=[{'id': f'task{i:05d}', 'tool': 'Bash', 'what': 'v' * 90} for i in range(12)])
    check('a full capsule still renders under budget', len(cc.render(big)) <= cc.RENDER_BUDGET + 40)

    print('FAILED: ' + ', '.join(FAILS) if FAILS else 'all passed')
    sys.exit(1 if FAILS else 0)


if __name__ == '__main__':
    main()
