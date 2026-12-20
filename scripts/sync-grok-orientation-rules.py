#!/usr/bin/env python3
"""
Materialize the principle lattice into `.grok/rules/` for Grok Build inject,
and (lattice only) into `.amore/rules/` for the Hermes project-rules tier.

Why: Grok Build loads project rules from `.grok/rules/*.md` at session start with
no character cap (its SessionStart hook stdout is ignored — passive hooks). This
lets headless Grok subagents dispatched with cwd inside the house carry the lattice,
the same way Claude Code gets it via the CLAUDE.md @-import (which Grok does not
honor) and OMP gets it via the session-orient extension.

Emits BOTH the lattice and praxis (Grok Build is an in-scope praxis consumer — see
the harness-scope note in context/praxis.md; §1 OMP tool-grammar entries travel as
informative evidence, §2 in full force). When `context/lex-domus.md` is present,
also emits `.grok/rules/lex-domus.md` and `.amore/rules/lex-domus.md`; when absent
(`--no-law`), omits and removes any stale derived copies.

Canonical sources stay under context/; the rules files are derived state —
regenerate after edits, verify with --check (exit 1 on drift).

Usage:
  python3 scripts/sync-grok-orientation-rules.py
  python3 scripts/sync-grok-orientation-rules.py --check
"""

from __future__ import annotations

import argparse
import hashlib
import re
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

PRAXIS_SIZE_CEILING_BYTES = 30 * 1024

LATTICE_HEADER = """\
<!--
GENERATED FILE — do not edit by hand.
Canonical source: context/principle-lattice.md
Regenerate: python scripts/sync-grok-orientation-rules.py
Loaded by Grok Build as a project rule (.grok/rules/) at session start.
-->

"""

AMORE_LATTICE_HEADER = """<!--
GENERATED FILE — do not edit by hand.
Canonical source: context/principle-lattice.md
Regenerate: python scripts/sync-grok-orientation-rules.py
Loaded by the house Hermes fork as a project rule (.amore/rules/) at session
start, for any seat whose cwd is inside this tree. Lattice ONLY: praxis is
Grok Build / OMP tool-grammar and is never loaded under Hermes.
-->

"""

PRAXIS_HEADER = """\
<!--
GENERATED FILE — do not edit by hand.
Canonical source: context/praxis.md
Regenerate: python scripts/sync-grok-orientation-rules.py
Loaded by Grok Build as a project rule (.grok/rules/) at session start.
Harness scope note travels in the body: §1–§2 OMP/Tern entries are
informative runtime context under Grok Build (not Grok tool reflex); §3
applies in full. NOT loaded under Claude Code or Amore Build.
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
    for parent in [cwd] + list(cwd.parents):
        if (parent / "CLAUDE.md").exists() and (parent / "context").is_dir():
            return parent
    return cwd


def extract_principle_lattice_section(raw: str) -> str:
    """Full ## Principle Lattice section through EOF (lattice file is one section)."""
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


def build_lattice_rules(org_root: Path) -> tuple[str, dict]:
    src = org_root / "context" / "principle-lattice.md"
    if not src.exists():
        raise FileNotFoundError(f"missing {src}")
    raw = src.read_text(encoding="utf-8", errors="replace")
    body = extract_principle_lattice_section(raw)
    out = LATTICE_HEADER + body + "\n"
    meta = {
        "source": str(src.relative_to(org_root)),
        "body_bytes": len(body.encode("utf-8")),
        "out_bytes": len(out.encode("utf-8")),
        "hash": content_hash(body),
        "glyphs": len(re.findall(r"^### ", body, re.M)),
    }
    return out, meta


def build_amore_lattice_rules(org_root: Path) -> str:
    """The lattice under the Hermes-fork header (.amore/rules/). Same body as .grok/rules."""
    src = org_root / "context" / "principle-lattice.md"
    raw = src.read_text(encoding="utf-8", errors="replace")
    return AMORE_LATTICE_HEADER + extract_principle_lattice_section(raw) + "\n"


def build_praxis_rules(org_root: Path) -> tuple[str, dict]:
    src = org_root / "context" / "praxis.md"
    if not src.exists():
        raise FileNotFoundError(f"missing {src}")
    size = src.stat().st_size
    body = src.read_text(encoding="utf-8", errors="replace").strip()
    out = PRAXIS_HEADER + body + "\n"
    out_bytes = len(out.encode("utf-8"))
    if size > PRAXIS_SIZE_CEILING_BYTES or out_bytes > PRAXIS_SIZE_CEILING_BYTES:
        raise RuntimeError(
            f"PRAXIS OVERSIZE: {src} is {size}B (emitted {out_bytes}B, "
            f"ceiling {PRAXIS_SIZE_CEILING_BYTES}B). Demote entries before sync."
        )
    meta = {
        "source": str(src.relative_to(org_root)),
        "body_bytes": len(body.encode("utf-8")),
        "out_bytes": len(out.encode("utf-8")),
        "hash": content_hash(body),
    }
    return out, meta


LEX_WORD_CAP = 3100  # the Law's core: 2,500 then 3,000 ruled 2026-09-28, raised to 3,100 by the operator 2026-11-10 (context/lex-domus-apparatus.md)

LEX_HEADER = """<!--
GENERATED FILE — do not edit by hand.
Canonical source: context/lex-domus.md (the Law of the house)
Regenerate: python scripts/sync-grok-orientation-rules.py
Loaded at session start. The Law binds every agent that acts in the house.
-->

"""


def build_lex_rules(org_root: Path) -> tuple[str, dict]:
    """The Law, whole, under a generated header. Raises when it exceeds its word cap."""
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
    out = LEX_HEADER + body + "\n"
    return out, {"source": str(src.relative_to(org_root)), "words": words, "hash": content_hash(body)}


def write_if_changed(path: Path, content: str) -> bool:
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists() and path.read_text(encoding="utf-8") == content:
        return False
    path.write_text(content, encoding="utf-8", newline="\n")
    return True


def sync(org_root: Path) -> dict:
    rules_dir = org_root / ".grok" / "rules"
    lattice_text, lattice_meta = build_lattice_rules(org_root)
    praxis_text, praxis_meta = build_praxis_rules(org_root)
    lattice_path = rules_dir / "principle-lattice.md"
    praxis_path = rules_dir / "praxis.md"
    amore_path = org_root / ".amore" / "rules" / "principle-lattice.md"
    amore_text = build_amore_lattice_rules(org_root)
    lex_paths = [rules_dir / "lex-domus.md", org_root / ".amore" / "rules" / "lex-domus.md"]
    has_lex = (org_root / "context" / "lex-domus.md").exists()
    lex_result: dict | None = None
    if has_lex:
        lex_text, lex_meta = build_lex_rules(org_root)
        lex_changed = any([write_if_changed(p, lex_text) for p in lex_paths])
        lex_result = {**lex_meta, "path": ".grok/rules/lex-domus.md + .amore/rules/lex-domus.md", "changed": lex_changed}
    else:
        removed = False
        for p in lex_paths:
            if p.exists():
                p.unlink()
                removed = True
        lex_result = {"path": ".grok/rules/lex-domus.md + .amore/rules/lex-domus.md", "absent": True, "removed": removed}
    changed = {
        "lattice": write_if_changed(lattice_path, lattice_text),
        "praxis": write_if_changed(praxis_path, praxis_text),
        "amore": write_if_changed(amore_path, amore_text),
    }
    return {
        "rules_dir": str(rules_dir),
        "lattice": {**lattice_meta, "path": str(lattice_path.relative_to(org_root)), "changed": changed["lattice"]},
        "praxis": {**praxis_meta, "path": str(praxis_path.relative_to(org_root)), "changed": changed["praxis"]},
        "amore": {**lattice_meta, "path": str(amore_path.relative_to(org_root)), "changed": changed["amore"]},
        "lex": lex_result,
    }


def check(org_root: Path) -> int:
    """Return 0 if rules match sources, 1 if drift or missing."""
    rules_dir = org_root / ".grok" / "rules"
    lattice_text, _ = build_lattice_rules(org_root)
    praxis_text, _ = build_praxis_rules(org_root)
    ok = True
    amore_text = build_amore_lattice_rules(org_root)
    has_lex = (org_root / "context" / "lex-domus.md").exists()
    pairs: list[tuple[Path, str]] = [
        (rules_dir / "principle-lattice.md", lattice_text),
        (rules_dir / "praxis.md", praxis_text),
        (org_root / ".amore" / "rules" / "principle-lattice.md", amore_text),
    ]
    lex_paths = (
        rules_dir / "lex-domus.md",
        org_root / ".amore" / "rules" / "lex-domus.md",
    )
    if has_lex:
        try:
            lex_text, _ = build_lex_rules(org_root)
        except RuntimeError as err:
            print(str(err), file=sys.stderr)
            return 1
        for lp in lex_paths:
            pairs.append((lp, lex_text))
    for path, expected in pairs:
        if not path.exists():
            print(f"MISSING {path.relative_to(org_root)}", file=sys.stderr)
            ok = False
            continue
        actual = path.read_text(encoding="utf-8")
        if actual != expected:
            print(f"DRIFT {path.relative_to(org_root)}", file=sys.stderr)
            ok = False
        else:
            print(f"OK {path.relative_to(org_root)}")
    if not has_lex:
        for lp in lex_paths:
            if lp.exists():
                print(f"STALE {lp.relative_to(org_root)} (context/lex-domus.md is absent)", file=sys.stderr)
                ok = False
            else:
                print(f"OK {lp.relative_to(org_root)} (absent; no Law)")
    return 0 if ok else 1


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--check",
        action="store_true",
        help="Exit 1 if .grok/rules derived files drift from context sources",
    )
    args = parser.parse_args()
    org_root = find_org_root()
    if args.check:
        raise SystemExit(check(org_root))
    result = sync(org_root)
    for key in ("lattice", "praxis", "amore"):
        m = result[key]
        flag = "updated" if m["changed"] else "unchanged"
        print(f"{m['path']}: {flag} ({m['body_bytes']} body bytes, hash={m['hash']})")
    lx = result["lex"]
    if lx.get("absent"):
        print(f"{lx['path']}: {'removed' if lx.get('removed') else 'skipped'} (no context/lex-domus.md)")
    else:
        print(f"{lx['path']}: {'updated' if lx['changed'] else 'unchanged'} ({lx['words']} words of {LEX_WORD_CAP}, hash={lx['hash']})")
    print(f"lattice ### headers: {result['lattice']['glyphs']}")


if __name__ == "__main__":
    main()
