#!/usr/bin/env python3
"""Answer "is a watch re-arm owed?" by measurement instead of by reading a file list.

The rule (concilium §6) is that a re-arm is owed when a landing moved any module reachable
from the entrypoint the watch runs -- the IMPORT GRAPH, not the changed-file list, and not the
paths the watch happens to execute. A static import at the top of the entrypoint loads its
module on every invocation, so a verb a watch never calls still has its code resident.

Both weaker tests have been used and both were wrong in the same direction:

  "bin/agora.mjs is untouched, so no re-arm"      -- misses everything the binary imports
  "that module is only the resident service's"    -- misses that the CLI imports it too

usage:
  scripts/agora-rearm-check.py <old-sha> <new-sha> [--repo PATH] [--entry bin/agora.mjs]

exit 0  no re-arm owed (empty intersection)
exit 1  re-arm owed (prints the intersecting modules)
exit 2  usage or repository error
"""
from __future__ import annotations

import argparse
import re
import posixpath
import subprocess
import sys
from pathlib import Path, PurePosixPath

# Deliberately matches the SPECIFIER, not the statement. An import list in this codebase spans
# lines, and a statement-anchored pattern that forbids newlines silently finds nothing -- which
# reads as "no re-arm owed" and is the exact false green this script exists to prevent. Every
# relative specifier here is an import or export specifier, so matching them directly is both
# simpler and harder to get wrong.
IMPORT = re.compile(r"""from\s+['"](\.[^'"]+)['"]""")
BARE_IMPORT = re.compile(r"""^\s*import\s+['"](\.[^'"]+)['"]""", re.M)
# Followed, and reported separately. A module reachable ONLY this way is still resident in the
# process, so omitting it reports "no re-arm owed" for a landing that moved it. Following them
# silently would be worse than not following them: the limit would look closed while depending on
# the codebase never using a computed specifier. So they are followed AND counted.
DYNAMIC = re.compile(r"""(?:import|require)\s*\(\s*['"](\.[^'"]+)['"]""")


def git(repo: Path, *args: str) -> str:
    out = subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True)
    if out.returncode != 0:
        print(f"agora-rearm-check: git {' '.join(args)}: {out.stderr.strip()}", file=sys.stderr)
        sys.exit(2)
    return out.stdout


def read_at(repo: Path, sha: str, path: str) -> str | None:
    out = subprocess.run(["git", "-C", str(repo), "show", f"{sha}:{path}"],
                         capture_output=True, text=True)
    return out.stdout if out.returncode == 0 else None


def reachable(repo: Path, sha: str, entry: str, *, dynamic: bool) -> set[str]:
    """Every repo-relative module reachable from `entry` at `sha`.

    With dynamic=False, static specifiers only. With dynamic=True, also `import("./x")` and
    `require("./x")`. Both are computed and their DIFFERENCE is reported, because a module
    reachable only through a computed-looking specifier is the tool's blind spot when it is
    missed and its most useful output when it is found: it is resident in the process either
    way, so a landing that moves it owes a re-arm that a static-only walk would not report.

    Read at the sha rather than from the working tree: the tree is shared with other seats and
    may be ahead, behind, or mid-edit, and the question is about what the watch LOADED.
    """
    seen: set[str] = set()
    stack = [entry]
    while stack:
        current = stack.pop()
        if current in seen:
            continue
        source = read_at(repo, sha, current)
        if source is None:
            continue
        seen.add(current)
        here = PurePosixPath(current).parent
        specs = {m.group(1) for m in IMPORT.finditer(source)}
        specs |= {m.group(1) for m in BARE_IMPORT.finditer(source)}
        if dynamic:
            specs |= {m.group(1) for m in DYNAMIC.finditer(source)}
        for spec in specs:
            stack.append(posixpath.normpath(str(here / spec)).replace("\\", "/"))
    return seen


def main() -> int:
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument("old", help="the sha the watch loaded (agora doctor's build line)")
    ap.add_argument("new", help="the landed sha")
    ap.add_argument("--repo", default=str(Path.home() / "src/opus/projects/agora"))
    ap.add_argument("--entry", default="bin/agora.mjs")
    args = ap.parse_args()

    repo = Path(args.repo).expanduser()
    if not (repo / ".git").exists():
        print(f"agora-rearm-check: not a git repository: {repo}", file=sys.stderr)
        return 2

    changed = {line for line in git(repo, "diff", "--name-only", args.old, args.new).split("\n") if line}
    # The graph is taken at the NEW sha: a module the landing added is reachable there and not
    # at the old one, and adding a module to the entrypoint's graph is itself a re-arm.
    graph = reachable(repo, args.new, args.entry, dynamic=True)
    static_only = reachable(repo, args.new, args.entry, dynamic=False)
    computed = sorted(graph - static_only)
    owed = sorted(changed & graph)

    print(f"entry     {args.entry} at {args.new[:9]}")
    print(f"graph     {len(graph)} modules reachable from the entrypoint")
    print(f"changed   {len(changed)} files between {args.old[:9]} and {args.new[:9]}")
    if computed:
        print(f"computed  {len(computed)} reachable ONLY via import()/require(), invisible to a static walk:")
        for module in computed:
            print(f"            {module}")
    if not owed:
        print("VERDICT   no re-arm owed: the landing moved nothing the entrypoint loads")
        print("          (a stale-build warning may still be correct; currency and correctness")
        print("           are different claims, and only this one is about correctness)")
        return 0
    print(f"VERDICT   RE-ARM OWED, {len(owed)} module(s) the entrypoint loads:")
    for module in owed:
        print(f"            {module}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
