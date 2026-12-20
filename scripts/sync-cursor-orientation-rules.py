#!/usr/bin/env python3
"""
Materialize the principle lattice and Lex domus into `.cursor/rules/` for Cursor
Agent (IDE + CLI), and verify `.cursorignore` suppresses root `/AGENTS.md`.

Why: Claude Code loads the lattice and Law via `@`-imports in CLAUDE.md. Cursor
reads CLAUDE.md natively (when third-party extensibility is enabled) without
expanding `@`-imports, and also reads AGENTS.md unless ignored — duplicating
~30 KB of derived orientation beside CLAUDE.md. Canonical sources stay in
context/; `.cursor/rules/*.mdc` are derived state, and `.cursorignore` keeps
`/AGENTS.md` from double-loading alongside `CLAUDE.md` (Lex domus V.5.7).

Praxis is intentionally NOT synced here (OMP tool-grammar entries would inject
false reflex under Cursor's tool surface — same reason Claude Code does not load it).

Usage:
  python scripts/sync-cursor-orientation-rules.py
  python scripts/sync-cursor-orientation-rules.py --check
"""

from __future__ import annotations

import argparse
import hashlib
import re
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

LATTICE_DESC = (
    "Principle lattice — normative judgment lens (always apply)"
)
_REGEN_PY = "python3"

MDC_HEADER = f"""\
---
description: {LATTICE_DESC}
alwaysApply: true
---

<!--
GENERATED FILE — do not edit by hand.
Canonical source: context/principle-lattice.md
Regenerate: {_REGEN_PY} scripts/sync-cursor-orientation-rules.py
Loaded by Cursor as a project rule (.cursor/rules/) at session start.
-->

"""


def find_org_root() -> Path:
    import os

    env_root = os.environ.get("ORG_ROOT")
    if env_root:
        p = Path(env_root).resolve()
        if p.exists():
            return p
    cwd = Path.cwd().resolve()
    for parent in [cwd, *cwd.parents]:
        if (parent / "CLAUDE.md").exists() and (parent / "context").is_dir():
            return parent
    return cwd


def extract_principle_lattice_section(raw: str) -> str:
    marker = "## Principle Lattice"
    idx = raw.find(marker)
    if idx < 0:
        body = raw
        if "-->" in body:
            body = body.split("-->", 1)[-1].strip()
        return body.strip()
    return raw[idx:].strip()


def content_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:16]


def build_lattice_mdc(org_root: Path) -> tuple[str, dict]:
    src = org_root / "context" / "principle-lattice.md"
    if not src.exists():
        raise FileNotFoundError(f"missing {src}")
    raw = src.read_text(encoding="utf-8", errors="replace")
    body = extract_principle_lattice_section(raw)
    out = MDC_HEADER + body + "\n"
    meta = {
        "source": str(src.relative_to(org_root)),
        "body_bytes": len(body.encode("utf-8")),
        "out_bytes": len(out.encode("utf-8")),
        "hash": content_hash(body),
        "glyphs": len(re.findall(r"^### ", body, re.M)),
    }
    return out, meta


LEX_WORD_CAP = 3100  # the Law's core: 2,500 then 3,000 ruled 2026-09-28, raised to 3,100 by the operator 2026-11-10 (context/lex-domus-apparatus.md)

LEX_MDC_HEADER = """---
description: Lex domus, the Law of the house (binds every agent that acts in the house; always apply)
alwaysApply: true
---

<!--
GENERATED FILE — do not edit by hand.
Canonical source: context/lex-domus.md
Regenerate: python scripts/sync-cursor-orientation-rules.py
-->

"""


def build_lex_mdc(org_root: Path) -> tuple[str, int]:
    src = org_root / "context" / "lex-domus.md"
    if not src.exists():
        raise FileNotFoundError(f"missing {src}")
    body = src.read_text(encoding="utf-8", errors="replace").strip()
    words = len(body.split())
    if words > LEX_WORD_CAP:
        raise RuntimeError(
            f"LEX OVER CAP: {src} is {words} words (cap {LEX_WORD_CAP}, operator ruling "
            f"2026-09-28). Only the operator raises the cap."
        )
    return LEX_MDC_HEADER + body + "\n", words


def write_if_changed(path: Path, content: str) -> bool:
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists() and path.read_text(encoding="utf-8") == content:
        return False
    path.write_text(content, encoding="utf-8", newline="\n")
    return True


CURSORIGNORE_BLOCK = """\
# Cursor loads both CLAUDE.md (when third-party extensibility is enabled) and
# AGENTS.md, and only deduplicates them when inode or trimmed content matches.
# Root AGENTS.md is a derived abridgment of CLAUDE.md for harnesses that cannot
# read CLAUDE.md directly (Muse, Codex, Antigravity). Suppress it under Cursor
# so canonical CLAUDE.md loads once with zero duplication (Lex domus V.5.7).
# Leading slash anchors to repo root so nested projects/*/AGENTS.md stay visible.
/AGENTS.md
"""


def has_root_agents_ignore(org_root: Path) -> tuple[bool, str]:
    """Verify repo-root .cursorignore suppresses /AGENTS.md (Lex domus V.5.7)."""
    ignore_path = org_root / ".cursorignore"
    if not ignore_path.exists():
        return False, "MISSING .cursorignore (must suppress /AGENTS.md so Cursor does not load AGENTS.md beside CLAUDE.md)"
    rules = [
        line.strip()
        for line in ignore_path.read_text(encoding="utf-8", errors="replace").splitlines()
        if line.strip() and not line.lstrip().startswith("#")
    ]
    if "/AGENTS.md" not in rules:
        return False, "DRIFT .cursorignore: missing root-anchored '/AGENTS.md' rule (Lex domus V.5.7)"
    return True, "OK .cursorignore (/AGENTS.md suppressed)"


def ensure_root_agents_ignore(org_root: Path) -> bool:
    """Ensure repo-root .cursorignore suppresses /AGENTS.md without clobbering other rules."""
    ok, _ = has_root_agents_ignore(org_root)
    if ok:
        return False
    ignore_path = org_root / ".cursorignore"
    if not ignore_path.exists():
        ignore_path.write_text(CURSORIGNORE_BLOCK, encoding="utf-8", newline="\n")
        return True
    existing = ignore_path.read_text(encoding="utf-8", errors="replace")
    sep = "" if not existing or existing.endswith("\n") else "\n"
    if existing and not existing.endswith("\n\n"):
        sep += "\n"
    ignore_path.write_text(existing + sep + CURSORIGNORE_BLOCK, encoding="utf-8", newline="\n")
    return True


def sync(org_root: Path) -> dict:
    rules_dir = org_root / ".cursor" / "rules"
    lattice_text, lattice_meta = build_lattice_mdc(org_root)
    lattice_path = rules_dir / "principle-lattice.mdc"
    changed = write_if_changed(lattice_path, lattice_text)
    lex_target = rules_dir / "lex-domus.mdc"
    if (org_root / "context" / "lex-domus.md").exists():
        lex_text, lex_words = build_lex_mdc(org_root)
        lex_changed = write_if_changed(lex_target, lex_text)
        print(f".cursor/rules/lex-domus.mdc: {'updated' if lex_changed else 'unchanged'} ({lex_words} words of {LEX_WORD_CAP})")
    elif lex_target.exists():
        lex_target.unlink()
        print(".cursor/rules/lex-domus.mdc: removed (no context/lex-domus.md)")
    else:
        print(".cursor/rules/lex-domus.mdc: skipped (no context/lex-domus.md)")
    ig_changed = ensure_root_agents_ignore(org_root)
    print(f".cursorignore: {'updated' if ig_changed else 'unchanged'} (/AGENTS.md suppressed)")
    return {
        **lattice_meta,
        "path": str(lattice_path.relative_to(org_root)),
        "changed": changed,
    }


def check(org_root: Path) -> int:
    rules_dir = org_root / ".cursor" / "rules"
    expected, _ = build_lattice_mdc(org_root)
    has_lex = (org_root / "context" / "lex-domus.md").exists()
    pairs: list[tuple[Path, str]] = [(rules_dir / "principle-lattice.mdc", expected)]
    if has_lex:
        try:
            lex_expected, _ = build_lex_mdc(org_root)
        except RuntimeError as err:
            print(str(err), file=sys.stderr)
            return 1
        pairs.append((rules_dir / "lex-domus.mdc", lex_expected))
    ok = True
    for path, exp in pairs:
        if not path.exists():
            print(f"MISSING {path.relative_to(org_root)}", file=sys.stderr)
            ok = False
        elif path.read_text(encoding="utf-8") != exp:
            print(f"DRIFT {path.relative_to(org_root)}", file=sys.stderr)
            ok = False
        else:
            print(f"OK {path.relative_to(org_root)}")
    if not has_lex:
        lex_path = rules_dir / "lex-domus.mdc"
        if lex_path.exists():
            print(f"STALE {lex_path.relative_to(org_root)} (context/lex-domus.md is absent)", file=sys.stderr)
            ok = False
        else:
            print("OK .cursor/rules/lex-domus.mdc (absent; no Law)")
    ig_ok, ig_msg = has_root_agents_ignore(org_root)
    if not ig_ok:
        print(ig_msg, file=sys.stderr)
        ok = False
    else:
        print(ig_msg)
    return 0 if ok else 1


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--check",
        action="store_true",
        help="Exit 1 if .cursor/rules derived file drifts from context source",
    )
    args = parser.parse_args()
    org_root = find_org_root()
    if args.check:
        raise SystemExit(check(org_root))
    result = sync(org_root)
    flag = "updated" if result["changed"] else "unchanged"
    print(
        f"{result['path']}: {flag} "
        f"({result['body_bytes']} body bytes, hash={result['hash']}, "
        f"glyphs={result['glyphs']})"
    )


if __name__ == "__main__":
    main()
