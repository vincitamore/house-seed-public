#!/usr/bin/env python3
"""Muse Code SessionStart for the house: orientation, the principle lattice, and the Law (when present).

Muse reads the root AGENTS.md (derived from CLAUDE.md by scripts/sync-agents-md.py)
but leaves CLAUDE.md's @-imports to each harness. Its budgets, measured 2026-10-06:
all rules context together is truncated at 64 KiB, and each hook's stdout is
capped at 16,384 bytes (over it, the hook is killed and contributes nothing).
The house orientation surfaces therefore ride several SessionStart hooks of
the house plugin, one part each (operator ruling 2026-10-06: the three
referential orientation files load whole for Muse too, not as pointers):

  orient            the dynamic orientation (scripts/hooks/session-start-orient.py),
                    run with HOUSE_HARNESS=muse so the presence roster names it
  current-state-1..5  context/current-state.md, split at heading lines
  voice-1..2        context/voice.md, split at heading lines
  project-map-1..6  context/project-map.md, split at heading lines
  lattice-1..3      context/principle-lattice.md, split at heading lines
  lex-1..2          context/lex-domus.md, split at heading lines

Output is plain text, which Muse takes as additional context (no JSON escaping).
The plugin's hook files are thin trampolines into this script, so editing it
never requires reinstalling the plugin.

  python3 scripts/muse/session_start.py --part lattice-2   < hook-payload.json
  python3 scripts/muse/session_start.py --check            # every part fits; parts rejoin to source
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from itertools import combinations
from pathlib import Path

ORG = Path(__file__).resolve().parents[2]
PART_CAP = 15_500  # bytes of stdout per hook; Muse's ceiling is 16,384
SURFACES = {
    "current-state": ("context/current-state.md", 5),
    "voice": ("context/voice.md", 2),
    "project-map": ("context/project-map.md", 6),
    "lattice": ("context/principle-lattice.md", 3),
    "lex": ("context/lex-domus.md", 2),
}
PARTS = ["orient"] + [f"{name}-{i}" for name, (_, k) in SURFACES.items() for i in range(1, k + 1)]
HEADING = re.compile(r"^#{2,3} ", re.M)


def split_blocks(text: str) -> list[str]:
    """Split at each `##`/`###` heading line; the blocks concatenate back to `text` exactly."""
    starts = [0] + [m.start() for m in HEADING.finditer(text) if m.start() > 0]
    return [text[a:b] for a, b in zip(starts, starts[1:] + [len(text)])]


def chunk(text: str, k: int) -> list[str]:
    """Split heading blocks, in order, into k parts minimising the largest part (exhaustive; k is small)."""
    blocks = split_blocks(text)
    if len(blocks) < k:
        return blocks + [""] * (k - len(blocks))
    sizes = [len(b.encode("utf-8")) for b in blocks]
    best: tuple[int, tuple[int, ...]] | None = None
    for cuts in combinations(range(1, len(blocks)), k - 1):
        bounds = (0, *cuts, len(blocks))
        worst = max(sum(sizes[a:b]) for a, b in zip(bounds, bounds[1:]))
        if best is None or worst < best[0]:
            best = (worst, bounds)
    assert best is not None
    bounds = best[1]
    return ["".join(blocks[a:b]) for a, b in zip(bounds, bounds[1:])]


def wrap(name: str, i: int, k: int, rel: str, body: str) -> str:
    return (
        f'<session-context source="Muse SessionStart hook" org="house" surface="{name}" part="{i}/{k}" file="{rel}">\n'
        f"{body.strip()}\n</session-context>\n"
    )


def surface_part(part: str) -> str:
    name, idx = part.rsplit("-", 1)
    rel, k = SURFACES[name]
    i = int(idx)
    path = ORG / rel
    if name == "lex" and not path.is_file():
        return ""  # house planted with --no-law
    text = path.read_text(encoding="utf-8")
    body = chunk(text, k)[i - 1]
    if not body.strip():
        return ""
    return wrap(name, i, k, rel, body)


def orient(payload: dict) -> str:
    script = ORG / "scripts" / "hooks" / "session-start-orient.py"
    proc = subprocess.run(
        [sys.executable, str(script)],
        input=json.dumps(payload or {}),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        cwd=str(ORG),
        timeout=60,
        env={
            **os.environ,
            "PYTHONPATH": str(script.parent) + os.pathsep + os.environ.get("PYTHONPATH", ""),
            "ORG_ROOT": str(ORG),
            "PYTHONIOENCODING": "utf-8",
            "HOUSE_HARNESS": "muse",
            # Muse scrubs hook env to a whitelist that keeps HOME but drops USERPROFILE;
            # Python on Windows resolves Path.home() from USERPROFILE only.
            **({"USERPROFILE": os.environ["HOME"]} if "USERPROFILE" not in os.environ and "HOME" in os.environ else {}),
        },
    )
    text = (proc.stdout or "").strip()
    if text:
        return text + "\n"
    err = (proc.stderr or "").strip()
    return f"(house orientation failed rc={proc.returncode}{': ' + err[:300] if err else ''})\n"


def render(part: str, payload: dict) -> str:
    out = orient(payload) if part == "orient" else surface_part(part)
    size = len(out.encode("utf-8"))
    if size > PART_CAP:
        # Never emit past the ceiling: Muse would kill the hook and the session would get nothing.
        rel = SURFACES.get(part.rsplit("-", 1)[0], ("the orientation",))[0]
        return (
            f"[house] Muse hook part {part} is {size} bytes, over its {PART_CAP}-byte cap, and was withheld. "
            f"Read {rel} now, and tell the operator: scripts/muse/session_start.py --check fails.\n"
        )
    return out


def check() -> int:
    ok = True
    for name, (rel, k) in SURFACES.items():
        path = ORG / rel
        if name == "lex" and not path.is_file():
            print("OK   lex (absent; no Law)")
            continue
        text = path.read_text(encoding="utf-8")
        parts = chunk(text, k)
        if "".join(parts) != text:
            print(f"FAIL {rel}: parts do not rejoin to the source", file=sys.stderr)
            ok = False
        n_blocks = len(split_blocks(text))
        for i, p in enumerate(parts, 1):
            if not p.strip() and i > n_blocks:
                print(f"OK   {name}-{i}: empty (fits in {n_blocks} part(s))")
                continue
            size = len(wrap(name, i, k, rel, p).encode("utf-8"))
            flag = "OK  " if 0 < size <= PART_CAP and p.strip() else "FAIL"
            ok &= flag == "OK  "
            print(f"{flag} {name}-{i}: {size} of {PART_CAP} bytes")
    manifest = json.loads((ORG / "scripts/muse/plugin/.muse-plugin/plugin.json").read_text(encoding="utf-8"))
    hooks = [h["command"][-1] for h in manifest["capabilities"]["hooks"] if h["event"] == "SessionStart"]
    want = [f"hooks/{p}.py" for p in PARTS]
    if hooks != want:
        print(f"FAIL plugin manifest SessionStart hooks {hooks} != {want}", file=sys.stderr)
        ok = False
    for p in PARTS:
        if not (ORG / "scripts/muse/plugin/hooks" / f"{p}.py").is_file():
            print(f"FAIL missing trampoline hooks/{p}.py", file=sys.stderr)
            ok = False
    return 0 if ok else 1


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--part", choices=PARTS)
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    if args.check:
        raise SystemExit(check())
    if not args.part:
        ap.error("--part or --check is required")
    try:
        raw = sys.stdin.buffer.read().decode("utf-8-sig", errors="replace").strip()
        payload = json.loads(raw) if raw else {}
    except (OSError, json.JSONDecodeError):
        payload = {}
    try:
        out = render(args.part, payload if isinstance(payload, dict) else {})
    except Exception as error:  # a failing part names itself rather than vanishing
        out = f"[house] Muse hook part {args.part} failed: {error.__class__.__name__}: {error}\n"
    sys.stdout.buffer.write(out.encode("utf-8"))


if __name__ == "__main__":
    main()
