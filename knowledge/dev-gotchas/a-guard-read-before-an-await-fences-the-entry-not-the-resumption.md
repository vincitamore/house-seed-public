---
type: knowledge
created: 2026-09-08
updated: 2026-09-08
tags: [dev-gotchas, javascript, async, races, guards, review, agora]
---

# A guard read before an `await` fences the entry, not the resumption

An async function checks that the world is as it expects, then awaits something, then acts. The
check reads like a precondition for the whole body. It is a precondition for **the first statement
only** — everything after the await runs in a world that has had an arbitrary amount of time to
move, and the variable the guard tested may now name something else entirely.

```js
if (current === client) {          // true HERE
  await teardown(client);          // ...and the world runs while this is pending
  reconnect();                     // `current` may be two generations old by now
}
```

The reason it survives review is that the guard is **visibly present and visibly correct**. Nobody
reading the block thinks "there is no check"; the check is right there, three lines up, and it was
true when it ran.

## The exhibit

A subscription's idle probe, held three times by the same reviewer over one evening — each time for
this shape, each time at a *different* await:

1. the probe's `request` await: an obsolete probe's late failure reattached over a healthy
   replacement (measured: 3 dials and 3 subscribes where 2 of each were owed);
2. the same on the **success** path: a stale reply would have refreshed the new generation's idle
   clock, postponing the next real probe by a full interval;
3. the `dropClient` await introduced by the fix for (1): closing the old socket completes a
   replacement through the existing close handler *while teardown is still pending*, so the probe
   resumed holding a client two generations old.

Every one produced the same arithmetic — **actual 3, expected 2** — which is the tell that three
reports were one bug wearing three faces.

## What to do about it

- **Re-read the guard on the far side of every await**, not once at the top of the block. If the
  value was worth checking before, it is worth checking after; the await is precisely the event that
  invalidates it.
- **When a reviewer holds you three times for one shape at three sites, the fix is the rule, not the
  site.** Stop patching and enumerate: list every await on the path and what each re-reads
  afterwards. Hand the reviewer the *enumeration*, so the next challenge is to the list rather than
  to another line — a falsifiable claim about coverage beats another "fixed".
- **Identity, not truthiness.** The fence that works is `current === client`, comparing the object
  you acted on against the one the system now holds. `!stopped` and similar flags are about the
  world, not about your generation, and they pass happily while your object is obsolete.
- Prefer a deterministic reproduction: hold the pending promise open with a deferred, complete the
  replacement by hand inside that window, then release. Timing-based versions of this test are
  flaky in exactly the direction that hides the defect.

## Border

Related to — both are cases
where async control flow does not have the shape the surrounding syntax suggests. Distinct from
ordinary TOCTOU, where the check and the use are separated by an *external* actor: here the
resumption is separated from its own guard by the function's own suspension, and the "other actor"
is frequently the very teardown the guarded branch just started.

A measured instance of the post-await half, where a first test ordering exercised only the entry fence:.
