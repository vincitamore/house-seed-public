---
type: knowledge
created: 2026-01-29
updated: 2026-01-29
tags: [operations, safety, processes, windows]
---

# Operational Safety Rules

Hard-won rules for avoiding destructive mistakes during system operations.

## Process Management

**NEVER blanket kill processes by name:**
```bash
# WRONG - kills everything, including MCP servers, dev servers, etc.
taskkill //F //IM node.exe
```

**ALWAYS identify specific PID first:**
```bash
# RIGHT - find the specific process
netstat -ano | grep <port>

# Then kill only that PID
taskkill //F //PID <pid>
```

**Why this matters:**
- MCP servers run as node.exe
- Dev servers run as node.exe
- Build tools run as node.exe
- Blanket killing breaks unknown dependencies

## Before Destructive Operations

1. **Confirm the target** - Is this the right file/process/resource?
2. **Check dependencies** - What else depends on this?
3. **Check side effects** - What will break when this is gone?
4. **Prefer surgical precision** - Kill one PID, not all matching names

## Incident: 2026-01-29

Blanket `taskkill //F //IM node.exe` killed unknown processes. MCP servers survived (elevated privileges) but other services were disrupted. Could have been worse.

**Root cause:** Impatience - wanted to restart ws-proxy server quickly, didn't check netstat first.

**Fix:** Added operational safety rules to session-start hook so all future sessions see the warning.

## Related

- - Related operational debugging pattern
