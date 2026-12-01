"""
Shared hook execution logger.

Context-manager pattern for hooks to record execution telemetry
to instruments/mercury/hook-exec.jsonl. Logging must never break hooks.

Usage:
    from hook_log import HookLog
    with HookLog("session-start-orient", "SessionStart") as log:
        main()
        log["trigger"] = "auto"   # optional: extra fields merged into the log line
"""

import json
import os
import re
import time
from contextlib import contextmanager


ROOT_ENV = 'HOUSE_ROOT'


def _is_house_root(d: str) -> bool:
    """A house root holds an orientation file (CLAUDE.md, or AGENT.md) beside
    tasks/. The same rule as vitrum's resolveOrgRoot. The harness's own config
    directory (~/.claude, which can hold a user CLAUDE.md and a tasks/ dir of
    its own) is never a house."""
    if os.path.basename(os.path.normpath(d)).lower() in ('.claude', '.cursor', '.codex'):
        return False
    cfg = os.environ.get('CLAUDE_CONFIG_DIR')
    if cfg and os.path.normcase(os.path.abspath(d)) == os.path.normcase(os.path.abspath(cfg)):
        return False
    has_orient = (os.path.isfile(os.path.join(d, 'CLAUDE.md'))
                  or os.path.isfile(os.path.join(d, 'AGENT.md')))
    return has_orient and os.path.isdir(os.path.join(d, 'tasks'))


def find_house_root(start: str):
    """Nearest ancestor of `start` (a directory or a file) that is a house
    root, or None."""
    if not start:
        return None
    d = os.path.abspath(os.path.expanduser(start))
    if not os.path.isdir(d):
        d = os.path.dirname(d)
    while True:
        if os.path.isdir(d) and _is_house_root(d):
            return d
        up = os.path.dirname(d)
        if up == d:
            return None
        d = up


_SLUG_RE = re.compile(r'[/\\]\.(?:claude|cursor)[/\\]projects[/\\]([^/\\]+)')


def _flatten(name: str) -> str:
    return re.sub(r'[^A-Za-z0-9]', '-', name)


def decode_project_slug(slug: str):
    """Claude Code names a session's transcript directory after the project
    path with every non-alphanumeric character flattened to '-'. That is
    lossy, so the path is recovered by walking the filesystem: at each level,
    the entry whose flattened name prefixes the rest of the slug. Returns the
    directory, or None when no walk reproduces the slug."""
    m = re.match(r'^([A-Za-z])-+(.*)$', slug) if os.name == 'nt' else None
    if m:
        base, rest = m.group(1).upper() + ':\\', m.group(2)
    elif slug.startswith('-') and os.name != 'nt':
        base, rest = '/', slug[1:]
    else:
        return None
    budget = [64]

    def walk(d, rest):
        if not rest:
            return d
        if budget[0] <= 0:
            return None
        budget[0] -= 1
        try:
            names = os.listdir(d)
        except OSError:
            return None
        for n in sorted(names, key=len, reverse=True):
            f = _flatten(n)
            if rest == f or rest.startswith(f + '-'):
                p = os.path.join(d, n)
                if os.path.isdir(p):
                    r = walk(p, rest[len(f) + 1:])
                    if r:
                        return r
        return None

    return walk(base, rest)


MARKER = '.house-root'


def find_marked_root(start: str):
    """A pruned working folder OUTSIDE a house (a resident's, built by
    residents/lib/workdir.sh) names its house in a `.house-root` file holding
    the house's absolute path. Nearest marker at or above `start` whose path
    is a house root, or None."""
    if not start:
        return None
    d = os.path.abspath(os.path.expanduser(start))
    if not os.path.isdir(d):
        d = os.path.dirname(d)
    while True:
        m = os.path.join(d, MARKER)
        if os.path.isfile(m):
            try:
                with open(m, encoding='utf-8') as f:
                    target = f.readline().strip()
            except OSError:
                target = ''
            if target and os.path.isdir(target) and _is_house_root(target):
                return os.path.abspath(target)
        up = os.path.dirname(d)
        if up == d:
            return None
        d = up


def house_root(path: str = None):
    """Resolve the house root for a path inside it.

    `HOUSE_ROOT` (env) wins when set. Then a `.house-root` marker at or above
    `path` (a pruned working folder outside the tree that names its house).
    Otherwise the nearest ancestor of `path` that holds CLAUDE.md (or AGENT.md)
    beside tasks/, so the tree is found by what it holds, never by its folder
    name, on any seat. A Claude Code or Cursor transcript path
    (`~/.claude/projects/<slug>/...`) is resolved through its project slug
    instead. Returns None outside every house."""
    env = os.environ.get(ROOT_ENV)
    if env and os.path.isdir(os.path.expanduser(env)):
        return os.path.abspath(os.path.expanduser(env))
    if not path:
        return None
    m = _SLUG_RE.search(path)
    if m:
        decoded = decode_project_slug(m.group(1))
        if not decoded:
            return None
        return find_marked_root(decoded) or find_house_root(decoded)
    return find_marked_root(path) or find_house_root(path)


def org_root_from_path(path: str):
    """(name, root) for the house that holds `path`, or (None, None). The name
    is the root's folder name and is only a label; nothing routes on it."""
    root = house_root(path)
    if not root:
        return None, None
    return os.path.basename(os.path.normpath(root)), root


def _resolve_hook_log_path():
    """Each house logs to its own Mercury hook-exec.jsonl, resolved from the
    invoking session's cwd at call time. None outside a house."""
    root = house_root(os.getcwd())
    if not root:
        return None
    return os.path.join(root, 'instruments', 'mercury', 'hook-exec.jsonl')


@contextmanager
def HookLog(hook_name: str, event: str):
    """Record hook execution to hook-exec.jsonl. Never raises."""
    start = time.time()
    exit_code = 0
    error_msg = None
    extra = {}

    try:
        yield extra
    except SystemExit as e:
        exit_code = e.code if isinstance(e.code, int) else 0
        raise
    except Exception as e:
        exit_code = 1
        error_msg = str(e)[:200]
        raise
    finally:
        try:
            duration_ms = round((time.time() - start) * 1000)
            entry = {
                "ts": time.strftime("%Y-%m-%dT%H:%M:%S"),
                "hook": hook_name,
                "event": event,
                "exit_code": exit_code,
                "duration_ms": duration_ms,
                "error": error_msg,
            }
            for k, v in extra.items():
                entry.setdefault(k, v)
            log_path = _resolve_hook_log_path()
            if log_path and os.path.isdir(os.path.dirname(log_path)):
                with open(log_path, "a", encoding="utf-8") as f:
                    f.write(json.dumps(entry) + "\n")
        except Exception:
            pass  # Logging must never break hooks
