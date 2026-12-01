---
type: knowledge
created: 2026-05-04
updated: 2026-05-04
tags: [cli, json, agent-interface, claude-code, skill, mcp-alternative, architecture]
---
# JSON envelope pattern for agent-friendly CLIs

When a CLI is consumed by both humans (TUI / chalk output) and agents (Claude / scripts / pipes), the cleanest dual-mode pattern is a `--json` flag that emits a structured envelope, branched **early** in the handler before any human-styled output.

## Why this exists

Surfaced 2026-05-04 while pivoting a deploy tool from an MCP server to a skill+CLI architecture. The MCP duplication tax (two surfaces, two type systems, drift) was the forcing function. The CLI becomes canonical; the MCP retires; agents consume `--json` output instead of MCP tool returns.

Key insight: **a well-shaped JSON envelope with command name, success bit, and structured data is functionally equivalent to an MCP tool return value, with one fewer layer of abstraction.** Agents (Claude in particular) parse JSON output reliably when the envelope is consistent.

## The pattern

### CLI registration (commander.js)

```ts
keysCmd
  .command('status')
  .description('Show vault status')
  .option('--json', 'Output as structured JSON (agent-friendly)')
  .action(async (options: any) => {
    const { runKeysCommand } = await import('./commands/keys.js');
    await runKeysCommand('status', [], options);
  });
```

### Handler — branch BEFORE chalk/boxen

```ts
function handleStatus(options: any = {}): void {
  const info = getVaultInfo();

  // JSON branch FIRST — return before any TUI output
  if (options.json) {
    console.log(JSON.stringify({
      command: 'keys status',
      success: true,
      exists: info.exists,
      unlocked: info.unlocked,
      keyCount: info.keyCount,
      // ...command-specific fields
      hint: 'Session active. Auto-extends on use.',
    }, null, 2));
    return;
  }

  // TUI path UNCHANGED below this point
  console.log(boxen(chalk.bold.cyan(' VAULT STATUS '), { ... }));
  // ...
}
```

### Canonical envelope shape

```json
{
  "command": "<command name>",
  "success": true | false,
  "...command-specific fields...": "...",
  "error": "...",      // when success=false
  "hint": "..."        // optional next-step guidance
}
```

## Why "branch first" matters

If you put the JSON branch *after* chalk output (or interleave), the agent gets contaminated stdout: TUI symbols (`╭`, `╰`), ANSI escape codes, status icons. Even with `chalk.level=0`, `boxen()` emits Unicode box-drawing that breaks `JSON.parse()`.

The branch-first rule is non-negotiable. Anything that side-effects on stdout in the human path must be guarded by `if (!options.json)`.

## What goes in `command-specific fields`

Mirror the MCP tool return shape if you're migrating from MCP. The MCP server already chose what's relevant for agents — that work translates 1:1.

For pure CLI-first design: include enough for the agent to make decisions without follow-up calls. Lists should include item identifiers, not just human-readable names. Status should include both the boolean state and the ISO timestamp where meaningful.

## Two-phase / preview commands

For side-effecting commands (deploy, rollback, promote), pair `--json` with `--preview` (or `--dry-run`):

- `command --preview --json` returns `{ preview: true, ...what-would-happen, requiresConfirmation: bool }`
- `command --force --json` actually executes, returns `{ exitCode, stdout, stderr, success, duration_ms }`

The agent reads the preview, confirms with the operator if needed, then re-invokes with `--force`. Mirrors the MCP `confirm: boolean` parameter pattern but uses two flags instead of one parameter — cleaner from a CLI grammar perspective.

## Comparison to MCP

| Aspect | MCP tool | `--json` CLI |
|--------|----------|--------------|
| Input schema | JSONSchema | Commander option flags |
| Output | Structured JSON return | Structured JSON to stdout |
| Discovery | Tool list at session start | Skill markdown + `--help` |
| Permissions | Per-tool allowlist | `Bash(cmd:*)` allowlist |
| Streaming | Final value only | Streaming via stdout when desired |
| Auth/state | Session-scoped | Process-scoped (vault sessions etc.) |
| Maintenance | Tool registration + dispatch + impl | One handler, two output modes |

The CLI loses structured input schema (Commander's flag parsing is less rich than JSONSchema), but gains every other dimension. For internal tooling consumed by Claude + operator + scripts, this is a favorable trade.

## When NOT to use this

- **External-facing APIs** where consumers vary widely. MCP's schema discoverability matters more there.
- **Streaming intermediate state** where the agent needs to react mid-execution. CLI streaming via NDJSON is possible but more complex than the simple final-envelope shape.
- **Highly stateful tools** where the agent needs to hold a session handle across calls. MCP servers have persistent state; CLIs spawn per-invocation.

## Related

- [[stale-architecture-docs-mislead-silently-verify-runtime]] — adjacent: keep skill docs honest, branched dual-mode is easy to drift on
- — the inverse case: when MCP is the right answer
- — the natural next step once a verb's `--json` envelope is agent-consumable: split the envelope-producing core from the human-facing renderer so an in-process caller (a TUI, a second CLI command) can consume the structured result directly instead of spawning-and-parsing.
- — when a codebase already has 10+ call-sites emitting the *old* envelope shape ad hoc, this is how you roll the canonical envelope out without rewriting every call-site: rewrite the shared `emit` helper once, let every call-site inherit the new shape for free.
