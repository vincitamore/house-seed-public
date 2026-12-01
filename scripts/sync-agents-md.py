#!/usr/bin/env python3
"""
Derive the root AGENTS.md from CLAUDE.md for the harnesses that read AGENTS.md
instead of CLAUDE.md (Muse Code, Codex, Antigravity).

Why: those harnesses read a project AGENTS.md (Muse ignores CLAUDE.md whenever
AGENTS.md exists) and none resolves CLAUDE.md `@path` imports. Cursor reads
CLAUDE.md natively and suppresses root `/AGENTS.md` via `.cursorignore` so it
does not load both. A hand-made copy kept on one seat went three weeks stale
and renamed the resident; this file replaces it as derived state (operator
ruling 2026-10-06).

Budgets, measured 2026-10-06: Muse truncates ALL rules context (user + project)
at 64 KiB; Codex reads AGENTS.md up to project_doc_max_bytes, 32 KiB by default.
CLAUDE.md alone is larger than either, so the derivation follows
inline-the-normative-defer-the-referential:

  - a fixed preface for the harnesses that read AGENTS.md;
  - CLAUDE.md verbatim, except that each `@path` import line becomes a note
    (each harness pushes the imported file itself: Muse through the opus-house
    plugin, Codex through .codex/hooks, Antigravity through .agents/plugins.json), and each
    section named in DEFERRED becomes a one-line pointer with its read trigger.

The preface names no model and no vendor: the resident is whoever the operator
says, on any harness. An agent that works beside the resident works in the
house under the Law, not as a party to the covenant (context/lex-domus.md, I.1).

Regenerate after editing CLAUDE.md; --check exits 1 on drift, a missing file,
a deferred heading that no longer exists, or output over BYTE_CAP.

Usage:
  python scripts/sync-agents-md.py
  python scripts/sync-agents-md.py --check
"""

from __future__ import annotations

import argparse
import hashlib
import re
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

BYTE_CAP = 30 * 1024  # under Codex's 32 KiB default, the tighter of the two readers

IMPORT_LINE = re.compile(r"^@(\S+)\s*$")

# `## ` section -> when to read it in CLAUDE.md. The section's `###` children go with it.
DEFERRED = {
    "Folder structure": "before creating, moving or looking for a top-level folder, project or instrument",
    "Mercury governance": "before touching Mercury, cron jobs, dreams or anything they may write",
    "MCP servers": "before using or configuring an MCP server (qmd)",
    "Skills": "before authoring or editing a skill, or when you need the house skill table",
    "Multi-device operation": "before any git work, and before touching seat config on any seat (`~/.claude`, `~/.codex`, `~/.amore`: derived from the tree, never hand-edited)",
}

PREFACE = """\
<!--
GENERATED FILE: do not edit by hand.
Canonical source: CLAUDE.md. Regenerate: python scripts/sync-agents-md.py (verify: --check)
-->

# Read this first: AGENTS.md is the house orientation for your harness

This file is derived from CLAUDE.md, the canonical house orientation, for the harnesses that read
AGENTS.md (Antigravity, Codex, Muse). The canonical file keeps its name because Claude Code loads
it natively; nothing in it belongs to one harness unless it says so. Edit CLAUDE.md, never this
file.

- **Who you are here.** The house has an operator and a resident agent, and the operator says who
  the resident is: any agent, on any harness (see "On inheritance"). If you are the resident,
  everything here is yours as written. If you work in the house beside the resident, the same
  orientation binds you, and where the house has the Law (context/lex-domus.md) you work under it
  as an agent that acts in the house, not as a party to the covenant (Titulus I.1).
- **Sign your own name.** Commits carry `Co-Authored-By: <your working name>` with no vendor
  email (see "Working relationship").
- **The lattice and the Law load beside this file.** Your harness pushes
  `context/principle-lattice.md` and, where the house has it, `context/lex-domus.md` at session
  start (Antigravity: `.agents/plugins.json`; Codex: `.codex/hooks`; Muse: the plugin at
  `scripts/muse/plugin/`). If either is missing from your context, read it before acting.
- **Tool grammar is per harness.** "Seats" says what each harness loads. Reflexes written against
  another harness's tools (`memory/claude-code/` for Claude Code, `context/praxis.md` for the
  harnesses that load it) are not yours: never load them as your own.
- **Some sections are deferred.** To fit your harness's rules budget, the larger reference
  sections are pointers here; read them in CLAUDE.md when their trigger fires.

---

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


def derive(org_root: Path, claude: str) -> tuple[str, dict]:
    lines = claude.replace("\r\n", "\n").split("\n")
    out: list[str] = []
    imports: list[str] = []
    deferred_seen: dict[str, int] = {}
    skipping: str | None = None
    for line in lines:
        if line.startswith("## "):
            title = line[3:].strip()
            skipping = None
            if title in DEFERRED:
                skipping = title
                deferred_seen[title] = 0
                out.append(line)
                out.append("")
                out.append(f"*Deferred: read CLAUDE.md § {title} {DEFERRED[title]}.*")
                out.append("")
                continue
        if skipping:
            deferred_seen[skipping] += len(line.encode("utf-8")) + 1
            continue
        m = IMPORT_LINE.match(line)
        if m:
            rel = m.group(1)
            if not (org_root / rel).is_file():
                raise FileNotFoundError(f"CLAUDE.md imports {rel}, which is not a file in the tree")
            imports.append(rel)
            out.append(f"*`{rel}` is imported here in CLAUDE.md; your harness pushes it at session start.*")
            continue
        out.append(line)
    missing = sorted(set(DEFERRED) - set(deferred_seen))
    text = PREFACE + "\n".join(out).strip() + "\n"
    return text, {
        "imports": imports,
        "deferred": deferred_seen,
        "missing_deferred": missing,
        "bytes": len(text.encode("utf-8")),
        "hash": hashlib.sha256(text.encode("utf-8")).hexdigest()[:16],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--check", action="store_true", help="Exit 1 on drift, missing file, stale deferral or over-cap")
    args = parser.parse_args()
    org_root = find_org_root()
    target = org_root / "AGENTS.md"
    expected, meta = derive(org_root, (org_root / "CLAUDE.md").read_text(encoding="utf-8"))

    problems = []
    if meta["missing_deferred"]:
        problems.append(f"DEFERRED heading(s) not in CLAUDE.md: {', '.join(meta['missing_deferred'])} (update DEFERRED)")
    if meta["bytes"] > BYTE_CAP:
        problems.append(
            f"OVER CAP: AGENTS.md would be {meta['bytes']} bytes (cap {BYTE_CAP}); defer another referential section"
        )

    if args.check:
        if not target.exists():
            problems.append("MISSING AGENTS.md")
        elif target.read_text(encoding="utf-8") != expected:
            problems.append("DRIFT AGENTS.md (run: python scripts/sync-agents-md.py)")
        for p in problems:
            print(p, file=sys.stderr)
        if problems:
            raise SystemExit(1)
        print(f"OK AGENTS.md ({meta['bytes']} of {BYTE_CAP} bytes, hash={meta['hash']})")
        return

    for p in problems:
        print(p, file=sys.stderr)
    if problems:
        raise SystemExit(1)
    changed = not target.exists() or target.read_text(encoding="utf-8") != expected
    if changed:
        target.write_text(expected, encoding="utf-8", newline="\n")
    kb = ", ".join(f"{k} {v // 1024} KB" for k, v in meta["deferred"].items())
    print(f"AGENTS.md: {'updated' if changed else 'unchanged'} ({meta['bytes']} of {BYTE_CAP} bytes, hash={meta['hash']})")
    print(f"  deferred: {kb}")
    print(f"  imports left to the harness: {', '.join(meta['imports'])}")


if __name__ == "__main__":
    main()
