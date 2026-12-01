#!/usr/bin/env python3
"""Install (or check) the opus Claude Code seat surfaces on ANY chassis.

One house trunk is pulled on several seats (a Windows workstation, a laptop,
a Mac, Linux machines). This script is the single way ~/.claude/ is
brought into line with the tree, so no seat is ever hand-maintained:

  ~/.claude/hooks/*.py        <- scripts/hooks/           (core hooks)
  ~/.claude/themes/house.json <- scripts/claude-code/themes/house.json
  ~/.claude/settings.json     <- the WIRINGS below merged + theme custom:house
                                 + the transcript-retention floor
                                 (every other key preserved)

POSIX seats get symlinks (the repo copy IS the live copy). Windows gets
copies (symlinks need Developer Mode/admin); re-run after pulling to
refresh them, and `--check` reports when they have drifted.

Hook commands use `python` on Windows and `python3` elsewhere. Wirings are
deduplicated by hook BASENAME, never by exact command string, so a seat
that already carries `python C:\\...\\session-start-orient.py` is left
alone rather than double-wired (a second SessionStart double-fires).

Usage:  python scripts/claude-code/install-seat.py [--check]
Exit 1 from --check means the live seat lags the tree.
"""
import hashlib
import json
import os
import shutil
import sys

OPUS = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CLAUDE_DIR = os.environ.get('CLAUDE_CONFIG_DIR') or os.path.expanduser('~/.claude')
WIN = os.name == 'nt'
PY = 'python' if WIN else 'python3'

HOOK_FILES = ['hook_log.py', 'session-start-orient.py', 'user-prompt-context.py',
              'pre-compact-preserve.py', 'stop-maintenance-check.py', 'post-edit-verify.py',
              'coord_presence.py', 'session-end-presence.py', 'post-edit-skill-lint.py',
              'compact_capsule.py', 'post-compact-record.py', 'session-start-compact-restore.py',
              'shared-worktree-guard.py']
WIRINGS = [  # (event, hook basename, matcher, timeout)
    ('SessionStart', 'session-start-orient', None, 10),
    ('UserPromptSubmit', 'user-prompt-context', None, 5),
    ('SessionStart', 'session-start-compact-restore', 'compact', 10),  # puts the capsule back after a compaction
    ('PreCompact', 'pre-compact-preserve', None, 10),                 # writes the capsule (compact_capsule.py)
    ('PostCompact', 'post-compact-record', None, 10),                 # notes what the summary left out
    ('PreToolUse', 'shared-worktree-guard', 'Bash', 5),               # Lex domus V.1.9 shared working copy guard
    ('Stop', 'stop-maintenance-check', None, 10),
    ('PostToolUse', 'post-edit-verify', 'Write|Edit', 5),
    ('PostToolUse', 'post-edit-skill-lint', 'Write|Edit|MultiEdit', 30),
    ('SessionEnd', 'session-end-presence', None, 5),
]
LINKS = [(os.path.join(OPUS, 'scripts', 'hooks', f), os.path.join(CLAUDE_DIR, 'hooks', f)) for f in HOOK_FILES]
LINKS.append((os.path.join(OPUS, 'scripts', 'claude-code', 'themes', 'house.json'),
              os.path.join(CLAUDE_DIR, 'themes', 'house.json')))
# subagent definitions: canonical in the tree (linted, forge-gated), derived into the seat
_AGENTS = os.path.join(OPUS, 'scripts', 'claude-code', 'agents')
LINKS += [(os.path.join(_AGENTS, f), os.path.join(CLAUDE_DIR, 'agents', f))
          for f in sorted(os.listdir(_AGENTS)) if f.endswith('.md')]
# Claude Code deletes session transcripts older than cleanupPeriodDays (default 30, minimum 1, 0 is
# rejected). Speculum's ingest is the long-term copy, but a seat that misses a run for a month would
# lose sessions outright, so every seat keeps transcripts effectively forever.
RETENTION_DAYS = 36500


def sha(path):
    with open(path, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


def install_link(src, dst):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if WIN:
        if os.path.exists(dst) and not os.path.islink(dst) and sha(src) == sha(dst):
            return 'ok'
        shutil.copyfile(src, dst)
        return 'copied'
    if os.path.islink(dst) and os.path.realpath(dst) == os.path.realpath(src):
        return 'ok'
    if os.path.lexists(dst):
        os.remove(dst)
    os.symlink(src, dst)
    return 'linked'


def check_link(src, dst):
    if not os.path.lexists(dst):
        return 'MISSING'
    if os.path.islink(dst):
        return 'ok' if os.path.realpath(dst) == os.path.realpath(src) else 'WRONG-TARGET'
    return 'ok' if sha(src) == sha(dst) else 'DRIFTED'


def load_settings(path):
    if not os.path.exists(path):
        return {}
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def wired(entries, basename):
    """True if any hook command in these entries invokes <basename>.py."""
    for e in entries:
        for h in e.get('hooks', []):
            cmd = h.get('command', '')
            if os.path.basename(cmd.replace('\\', '/').split()[-1] if cmd.strip() else '') == basename + '.py' \
               or (basename + '.py') in cmd:
                return True
    return False


def merge_settings(s):
    changed = []
    hooks = s.setdefault('hooks', {})
    for event, base, matcher, timeout in WIRINGS:
        entries = hooks.setdefault(event, [])
        if wired(entries, base):
            continue
        entry = {'hooks': [{'type': 'command',
                            'command': f'{PY} ~/.claude/hooks/{base}.py',
                            'timeout': timeout}]}
        if matcher:
            entry = {'matcher': matcher, **entry}
        entries.append(entry)
        changed.append(event)
    if s.get('theme') != 'custom:house':
        s['theme'] = 'custom:house'
        changed.append('theme')
    if 'tui' not in s:  # house default: fullscreen renderer (operator ruling 2026-08-25); a seat may override
        s['tui'] = 'fullscreen'
        changed.append('tui')
    if 'crossSessionInbound' not in s:
        # House default (2026-08-26): external coord writers (the amore
        # pipe_post, the iris daemon door) assert no permission class, and a
        # bypass-permissions session holds classless posts ~5m then drops
        # them silently. 'accept' makes coord messages into Claude sessions
        # actually deliver. A seat may override.
        s['crossSessionInbound'] = 'accept'
        changed.append('crossSessionInbound')
    if s.get('cleanupPeriodDays', 30) < RETENTION_DAYS:
        s['cleanupPeriodDays'] = RETENTION_DAYS
        changed.append('cleanupPeriodDays')
    return changed


def main():
    check = '--check' in sys.argv
    settings_path = os.path.join(CLAUDE_DIR, 'settings.json')
    bad = 0
    for src, dst in LINKS:
        state = check_link(src, dst) if check else install_link(src, dst)
        if state not in ('ok', 'linked', 'copied'):
            bad += 1
        print(f'  {state:13} {dst}')
    s = load_settings(settings_path)
    if check:
        missing = [ev for ev, base, _, _ in WIRINGS if not wired(s.get('hooks', {}).get(ev, []), base)]
        if s.get('theme') != 'custom:house':
            missing.append('theme')
        if s.get('cleanupPeriodDays', 30) < RETENTION_DAYS:
            missing.append('cleanupPeriodDays')
        if missing:
            bad += 1
        print(f"  {'MISSING' if missing else 'ok':13} settings.json wiring{': ' + ', '.join(missing) if missing else ''}")
        print('DRIFT — run install-seat.py' if bad else 'Clean — seat matches the tree.')
        sys.exit(1 if bad else 0)
    changed = merge_settings(s)
    os.makedirs(CLAUDE_DIR, exist_ok=True)
    with open(settings_path, 'w', encoding='utf-8') as f:
        json.dump(s, f, indent=2)
        f.write('\n')
    print(f"  settings.json {'merged: ' + ', '.join(changed) if changed else 'already wired'}")
    print(f'installed -> {CLAUDE_DIR}  ({"copies (Windows)" if WIN else "symlinks"})')


if __name__ == '__main__':
    main()
