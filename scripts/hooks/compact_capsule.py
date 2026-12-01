"""
Compaction capsule: what a session must still hold after Claude Code compacts it.

Claude Code compacts on its own: when the context nears the limit, and (since
2026-10-11) after ~55 minutes idle, before the prompt cache expires. The summary it
writes is model-made and can drop the things that are cheapest to take mechanically
from the transcript. So three hooks carry those things across:

  PreCompact   (pre-compact-preserve.py)          build the capsule from the transcript
  PostCompact  (post-compact-record.py)           note what the summary left out
  SessionStart (session-start-compact-restore.py, matcher "compact")
                                                  put the capsule back as context

A PreCompact hook cannot add context (Claude Code only lets it block), so the
capsule is written to disk and restored by the SessionStart hook, whose source is
"compact" right after a compaction. Each hook's text is capped at 10,000 characters
by Claude Code; the rendered capsule stays under RENDER_BUDGET.

The capsule holds only what is read mechanically, never inferred:
  - the operator's last prompts, verbatim (truncated)
  - background tasks launched and not yet finished (id, tool, what it is)
  - files written or edited since the last compaction, with their git state now
  - <preserve>...</preserve> blocks the assistant wrote
  - the last thing the assistant said
  - the trigger, idle time and context size at compaction
"""

import json
import os
import re
import subprocess
import time
from datetime import datetime, timezone

RENDER_BUDGET = 6000
TAIL_CAP = 64 * 1024 * 1024        # never scan more than the last 64 MB of a transcript
CHUNK = 8 * 1024 * 1024            # backward-search read size
PROMPTS_KEPT = 5
PROMPT_CHARS = 700
FILES_KEPT = 20
GIT_BUDGET_S = 3.0
CAPSULE_TTL_S = 2 * 3600           # a capsule older than this is not restored
PRUNE_AFTER_S = 14 * 86400

BOUNDARY = b'"subtype":"compact_boundary"'
# A launch is a tool result that BEGINS with the harness's launch notice; matching anywhere would
# count launch notices quoted inside ordinary output (a grep over transcripts, for one).
LAUNCH_RE = re.compile(r'(?:Command running in background with ID: |Command did not complete within its \d+s timeout '
                       r'and was moved to the background \(ID: |Async agent launched successfully\..{0,300}?agentId: '
                       r'|Monitor started \(task )([a-z0-9]{8,})', re.S)
NOTIF_RE = re.compile(r'<task-id>([a-z0-9]+)</task-id>.{0,700}?<status>(completed|failed|killed|stopped)</status>', re.S)
TYPE_RE = re.compile(rb'"type":\s?"(user|assistant)"')
SIDECHAIN_RE = re.compile(rb'"isSidechain":\s?true')
PRESERVE_RE = re.compile(r'<preserve>(.*?)</preserve>', re.S)
EDIT_TOOLS = {'Write': 'file_path', 'Edit': 'file_path', 'MultiEdit': 'file_path', 'NotebookEdit': 'notebook_path'}


def capsule_dir():
    base = os.environ.get('CLAUDE_CONFIG_DIR') or os.path.expanduser('~/.claude')
    return os.path.join(base, 'compact-capsules')


def capsule_path(session_id):
    safe = re.sub(r'[^A-Za-z0-9_-]', '', session_id or '')
    return os.path.join(capsule_dir(), f'{safe}.json') if safe else None


def load(session_id):
    p = capsule_path(session_id)
    if not p or not os.path.exists(p):
        return None
    try:
        with open(p, encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def save(capsule):
    p = capsule_path(capsule.get('session_id'))
    if not p:
        return None
    os.makedirs(os.path.dirname(p), exist_ok=True)
    tmp = p + '.tmp'
    with open(tmp, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(capsule, f, indent=1)
    os.replace(tmp, p)
    return p


def prune():
    d = capsule_dir()
    if not os.path.isdir(d):
        return
    cutoff = time.time() - PRUNE_AFTER_S
    for n in os.listdir(d):
        p = os.path.join(d, n)
        try:
            if os.path.getmtime(p) < cutoff:
                os.remove(p)
        except OSError:
            pass


def _segment_start(f, size):
    """Byte offset just after the last compact_boundary line (or the tail cap)."""
    floor = max(0, size - TAIL_CAP)
    chunk = CHUNK
    end = size
    while end > floor:
        start = max(floor, end - chunk)
        f.seek(start)
        buf = f.read(end - start + len(BOUNDARY))
        i = buf.rfind(BOUNDARY)
        straddle = False
        while i != -1:
            ls = buf.rfind(b'\n', 0, i) + 1
            le = buf.find(b'\n', i)
            if ls == 0 and start > floor:
                straddle = True          # the line begins before this chunk: re-read with it whole
                break
            try:
                d = json.loads(buf[ls:le if le != -1 else len(buf)])
                if d.get('subtype') == 'compact_boundary':
                    return start + (le + 1 if le != -1 else len(buf))
            except ValueError:
                pass
            i = buf.rfind(BOUNDARY, 0, i)
        end = start + i + 1 if straddle else start
    if floor == 0:
        return 0
    f.seek(floor)
    f.readline()
    return f.tell()


def _ts(s):
    try:
        return datetime.fromisoformat(s.replace('Z', '+00:00'))
    except (AttributeError, ValueError):
        return None


def _text_of(content):
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return '\n'.join(b.get('text', '') for b in content if isinstance(b, dict) and b.get('type') == 'text')
    return ''


def _git_state(paths, deadline):
    """{path: 'clean' | 'modified' | 'untracked' | 'added' | 'deleted' | 'outside git' | 'gone'}"""
    out, tops = {}, {}
    for p in paths:
        if not os.path.exists(p):
            out[p] = 'gone'
            continue
        if time.time() > deadline:
            break
        d = os.path.dirname(p)
        if d not in tops:
            try:
                r = subprocess.run(['git', '-C', d, 'rev-parse', '--show-toplevel'], capture_output=True,
                                   text=True, timeout=max(0.2, deadline - time.time()))
                tops[d] = r.stdout.strip() if r.returncode == 0 else None
            except (OSError, subprocess.SubprocessError):
                tops[d] = None
        top = tops[d]
        if not top:
            out[p] = 'outside git'
            continue
        out.setdefault(('__top__', top), []).append(p)
    for key in [k for k in out if isinstance(k, tuple)]:
        top, group = key[1], out.pop(key)
        if time.time() > deadline:
            break
        try:
            r = subprocess.run(['git', '-C', top, 'status', '--porcelain', '--', *group], capture_output=True,
                               text=True, timeout=max(0.2, deadline - time.time()))
        except (OSError, subprocess.SubprocessError):
            continue
        dirty = {}
        for line in r.stdout.splitlines():
            code, rel = line[:2], line[3:].strip().strip('"')
            dirty[os.path.normcase(os.path.normpath(os.path.join(top, rel)))] = (
                'untracked' if code == '??' else 'added' if 'A' in code else 'deleted' if 'D' in code else 'modified')
        for p in group:
            out[p] = dirty.get(os.path.normcase(os.path.normpath(p)), 'clean')
    return out


def build(transcript_path, session_id, trigger=None, custom_instructions=None):
    """Read the transcript since the last compaction and return the capsule dict."""
    t0 = time.time()
    size = os.path.getsize(transcript_path)
    prompts, launches, finished, edited, preserves = [], {}, set(), [], []
    tool_inputs, last_text, last_assistant_ts, usage = {}, '', None, None
    with open(transcript_path, 'rb') as f:
        start = _segment_start(f, size)
        f.seek(start)
        for raw in f:
            if b'<task-notification>' in raw:
                for tid, _st in NOTIF_RE.findall(raw.decode('utf-8', 'replace').replace('\\n', '\n')):
                    finished.add(tid)
            if SIDECHAIN_RE.search(raw):
                continue
            is_queued = b'"queued_command"' in raw
            if not (is_queued or TYPE_RE.search(raw)):      # cheap pre-filter; the parsed type decides
                continue
            try:
                d = json.loads(raw)
            except ValueError:
                continue
            t = d.get('type')
            if t == 'assistant':
                msg = d.get('message') or {}
                last_assistant_ts = d.get('timestamp') or last_assistant_ts
                usage = msg.get('usage') or usage
                for b in msg.get('content') or []:
                    if not isinstance(b, dict):
                        continue
                    if b.get('type') == 'text' and b.get('text', '').strip():
                        last_text = b['text']
                        preserves += [m.strip() for m in PRESERVE_RE.findall(b['text']) if m.strip()]
                    elif b.get('type') == 'tool_use':
                        inp = b.get('input') or {}
                        tool_inputs[b.get('id')] = (b.get('name'), inp)
                        key = EDIT_TOOLS.get(b.get('name') or '')
                        if key and inp.get(key):
                            p = os.path.normpath(inp[key])
                            if p in edited:
                                edited.remove(p)
                            edited.append(p)
            elif t == 'user':
                if d.get('isMeta') or d.get('isCompactSummary'):
                    continue
                content = (d.get('message') or {}).get('content')
                if isinstance(content, list):
                    for b in content:
                        if isinstance(b, dict) and b.get('type') == 'tool_result':
                            m = LAUNCH_RE.match((b['content'] if isinstance(b.get('content'), str) else _text_of(b.get('content'))).lstrip())
                            if m:
                                name, inp = tool_inputs.get(b.get('tool_use_id'), (None, {}))
                                what = inp.get('description') or (inp.get('command') or inp.get('prompt') or '')[:90]
                                launches[m.group(1)] = {'id': m.group(1), 'tool': name, 'what': ' '.join(str(what).split())}
                text = _text_of(content).strip()
                if text and not text.startswith('<') and not (isinstance(content, list) and any(
                        isinstance(b, dict) and b.get('type') == 'tool_result' for b in content)):
                    prompts.append({'ts': d.get('timestamp'), 'text': text})
            elif is_queued and isinstance(d.get('attachment'), dict):
                a = d['attachment']
                if a.get('type') == 'queued_command' and a.get('prompt') and not str(a['prompt']).startswith('<'):
                    prompts.append({'ts': d.get('timestamp'), 'text': str(a['prompt']).strip(), 'queued': True})

    prev = load(session_id) or {}
    carried = {t['id']: t for t in prev.get('open_tasks', [])}
    carried.update(launches)
    open_tasks = [t for tid, t in carried.items() if tid not in finished]

    edited = edited[-FILES_KEPT:]
    states = _git_state(edited, time.time() + GIT_BUDGET_S)
    now = datetime.now(timezone.utc)
    la = _ts(last_assistant_ts)
    ctx = None
    if usage:
        ctx = sum(int(usage.get(k) or 0) for k in ('input_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens'))
    return {
        'session_id': session_id,
        'written_at': now.isoformat(timespec='seconds'),
        'trigger': trigger,
        'custom_instructions': custom_instructions,
        'idle_min': round((now - la).total_seconds() / 60, 1) if la else None,
        'context_tokens': ctx,
        'prompts': [{**p, 'text': p['text'][:PROMPT_CHARS] + (' [...]' if len(p['text']) > PROMPT_CHARS else '')}
                    for p in prompts[-PROMPTS_KEPT:]],
        'open_tasks': open_tasks[-12:],
        'edited': [{'path': p, 'git': states.get(p, 'unchecked')} for p in edited],
        'preserves': [p[:400] for p in preserves[-6:]],
        'last_said': last_text[-700:],
        'scan': {'bytes_from': start, 'bytes_total': size, 'ms': round((time.time() - t0) * 1000)},
    }


def missed_by(capsule, summary):
    """Capsule items the compaction summary does not mention (mechanical, by literal match)."""
    s = (summary or '').lower()
    miss = []
    for t in capsule.get('open_tasks', []):
        if t['id'].lower() not in s:
            miss.append(f"task {t['id']}")
    for e in capsule.get('edited', []):
        if e['git'] not in ('clean', 'gone') and os.path.basename(e['path']).lower() not in s:
            miss.append(f"file {os.path.basename(e['path'])}")
    if capsule.get('prompts'):
        last = ' '.join(capsule['prompts'][-1]['text'].split())[:60].lower()
        if last and last not in ' '.join(s.split()):
            miss.append('last operator prompt (verbatim)')
    return miss


def render(capsule):
    """The text put back into context after a compaction, under RENDER_BUDGET."""
    miss = set(capsule.get('summary_missed') or [])
    head = [f"<compact-capsule session=\"{capsule.get('session_id', '')[:8]}\">",
            '## Carried across the compaction (read mechanically from the transcript; the summary above is the model-made part)',
            f"Compaction: trigger {capsule.get('trigger') or '?'}, {capsule.get('idle_min', '?')} min after the last reply, "
            f"context {capsule.get('context_tokens') or '?'} tokens."]
    if miss:
        head.append(f"**The summary does not mention:** {', '.join(sorted(miss))}. Those items below are the record.")
    if capsule.get('custom_instructions'):
        head.append(f"/compact instructions: {capsule['custom_instructions'][:300]}")
    sections = []
    if capsule.get('open_tasks'):
        sections.append('### Background tasks still running at compaction (no completion notice seen)\n' + '\n'.join(
            f"- `{t['id']}` ({t.get('tool') or '?'}): {t.get('what') or '?'}" for t in capsule['open_tasks']))
    dirty = [e for e in capsule.get('edited', []) if e['git'] not in ('clean', 'gone')]
    if dirty:
        sections.append('### Files edited this session and not committed\n' + '\n'.join(
            f"- {e['path']} ({e['git']})" for e in dirty))
    if capsule.get('preserves'):
        sections.append('### Preserved by request\n' + '\n'.join(f'- {p}' for p in capsule['preserves']))
    if capsule.get('prompts'):
        sections.append("### The operator's last prompts, verbatim (oldest first)\n" + '\n'.join(
            f"- [{(p.get('ts') or '')[11:16]}Z{' queued' if p.get('queued') else ''}] {p['text']}" for p in capsule['prompts']))
    if capsule.get('last_said'):
        sections.append('### The last thing I said before the compaction\n' + capsule['last_said'].strip())
    out = '\n'.join(head)
    for s in sections:
        if len(out) + len(s) + 30 > RENDER_BUDGET:
            room = RENDER_BUDGET - len(out) - 60
            if room > 200:
                out += '\n\n' + s[:room] + ' [...]'
            break
        out += '\n\n' + s
    return out + '\n</compact-capsule>'
