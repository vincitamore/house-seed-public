"""Append one event to a forge manifest's Execution Log, stamped by the clock.

    python scripts/forge-log.py <manifest> "<concern> | <event> | <details>"
    python scripts/forge-log.py <manifest> -          # the entry from stdin (long text, backticks)

The time is read here, never typed: a hand-typed stamp drifts "later than now" when the work is
dense, and did so on four pipelines before this script existed. An entry that begins with its own
time is refused. The line goes at the end of the "## Execution Log" section, never under the next
heading. A last entry stamped later than now is reported, since it means an earlier stamp was typed.
"""

import re
import sys
from datetime import datetime, timezone

STAMP = re.compile(r"^\s*-?\s*\d{4}-\d{2}-\d{2}T\d{2}:\d{2}")


def main() -> int:
    if len(sys.argv) != 3:
        print((__doc__ or "").strip(), file=sys.stderr)
        return 64
    path, entry = sys.argv[1], sys.argv[2]
    if entry == "-":
        entry = sys.stdin.read()
    entry = " ".join(entry.split())
    if not entry:
        print("forge-log: empty entry", file=sys.stderr)
        return 64
    if STAMP.match(entry):
        print("forge-log: the entry carries its own time; leave it out, the clock supplies it", file=sys.stderr)
        return 64
    now = datetime.now(timezone.utc)
    stamp = now.strftime("%Y-%m-%dT%H:%MZ")
    with open(path, encoding="utf-8") as f:
        lines = f.read().split("\n")
    heads = [i for i, l in enumerate(lines) if l.strip() == "## Execution Log"]
    if len(heads) != 1:
        print(f"forge-log: expected one '## Execution Log' heading, found {len(heads)}", file=sys.stderr)
        return 2
    start = heads[0]
    end = next((i for i in range(start + 1, len(lines)) if lines[i].startswith("## ")), len(lines))
    last = end
    while last > start + 1 and not lines[last - 1].strip():
        last -= 1
    prev = next((lines[i] for i in range(last - 1, start, -1) if lines[i].startswith("- ")), "")
    m = re.match(r"- (\d{4}-\d{2}-\d{2}T\d{2}:\d{2})", prev)
    if m and m.group(1) + "Z" > stamp:
        print(f"forge-log: the last entry is stamped {m.group(1)}Z, later than the clock ({stamp}); an earlier stamp was typed", file=sys.stderr)
    lines.insert(last, f"- {stamp} | {entry}")
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines))
    print(stamp)
    return 0


if __name__ == "__main__":
    sys.exit(main())
