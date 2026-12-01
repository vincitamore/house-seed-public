#!/usr/bin/env python3
"""Emit the Law of the house (context/lex-domus.md) for Codex SessionStart.

Codex does not expand ``@path`` imports, so this adapter loads the one canonical
copy at session start, beside load-principle-lattice.py. The Law binds every
agent that acts in the house (covenant clause 1; clauses 6 and 10 promise that it
is loaded where each session begins).
"""

from pathlib import Path
import sys


try:
    sys.stdout.reconfigure(encoding="utf-8")
except (AttributeError, OSError):
    pass


def main() -> None:
    root = Path(__file__).resolve().parents[2]
    lex = root / "context" / "lex-domus.md"
    try:
        text = lex.read_text(encoding="utf-8").strip()
    except OSError as error:
        print(f"[Opus orientation] The Law (context/lex-domus.md) is unavailable: {error}", file=sys.stderr)
        return

    print("<session-context source=\"Codex SessionStart hook\" org=\"opus\" surface=\"lex-domus\">")
    print(text)
    print("</session-context>")


if __name__ == "__main__":
    main()
