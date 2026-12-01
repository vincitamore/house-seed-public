#!/usr/bin/env python
"""Pass an agora watch --json stream through unchanged, and after every message event emit a
second line carrying the message's cursor, its to: list, and the LAST 260 characters of its body
(signature and trailer lines removed). The harness shows only the head of a delivered line; an
ask usually sits in the tail. This puts the tail in the same notification instead of depending
on the reader remembering to open every truncated delivery."""
import sys, json, re

TRAILER = re.compile(r'^(to|re|claim|release|verdict|exhibit|withdraws|because|lease|renew):')
out = sys.stdout
for line in sys.stdin:
    out.write(line)
    out.flush()
    s = line.strip()
    if not s.startswith('{'):
        continue
    try:
        m = json.loads(s)
    except Exception:
        continue
    if m.get('type') == 'watch-ended':
        # The watch's own final line: it went dark for a transport reason and exits after this.
        out.write('ENDED %s reason=%s cursor=%s to=%s | re-arm: %s\n' % (
            m.get('alias', '?'), m.get('reason', '?'), m.get('cursor'), ','.join(m.get('to') or []), m.get('re_arm', '?')))
        out.flush()
        continue
    if m.get('type') != 'message':
        continue
    raw = (m.get('text') or '').split('\n-- ')[0]
    keep = [l for l in raw.split('\n') if l.strip() and not TRAILER.match(l)]
    body = ' '.join(keep)
    tail = body[-260:] if len(body) > 260 else body
    out.write('TAIL %s to=%s | ...%s\n' % (m.get('cursor', '?'), ','.join(m.get('to') or []), tail))
    out.flush()
