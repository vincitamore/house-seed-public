#!/usr/bin/env python3
"""shared-worktree-guard — mechanical enforcement for Lex domus V.1.9 (The shared working copy).

Blocks whole-tree staging, stashing, autostashing, hard-resets, or aborting peer
rebases/merges on a working copy whenever ~/.house/coord/presence/ reports
another live session active in the same tree. Explicit path-targeted commands
and commands targeting an isolated worktree under Documents/worktrees/ or
.worktrees/ always pass.

Modes:
  (stdin: Claude Code / Cursor PreToolUse JSON)   exit 0 = allow, exit 2 = block
  --self-test                                     run built-in positive/negative checks
"""
from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

try:
    import coord_presence as cp
except Exception:
    cp = None


# Patterns for whole-tree destructive/wildcard git verbs (Lex domus V.1.9).
BLOCKED_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("git add wildcard (-A/--all/.)", re.compile(r"\bgit\b[^;&|\n]*\badd\b[^;&|\n]*(?:\s-(?:A|u)\b|\s--all\b|\s\.(?:\s|$))")),
    ("git commit -a/--all", re.compile(r"\bgit\b[^;&|\n]*\bcommit\b[^;&|\n]*(?:\s-[a-zA-Z]*a[a-zA-Z]*\b|\s--all\b)")),
    ("git stash (mutating)", re.compile(r"\bgit\b[^;&|\n]*\bstash\b(?!\s+(?:list|show)\b)")),
    ("git --autostash", re.compile(r"\bgit\b[^;&|\n]*--autostash\b")),
    ("git reset --hard", re.compile(r"\bgit\b[^;&|\n]*\breset\b[^;&|\n]*--hard\b")),
    ("git checkout/restore whole-tree (.)", re.compile(r"\bgit\b[^;&|\n]*\b(?:checkout\s+--\s+\.|restore\s+(?:--staged\s+)?\.)(?:\s|$)")),
    ("git rebase/merge --abort", re.compile(r"\bgit\b[^;&|\n]*\b(?:rebase|merge)\b[^;&|\n]*--abort\b")),
    ("git clean -f", re.compile(r"\bgit\b[^;&|\n]*\bclean\b[^;&|\n]*-[a-zA-Z]*f")),
]

ISOLATED_WORKTREE_RE = re.compile(
    r"\bgit\s+-C\s+[\"']?[^\"'\s]*(?:[/\\]worktrees[/\\]|[/\\]\.worktrees[/\\])",
    re.IGNORECASE,
)


def detect_violation(cmd: str) -> str | None:
    """Return the violated V.1.9 pattern label, or None if the command is safe."""
    if not cmd or "git" not in cmd:
        return None
    if ISOLATED_WORKTREE_RE.search(cmd):
        return None
    for label, pat in BLOCKED_PATTERNS:
        if pat.search(cmd):
            return label
    return None


def live_peers_in_tree(target_cwd: str | None = None, self_session: str | None = None) -> list[dict]:
    """Return live peer presence records sharing the same tree (excluding self_session)."""
    if cp is None:
        return []
    try:
        entries = cp.live_roster() if hasattr(cp, "live_roster") else []
    except Exception:
        entries = []
    if not entries:
        pdir = getattr(cp, "PRESENCE_DIR", Path.home() / ".house" / "coord" / "presence")
        if pdir.exists():
            for f in pdir.glob("*.json"):
                try:
                    entries.append(json.loads(f.read_text(encoding="utf-8")))
                except Exception:
                    continue
    norm_cwd = os.path.normcase(os.path.abspath(target_cwd or os.getcwd()))
    peers: list[dict] = []
    for e in entries:
        if self_session and e.get("session_id") == self_session:
            continue
        ecwd = e.get("cwd")
        etree = (e.get("tree") or "").lower()
        if ecwd and os.path.normcase(os.path.abspath(ecwd)) == norm_cwd:
            peers.append(e)
        elif etree and Path(norm_cwd).name.lower() == etree:
            peers.append(e)
    return peers


def evaluate(cmd: str, peers: list[dict]) -> tuple[bool, str]:
    """Return (allowed, message)."""
    if not peers:
        return True, ""
    hit = detect_violation(cmd)
    if not hit:
        return True, ""
    peer_desc = ", ".join(
        f"{p.get('harness', '?')}/{p.get('model') or '?'} (pid {p.get('pid', '?')})"
        for p in peers[:4]
    )
    msg = (
        f"BLOCKED by Lex domus V.1.9 (shared-worktree-guard): `{hit}` is refused while "
        f"{len(peers)} live peer session(s) share this working copy [{peer_desc}]. "
        "Stage explicit paths (`git add -- <files>`), inspect `git diff --cached`, or land "
        "from an isolated worktree under Documents/worktrees/ (V.1.4)."
    )
    return False, msg


def self_test() -> int:
    fake_peers = [{"harness": "omp", "model": "opus", "pid": 99999, "tree": "opus"}]
    cases = [
        ("git add -A", fake_peers, False),
        ("git add .", fake_peers, False),
        ("git commit -am 'wip'", fake_peers, False),
        ("git stash push -m x", fake_peers, False),
        ("git pull --rebase --autostash", fake_peers, False),
        ("git reset --hard HEAD~1", fake_peers, False),
        ("git rebase --abort", fake_peers, False),
        ("git add -- context/lex-domus.md", fake_peers, True),
        ("git stash list", fake_peers, True),
        ("git -C C:/Users/YourUser/Documents/worktrees/foo add -A", fake_peers, True),
        ("git add -A", [], True),
    ]
    for cmd, peers, expect_allow in cases:
        ok, msg = evaluate(cmd, peers)
        if ok != expect_allow:
            print(f"FAIL: cmd={cmd!r} peers={len(peers)} expected={expect_allow} got={ok} ({msg})", file=sys.stderr)
            return 1
    print(f"PASS: shared-worktree-guard self-test ({len(cases)}/{len(cases)} cases)")
    return 0


def main() -> int:
    if "--self-test" in sys.argv:
        return self_test()
    try:
        payload = json.loads(sys.stdin.read() or "{}")
    except Exception:
        return 0
    tool_input = payload.get("tool_input") or {}
    cmd = tool_input.get("command") or tool_input.get("CommandLine") or ""
    if not detect_violation(cmd):
        return 0
    peers = live_peers_in_tree(payload.get("cwd"), payload.get("session_id"))
    ok, msg = evaluate(cmd, peers)
    if not ok:
        print(msg, file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
