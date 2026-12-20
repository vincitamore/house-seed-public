#!/usr/bin/env python3
"""Emit the house's canonical principle lattice for Codex SessionStart.

Codex adds plain stdout from a SessionStart command hook to developer context.
Unlike Claude Code, it does not expand ``@path`` directives in AGENTS.md, so
this small adapter preserves the one canonical lattice source without copying
it into harness instructions.
"""

from pathlib import Path
import sys


try:
    sys.stdout.reconfigure(encoding="utf-8")
except (AttributeError, OSError):
    pass


def main() -> None:
    root = Path(__file__).resolve().parents[2]
    lattice = root / "context" / "principle-lattice.md"
    try:
        text = lattice.read_text(encoding="utf-8").strip()
    except OSError as error:
        print(f"[House orientation] Principle lattice unavailable: {error}", file=sys.stderr)
        return

    print('<session-context source="Codex SessionStart hook" org="house" surface="principle-lattice">')
    print(text)
    print("</session-context>")


if __name__ == "__main__":
    main()
