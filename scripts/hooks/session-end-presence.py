#!/usr/bin/env python3
"""SessionEnd hook: remove this session's presence entry from the house
roster (~/.house/coord/presence/).

Clean-exit half of the presence lifecycle (task
build-the-sovereign-coordination-plane, phase 1); the PID-probe reaper in
coord_presence.roster() covers crashes and kills. Fail-soft: never blocks
session teardown.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

try:
    import coord_presence
    coord_presence.stop()
except Exception:
    pass

sys.exit(0)
