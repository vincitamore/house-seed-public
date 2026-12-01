"""Shared helpers for Cursor adapters over the house Claude Code hooks."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path


def read_stdin_json() -> tuple[dict, str]:
    """Read the hook payload, tolerating Cursor's BOM-prefixed stdin on Windows.

    Cursor writes the JSON as UTF-8 with a byte-order mark; text-mode stdin on a
    cp1252 console surfaces it as the literal "ï»¿" prefix, and json.loads then
    rejects the whole payload. Read bytes and decode utf-8-sig instead.
    """
    try:
        raw = sys.stdin.buffer.read().decode("utf-8-sig", errors="replace")
    except Exception:
        raw = sys.stdin.read()
    raw = raw.lstrip("\ufeff").lstrip("ï»¿").strip()
    if not raw:
        return {}, raw
    try:
        return json.loads(raw), raw
    except json.JSONDecodeError:
        return {}, raw


def org_root() -> Path:
    env = os.environ.get("ORG_ROOT")
    if env:
        p = Path(env).expanduser().resolve()
        if p.exists():
            return p
    cwd = Path.cwd().resolve()
    for parent in [cwd, *cwd.parents]:
        if (parent / "CLAUDE.md").exists() and (parent / "context").is_dir():
            return parent
    # Cursor adapters live at <org>/.cursor/hooks/
    here = Path(__file__).resolve()
    if here.parent.name == "hooks" and here.parent.parent.name == ".cursor":
        return here.parent.parent.parent
    return cwd


def canonical_hook(name: str) -> Path:
    """Prefer the live Claude install copy, then the repo mirror."""
    home = Path.home() / ".claude" / "hooks" / name
    if home.exists():
        return home
    repo = org_root() / "scripts" / "hooks" / name
    if repo.exists():
        return repo
    raise FileNotFoundError(
        f"hook script not found: {name} (checked ~/.claude/hooks/ and scripts/hooks/)"
    )
