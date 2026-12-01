---
type: knowledge
created: '2026-02-02'
updated: '2026-02-02'
tags:
  - architecture
  - pattern
  - sovereignty
  - ux
  - iron-rod
title: Sovereign UI vs Launcher Pattern
---
# Sovereign UI vs Launcher Pattern

Design principle for self-contained tools vs app launchers.

## The Anti-Pattern: Launcher UI

A UI that looks capable but just opens other apps:

```
> sms
Opening SMS app...

> calls
Opening call log...

> settings
Opening system settings...
```

This is **not sovereign** - it's a menu that punts to external apps. The user could do this themselves. No value added.

## The Pattern: Sovereign UI

A UI that contains the full capability within itself:

```
> sms
╭─ Recent Messages
│ +1555123... (2m ago): "Are you coming to dinner?"
│ Mom (1h ago): "Call me when you can"
│ [compose new]
╰─

> sms send +15551234567 "On my way, 10 minutes"
✓ Message sent to +15551234567

> settings auth password mypass
Auth config updated:
  enabled: true
  username: ironrod
```

This is **sovereign** - the tool is self-contained. No context switching, no external dependencies for core functions.

## Evaluation Criteria

| Aspect | Launcher (Bad) | Sovereign (Good) |
|--------|----------------|------------------|
| Action | Opens another app | Executes directly |
| Data | "See it elsewhere" | Shows inline |
| State | Lives in other apps | Self-contained |
| Context | Lost on app switch | Preserved |
| Control | Delegated | Direct |

## Application to Iron Rod Android

**Before (launcher):**
- `sms` → `Intent(ACTION_SENDTO)` opens Messages app
- `calls` → `Intent(ACTION_VIEW, calls)` opens Phone app
- `settings` → displays read-only, "configure via API"

**After (sovereign):**
- `sms` → queries `/sms/recent`, displays inline
- `sms send <num> "<msg>"` → POSTs to `/message`, shows result
- `settings auth password X` → POSTs to `/auth/config`, confirms

The API endpoints already exist. Sovereign UI means surfacing them directly rather than delegating to other apps.

## When Launcher is Acceptable

- **Deep integration needed**: Camera, maps with turn-by-turn
- **Security boundaries**: Password managers, banking
- **User expectation**: "Open in browser" for web content

But for core functionality that the tool owns (SMS sending, config), sovereignty is the goal.

## Related

- - The UI pattern
- - Implementation context
