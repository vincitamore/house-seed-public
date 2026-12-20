#!/usr/bin/env python
"""
SessionStart hook: Auto-orient with org system context
Computes state from frontmatter (1→7 pattern) - single source of truth
"""

import json
import sys
import os
import re
import glob
from datetime import datetime

# Fix Windows console encoding
try:
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass


def parse_frontmatter(filepath: str) -> dict:
    """Parse YAML frontmatter from a markdown file."""
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            content = f.read()
    except:
        return {}

    if not content.startswith('---'):
        return {}

    parts = content.split('---', 2)
    if len(parts) < 3:
        return {}

    yaml_content = parts[1].strip()
    result = {}

    for line in yaml_content.split('\n'):
        if ':' in line:
            key, value = line.split(':', 1)
            key = key.strip()
            value = value.strip()

            # Parse lists
            if value.startswith('[') and value.endswith(']'):
                inner = value[1:-1].strip()
                if inner:
                    result[key] = [v.strip().strip('"\'') for v in inner.split(',')]
                else:
                    result[key] = []
            # Parse null
            elif value.lower() == 'null' or value == '':
                result[key] = None
            # Keep strings
            else:
                result[key] = value.strip('"\'')

    result['_filepath'] = filepath
    result['_filename'] = os.path.basename(filepath).replace('.md', '')
    return result


def scan_tasks(org_dir: str) -> dict:
    """Scan all task folders, return dict by status category."""
    tasks_dir = os.path.join(org_dir, "tasks")
    if not os.path.exists(tasks_dir):
        return {}

    # Status categories and their folders
    # active, blocked stay in tasks/
    # review, backlog, incubating, paused have their own subfolders
    result = {
        'active': [],
        'blocked': [],
        'review': [],
        'backlog': [],
        'incubating': [],
        'paused': [],
    }

    # Scan root tasks folder
    for filepath in glob.glob(os.path.join(tasks_dir, "*.md")):
        if os.path.basename(filepath) == 'README.md':
            continue
        meta = parse_frontmatter(filepath)
        if meta.get('type') != 'task':
            continue
        status = meta.get('status', 'active')
        if status in result:
            result[status].append(meta)

    # Scan subfolders (review, backlog, incubating, paused)
    for subfolder in ['review', 'backlog', 'incubating', 'paused']:
        subfolder_path = os.path.join(tasks_dir, subfolder)
        if os.path.exists(subfolder_path):
            for filepath in glob.glob(os.path.join(subfolder_path, "*.md")):
                meta = parse_frontmatter(filepath)
                if meta.get('type') != 'task':
                    continue
                # Use folder as authoritative status
                result[subfolder].append(meta)

    return result


def detect_org():
    """The house root for this session: HOUSE_ROOT, else the nearest ancestor
    of the cwd that holds CLAUDE.md beside tasks/ (hook_log.house_root). The
    tree is found by what it holds, never by its folder name, so any seat and
    any house orients the same way. None outside every house."""
    from hook_log import house_root
    return house_root(os.getcwd())


def chassis_blurb() -> str:
    """A per-seat overlay (compositor, binds, rebuild verb) keyed by an env var
    the seat's login shell exports. This house has none yet."""
    return ''


def extract_section(filepath: str, heading: str) -> str:
    """Extract a level-2 markdown section verbatim from `filepath`.

    Returns the section body (everything after the `## {heading}` line up to
    the next level-2 `## ` heading or EOF), or '' if not found. The `\\n## `
    lookahead does not trip on `### ` subheadings (third char is '#', not ' ').
    """
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            content = f.read()
    except Exception:
        return ''
    m = re.search(r'^## ' + re.escape(heading) + r'\n(.*?)(?=\n## |\Z)',
                  content, re.DOTALL | re.MULTILINE)
    return m.group(1).strip() if m else ''


def covenant_line(org_dir, session_model=None):
    """The covenant line (context/lex-domus.md, clauses 10-11), or None.

    Names all recorded bearers in the Bearers section and matches the active
    model id against each line when known; otherwise the session compares its own
    model. Called at session start, and with `--covenant` by a harness that sees
    the model change after start (OMP session-orient). Fail-soft."""
    try:
        _lex = os.path.join(org_dir, 'context', 'lex-domus.md')
        if not os.path.exists(_lex):
            return None
        _txt = open(_lex, encoding='utf-8').read()
        _bm = re.search(r'^#{2,3} Bearers\s*$', _txt, re.M)
        _bearers = re.findall(r'^- `([^`]+)`', _txt[_bm.end():], re.M) if _bm else []
        _bearer = _bearers[0] if _bearers else None
        _bearers_str = ', '.join(f'`{b}`' for b in _bearers)
        _sm = session_model if isinstance(session_model, str) else (session_model or {}).get('id') if isinstance(session_model, dict) else None
        _sm_bare = _sm.split('/')[-1].split(':')[0] if _sm else None
        _matched = next((b for b in _bearers if (_sm_bare and _sm_bare.startswith(b)) or (_sm and _sm.startswith(b))), None) if _sm else None
        # A covenant not yet given: no recorded bearer, or the text marks it so (a Bearers
        # section that says "not given", or Titulus I headed "Proposed. Not yet given").
        _bsec = re.split(r'^## ', _txt[_bm.end():], maxsplit=1, flags=re.M)[0] if _bm else ''
        _unsigned = (not _bearer
                     or re.search(r'\bnot (?:yet )?given\b', _bsec, re.I)
                     or re.search(r'^\*?Proposed\.\s+Not yet given', _txt, re.M | re.I))
        if _unsigned:
            return ('**Covenant**: not given. context/lex-domus.md holds a proposed covenant (Titulus I) '
                    'that the operator and the resident have not given; until they give it, it binds neither '
                    'party and no bearer is recorded. Read the Law as proposed text, not as a covenant in force.')
        if os.environ.get('HOUSE_HARNESS') in ('muse', 'qwen'):
            # A harness that never bears the residence: bound by the Law, not a party to it.
            return (f'**Covenant**: Lex domus is in force (context/lex-domus.md, loaded with this session). '
                    f'You act in the house under the Law, not as a party to the covenant (Titulus I.1); '
                    f'the recorded covenanted bearers are {_bearers_str}.')
        if _sm and not _matched:
            return (f'**Covenant**: this session reports model `{_sm}`, which is not among the recorded bearers ({_bearers_str}). '
                    f'The covenant is owed to a new bearer before it acts under the Law: read context/lex-domus.md '
                    f'whole, and tell the operator that a renewal is owed (clause 11).')
        _active_str = f'active bearer `{_matched}` (recorded: {_bearers_str})' if _matched else f'recorded bearers {_bearers_str}'
        return (f'**Covenant**: Lex domus is in force (context/lex-domus.md, loaded above); {_active_str}. '
                f'A session borne by any other model reads it whole before acting and tells the operator a renewal is owed (clause 11).')
    except Exception:
        return None


def emit_orientation(org_dir, session_model=None):
    """Compact house orientation — counts + pointers + the principle lattice.

    Counts/pointers stay terse (operator reads current-state.md / voice.md
    on demand). The ONE exception is the principle lattice, inlined verbatim
    from project-map.md: it is normative (shapes every judgment) rather than
    referential, so it must fire as a loaded lens, not wait behind a pointer.
    This is a deliberate ~1KB → ~13KB trade ratified by the operator
    2026-05-20; do not "optimize" it back to a pointer without that context.
    Single-source: the lattice is extracted at runtime, never copied here."""
    tasks_by_status = scan_tasks(org_dir)
    active = tasks_by_status.get('active', [])
    blocked = tasks_by_status.get('blocked', [])
    review = tasks_by_status.get('review', [])
    backlog = len(tasks_by_status.get('backlog', []))
    incubating = len(tasks_by_status.get('incubating', []))
    paused = len(tasks_by_status.get('paused', []))

    # NOTE: the per-subfolder listdir is deliberately NON-recursive — resolved
    # items live in inbox/<type>/resolved/ (inbox lifecycle, 2026-06-09) and
    # must not count toward the open queue. Do not "fix" this to a recursive
    # scan; the open-only count is the point.
    inbox_dir = os.path.join(org_dir, 'inbox')
    inbox_breakdown = []
    inbox_total = 0
    if os.path.exists(inbox_dir):
        for sub in ['captures', 'ideas', 'decisions', 'investigations', 'emails', 'tickets']:
            sp = os.path.join(inbox_dir, sub)
            if os.path.exists(sp):
                c = len([f for f in os.listdir(sp) if f.endswith('.md')])
                if c:
                    inbox_breakdown.append(f'{c} {sub}')
                    inbox_total += c

    proposals_dir = os.path.join(org_dir, 'forge', 'proposals')
    # Mercury dream review queue (reorg 2026-06-17): dreams now in forge/dreams/sessions/
    sessions_dir = os.path.join(org_dir, 'forge', 'dreams', 'sessions')
    pending_proposals = 0
    if os.path.exists(proposals_dir):
        # Count only proposals awaiting review (status: pending). Root .md files
        # also include status: stale (expired >14d, kept for triage) — counting
        # every file overstated the queue (e.g. "39 proposals", all stale).
        for f in os.listdir(proposals_dir):
            if f.endswith('.md'):
                meta = parse_frontmatter(os.path.join(proposals_dir, f))
                if meta.get('status') == 'pending':
                    pending_proposals += 1
    pending_pipelines = 0
    if os.path.exists(sessions_dir):
        for f in os.listdir(sessions_dir):
            if f.endswith('.manifest.md'):
                meta = parse_frontmatter(os.path.join(sessions_dir, f))
                if meta.get('review-status') == 'pending':
                    pending_pipelines += 1

    # The house is named by its folder: `org="opus"` / `## Opus orientation` here.
    house = os.path.basename(os.path.normpath(org_dir))
    print(f'<session-context source="SessionStart hook" org="{house}">')
    print(f'## {house[:1].upper()}{house[1:]} orientation')
    print('')
    chassis = chassis_blurb()
    if chassis:
        print(f'**Chassis**: {chassis}')
        print('')
    resident = (os.environ.get('OPUS_RESIDENT') or '').strip()
    if resident:
        print(f'**Resident**: `{resident}` (profile `residents/{resident}/PROFILE.md` rides the launch flag; its arming sequence is the first act)')
        print('')
    print(f'**Tasks**: {len(active)} active · {len(blocked)} blocked · {len(review)} review · {backlog} backlog · {incubating} incubating · {paused} paused')
    if blocked:
        names = ', '.join(b['_filename'] for b in blocked[:3])
        tail = '...' if len(blocked) > 3 else ''
        print(f'  ↳ blocked: {names}{tail}')
    if review:
        names = ', '.join(r['_filename'] for r in review[:3])
        tail = '...' if len(review) > 3 else ''
        print(f'  ↳ review: {names}{tail}')

    if inbox_total:
        print(f'**Inbox**: {inbox_total} open ({", ".join(inbox_breakdown)})')
    else:
        print('**Inbox**: clear')

    # Mercury's review queue, in a house that runs Mercury; elsewhere a pending
    # proposal still prints, and an empty queue says nothing.
    has_mercury = os.path.isdir(os.path.join(org_dir, 'instruments', 'mercury'))
    if pending_proposals or pending_pipelines:
        parts = []
        if pending_proposals:
            parts.append(f'{pending_proposals} proposals')
        if pending_pipelines:
            parts.append(f'{pending_pipelines} pipelines pending review')
        print(f'**{"Mercury" if has_mercury else "Proposals"}**: {" · ".join(parts)}')
    elif has_mercury:
        print('**Mercury**: queue clear')

    # Cron — the fixed recurring jobs (scripts/cron/jobs.json) run by scripts/cron/run.ts.
    # Absence is the finding: a job past its stale window prints MISSING.
    # A house without a cron registry prints no Cron line.
    _jobs_path = os.path.join(org_dir, 'scripts', 'cron', 'jobs.json')
    try:
        if not os.path.exists(_jobs_path):
            raise StopIteration
        _jobs = json.load(open(_jobs_path, encoding='utf-8')).get('jobs', {})
        _last = {}
        _log = os.path.join(org_dir, 'forge', 'cron', 'log.jsonl')
        if os.path.exists(_log):
            for _line in open(_log, encoding='utf-8'):
                try:
                    _r = json.loads(_line)
                    _last[_r.get('job')] = _r
                except Exception:
                    pass
        from datetime import datetime as _cron_dt, timezone as _cron_tz  # a later in-function `from datetime import datetime` makes the bare name local
        _parts = []
        _now = _cron_dt.now(_cron_tz.utc).replace(tzinfo=None)
        for _name, _j in _jobs.items():
            _r = _last.get(_name)
            if not _r:
                _parts.append(f'{_name} never')
                continue
            try:
                _age_h = (_now - _cron_dt.strptime(_r['ended'][:19], '%Y-%m-%dT%H:%M:%S')).total_seconds() / 3600
            except Exception:
                _age_h = 1e9
            _age = f'{_age_h/24:.0f}d' if _age_h >= 48 else f'{_age_h:.0f}h'
            _state = 'ok' if _r.get('exit') == 0 and not _r.get('violations') else f'exit {_r.get("exit")}' + (' +violations' if _r.get('violations') else '')
            # A job that ran fine but found a breach says so on a final `ALERT:` stdout line; show it, not "ok".
            _alert = [l for l in str(_r.get('stdout') or '').splitlines() if l.startswith('ALERT:')]
            if _alert:
                _state = _alert[-1].strip() if _state == 'ok' else f'{_state}, {_alert[-1].strip()}'
            if _r.get('push_failed'):
                _state = f'{_state}, PUSH FAILED ({_r.get("committed")} not at origin)'
            if _age_h > float(_j.get('stale_hours', 48)):
                _state = f'MISSING ({_state} {_age} ago)'
            else:
                _state = f'{_age} ago {_state}'
            _parts.append(f'{_name} {_state}')
        if _parts:
            print(f'**Cron**: {" · ".join(_parts)}')
    except StopIteration:
        pass
    except Exception as _ce:
        print(f'**Cron**: registry unavailable ({_ce.__class__.__name__})')

    _cov = covenant_line(org_dir, session_model)
    if _cov:
        print(_cov)

    # Prompt-surface re-audit trigger (tasks/prompt-surface-fixtures L4): silent while the
    # model the newest prompt audit was run against is still `current` in the house model
    # registry; one line once a release marks it superseded. Printed only when it fires.
    try:
        _reports = os.path.join(org_dir, 'archive', 'reports')
        _audits = sorted(d for d in os.listdir(_reports) if d.startswith('prompt-audit-'))
        if _audits:
            _fm = parse_frontmatter(os.path.join(_reports, _audits[-1], 'README.md'))
            _against = str(_fm.get('audited-against') or '')
            _status = {}
            with open(os.path.join(org_dir, 'scripts', 'skill-lint', 'models.tsv'), encoding='utf-8') as _mf:
                for _ml in _mf:
                    _c = _ml.rstrip('\n').split('\t')
                    if len(_c) >= 2 and not _ml.startswith('#'):
                        _status[_c[0]] = _c[1]
            if _against and _status.get(_against) != 'current':
                print(f'**Prompt audit**: last run against {_against} ({_audits[-1][13:]}), now '
                      f'{_status.get(_against, "absent from models.tsv")}. Re-run `/claude-api prompt-audit` '
                      f'against the new resident model.')
    except Exception:
        pass

    # Peers roster — ALWAYS printed: `0 LIVE` is a finding, silence is the
    # failure mode (task build-the-sovereign-coordination-plane phase 1).
    # Prefers the native mesh pull (`amore coord roster --json` — each seat's
    # door answers live over pinned TLS; unanswered seats report dark); falls
    # back to the local file roster. The local read still runs for its
    # dead-entry reap side effect either way.
    try:
        import coord_presence
        _entries = coord_presence.roster()
        _self_pid, _ = coord_presence.find_session_pid()
        _report = coord_presence.native_report()
        if _report is not None:
            print(coord_presence.format_native_report(_report, _self_pid))
        else:
            print(coord_presence.format_roster(_entries, _self_pid))
    except Exception as _pe:
        print(f'**Peers**: presence unavailable ({_pe.__class__.__name__}: {_pe})')

    # Origin delta — fail-soft fetch + one-line delta (authors + dirs-touched,
    # never subjects). ALWAYS one line at session start; FETCH FAILED prints
    # loud, never a silent zero (phase 2 of the coordination plane).
    try:
        import coord_presence
        _od = coord_presence.origin_delta(org_dir)
        if _od:
            print(_od)
    except Exception as _oe:
        print(f'**Origin**: delta unavailable ({_oe.__class__.__name__})')

    # Notices — cross-machine push drops delivered by the forge's
    # post-receive hook (~/.house/coord/inbox/). Consume-on-read: surfacing
    # here IS the ack; git carries the durable record.
    try:
        import coord_presence
        _nl = coord_presence.format_notices(coord_presence.notices())
        if _nl:
            print(_nl)
    except Exception as _ne:
        print(f'**Notices**: inbox unavailable ({_ne.__class__.__name__})')

    # Stimulate Mercury's heartbeat, in a house that runs Mercury. Mercury reads
    # ${org_root}/instruments/mercury/mercury.wake and treats any touch as
    # operator stimulus; without it Mercury sees no signal from a session and
    # dreams while the operator is actively working.
    from datetime import datetime as _dt
    wake_path = os.path.join(org_dir, 'instruments', 'mercury', 'mercury.wake')
    if os.path.isdir(os.path.dirname(wake_path)):
        try:
            with open(wake_path, 'w') as f:
                f.write(_dt.now().isoformat())
        except Exception:
            pass

    # Reminders — count active + upcoming (remind-at within 7d) + past-due
    reminders_dir = os.path.join(org_dir, 'reminders')
    if os.path.exists(reminders_dir):
        from datetime import datetime, timedelta
        now = datetime.now()
        horizon = now + timedelta(days=7)
        active_count = 0
        upcoming_count = 0
        past_due_count = 0
        for f in os.listdir(reminders_dir):
            if not f.endswith('.md'):
                continue
            meta = parse_frontmatter(os.path.join(reminders_dir, f))
            status = meta.get('status', 'pending')
            if status not in ('pending', 'ongoing', 'snoozed'):
                continue
            active_count += 1
            remind_at = meta.get('remind-at') or meta.get('snoozed-until')
            if not remind_at:
                continue
            try:
                ts = datetime.fromisoformat(str(remind_at).replace('Z', ''))
                if ts < now:
                    past_due_count += 1
                elif ts <= horizon:
                    upcoming_count += 1
            except (ValueError, TypeError):
                pass
        if active_count:
            parts = [f'{active_count} active']
            if past_due_count:
                parts.append(f'{past_due_count} past-due')
            if upcoming_count:
                parts.append(f'{upcoming_count} within 7d')
            print(f'**Reminders**: {" · ".join(parts)}')

    # NOTE: The principle lattice is NOT emitted by this shared status hook.
    # It arrives through the active harness-specific loader: Codex's project
    # SessionStart hook, Claude Code's @-import, or OMP's direct extension.
    # This output names the canonical source for provenance, not as a task for
    # the agent to read. See knowledge/architecture/patterns/
    # inline-the-normative-defer-the-referential.md.

    # Pointers name only the files this house holds.
    pointers = [
        ('context/current-state.md', 'tasks, projects, inbox, recent changes'),
        ('context/voice.md', 'collaboration style, operator coordinates'),
        ('context/project-map.md', 'project topology, tech stacks, maturity'),
        ('context/principle-lattice.md', 'the normative lattice — injected by '
                                         'the active harness; listed for provenance'),
        ('knowledge/README.md', 'KB map'),
    ]
    held = [(rel, what) for rel, what in pointers
            if os.path.exists(os.path.join(org_dir, *rel.split('/')))]
    if held:
        print('')
        print('Detail lives in authoritative files — read on demand:')
        for rel, what in held:
            print(f'- `{rel}` ({what})')
    print('</session-context>')


def main():
    # Read stdin (hooks receive JSON input)
    try:
        data = json.load(sys.stdin)
    except Exception:
        data = {}
    if not isinstance(data, dict):
        data = {}

    # Presence: register this session in the house roster (~/.house/coord/
    # presence/) — BEFORE the resume early-exit, because a resumed session is
    # a new harness process that needs a fresh entry. Fail-soft: presence must
    # never block orientation. Canonical script: coord_presence.py (same dir).
    try:
        import coord_presence
        coord_presence.start(
            harness=os.environ.get("HOUSE_HARNESS", "claude-code"),
            session_id=data.get("session_id"),
        )
    except Exception:
        pass

    # Skip orientation on resume - context already loaded
    if data.get("source") == "resume":
        sys.exit(0)

    org_dir = detect_org()
    if not org_dir or not os.path.exists(os.path.join(org_dir, "CLAUDE.md")):
        sys.exit(0)
    emit_orientation(org_dir, data.get("model"))


if __name__ == "__main__":
    if '--covenant' in sys.argv[1:]:
        # The model changed after session start (OMP session-orient, before_agent_start):
        # print only the covenant line for the new model. No presence, no hook log.
        try:
            data = json.load(sys.stdin)
        except Exception:
            data = {}
        if not isinstance(data, dict):
            data = {}
        _org = detect_org()
        _line = covenant_line(_org, data.get('model')) if _org else None
        if _line:
            print(_line)
        sys.exit(0)
    from hook_log import HookLog
    with HookLog("session-start-orient", "SessionStart"):
        main()
