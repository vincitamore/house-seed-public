---
name: Keep diagnostic logging in place during active investigation
description: When debugging a multi-layer issue, do not strip the temporary log/print statements after the first layer is fixed — leave them until the operator confirms the whole flow works
type: feedback
---
When a bug spans multiple layers (e.g., desktop-shell config → UI event dispatch → state handoff →
reorder logic) and we're solving it iteratively, do NOT rip out the diagnostic logging the moment the
first layer's hypothesis is confirmed. Leave it in until the operator says the whole flow works
end-to-end.

**Why:** The same flow has cascading layers. Fixing layer 1 reveals the bug at layer 2. Stripping the
logging between layers makes layer 2 invisible — the next failure has to be diagnosed from scratch instead
of from a fresh log read. The operator paid an extra deploy cycle for the cleanup that wasn't needed.
Concrete instance: a drag-to-reorder bug had three layers (a drag-drop config flag → a stale ref in the
drop handler → another stale read elsewhere); I stripped the logging after fixing layer 1 ("we have the
answer"), making layer 2 take an extra round trip. The operator: "you shouldn't have gotten rid of the
logging".

**How to apply:**
- Once the operator confirms the entire feature works (not just "the first hypothesis was right"), strip
  diagnostic logging in a follow-up commit.
- During active iteration, treat diagnostic logging as load-bearing scaffolding. Add to it as new layers
  come up. Don't subtract prematurely.
- If the logging is sparse enough not to matter for production performance (per-event with a throttle, or
  once-per-cycle), leave it in even after the cycle closes — future regressions surface faster.
- "We have the answer" applies to the CURRENT layer, not the feature. Wait for an end-to-end working report
  before cleanup.
