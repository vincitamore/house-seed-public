# Design 02: Tool System

What tools Athanor agents need, how they're defined, and how the executor works.

## Principle: Minimal Tool Set

Claude Code provides ~15 tools (Read, Write, Edit, Bash, Glob, Grep, WebSearch, WebFetch, Task, TodoWrite, AskUserQuestion, etc.). Most agents don't need most of these. Our forge experience shows agents need:

| Tool | Usage |
|------|-------|
| `read_file` | Read file contents (universal) |
| `write_file` | Write/create files (most agents) |
| `list_directory` | Navigate file system (gatherers) |
| `search_files` | Find files by pattern (gatherers) |
| `search_content` | Grep for content (gatherers) |
| `spawn_agent` | Create sub-agent (orchestrators) |

That's 6 tools vs Claude Code's 15+. Each tool definition adds ~100-200 tokens to every API call (tool use system prompt is 346 tokens baseline). Fewer tools = less overhead per turn.

## Tool Definition Format

```typescript
interface AthanorTool {
  name: string;
  description: string;
  input_schema: {
    type: "object";
    properties: Record<string, SchemaProperty>;
    required: string[];
  };
}
```

## Tool Registry

Tools are composable — agents get only the tools they need.

```typescript
// Tool sets for different agent roles
const TOOL_SETS = {
  // Gatherers: read and search
  gatherer: ["read_file", "list_directory", "search_files", "search_content", "write_file"],

  // Analysts/Synthesizers: read and write only
  analyst: ["read_file", "write_file"],

  // Orchestrators: everything including spawn
  orchestrator: ["read_file", "write_file", "list_directory", "search_files", "search_content", "spawn_agent"],

  // Distillers: read source, write output
  distiller: ["read_file", "write_file", "search_content"],
} as const;
```

This maps directly to our forge conventions — analysts/synthesizers only get read+write, forcing them to work from handles. Architecturally enforced, not just by convention.

## Tool Implementations

### read_file

```typescript
const readFileTool: AthanorTool = {
  name: "read_file",
  description: "Read the contents of a file. Returns the full text content.",
  input_schema: {
    type: "object",
    properties: {
      path: {
        type: "string",
        description: "Absolute path to the file to read",
      },
    },
    required: ["path"],
  },
};

function executeReadFile(input: { path: string }): string {
  const resolved = resolve(input.path);
  if (!existsSync(resolved)) return `Error: File not found: ${resolved}`;
  const stat = statSync(resolved);
  if (stat.isDirectory()) return `Error: Path is a directory: ${resolved}`;
  if (stat.size > 1_000_000) return `Error: File too large (${stat.size} bytes). Max 1MB.`;
  return readFileSync(resolved, "utf-8");
}
```

### write_file

```typescript
const writeFileTool: AthanorTool = {
  name: "write_file",
  description: "Write content to a file. Creates parent directories if needed. Overwrites existing files.",
  input_schema: {
    type: "object",
    properties: {
      path: {
        type: "string",
        description: "Absolute path to write to",
      },
      content: {
        type: "string",
        description: "Content to write",
      },
    },
    required: ["path", "content"],
  },
};

function executeWriteFile(input: { path: string; content: string }): string {
  const resolved = resolve(input.path);
  const dir = dirname(resolved);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(resolved, input.content, "utf-8");
  return `Written ${input.content.length} chars to ${resolved}`;
}
```

### list_directory

```typescript
const listDirectoryTool: AthanorTool = {
  name: "list_directory",
  description: "List files and directories at a path. Shows type (file/dir) and size.",
  input_schema: {
    type: "object",
    properties: {
      path: {
        type: "string",
        description: "Directory path to list",
      },
    },
    required: ["path"],
  },
};
```

### search_files (glob)

```typescript
const searchFilesTool: AthanorTool = {
  name: "search_files",
  description: "Find files matching a glob pattern. Returns file paths sorted by modification time.",
  input_schema: {
    type: "object",
    properties: {
      pattern: {
        type: "string",
        description: "Glob pattern (e.g., '**/*.md', 'src/**/*.ts')",
      },
      path: {
        type: "string",
        description: "Base directory to search in. Defaults to working directory.",
      },
    },
    required: ["pattern"],
  },
};
```

### search_content (grep)

```typescript
const searchContentTool: AthanorTool = {
  name: "search_content",
  description: "Search file contents for a regex pattern. Returns matching lines with file paths and line numbers.",
  input_schema: {
    type: "object",
    properties: {
      pattern: {
        type: "string",
        description: "Regex pattern to search for",
      },
      path: {
        type: "string",
        description: "File or directory to search in. Defaults to working directory.",
      },
      glob: {
        type: "string",
        description: "Glob filter for files to search (e.g., '*.md')",
      },
    },
    required: ["pattern"],
  },
};
```

### spawn_agent

Defined in design 03 (Agent Topology). This is the tool that enables unlimited depth.

## The Executor

Central dispatch function. Takes a tool name and input, returns a result string.

```typescript
type ToolExecutor = (name: string, input: Record<string, unknown>) => Promise<string>;

function createExecutor(
  workingDir: string,
  enabledTools: string[],
  agentSpawner?: AgentSpawner  // Only for orchestrator roles
): ToolExecutor {
  return async (name, input) => {
    if (!enabledTools.includes(name)) {
      return `Error: Tool '${name}' not available to this agent.`;
    }

    try {
      switch (name) {
        case "read_file":     return executeReadFile(input as any);
        case "write_file":    return executeWriteFile(input as any);
        case "list_directory": return executeListDirectory(input as any);
        case "search_files":  return await executeSearchFiles(input as any, workingDir);
        case "search_content": return await executeSearchContent(input as any, workingDir);
        case "spawn_agent":   return agentSpawner
          ? await agentSpawner(input as any)
          : "Error: Agent spawning not available.";
        default:
          return `Error: Unknown tool: ${name}`;
      }
    } catch (err) {
      return `Error: ${err instanceof Error ? err.message : String(err)}`;
    }
  };
}
```

## Safety Boundaries

### Path Sandboxing

Agents should only access files within allowed directories.

```typescript
function validatePath(path: string, allowedRoots: string[]): boolean {
  const resolved = resolve(path);
  return allowedRoots.some(root => resolved.startsWith(resolve(root)));
}
```

Default allowed roots for org agents:
- `claude-org/` (the org system)
- `claude-org/forge/` (agent working directory)
- `claude-org/projects/` (project codebases, read-only for most agents)

### Size Limits

- Max file read: 1MB (prevents context blowout from binary files)
- Max file write: 500KB
- Max search results: 100 matches
- Max directory listing: 500 entries

### No Shell Access (by default)

Unlike Claude Code, Athanor agents don't get Bash by default. Shell access is a separate, explicitly-granted capability for specific use cases (running tests, package management). This is a security-by-default decision.

## Comparison with Claude Code

| Aspect | Claude Code | Athanor |
|--------|------------|---------|
| Tool count | ~15 | 5-6 per agent |
| Tool definitions overhead | ~3000 tokens | ~800 tokens |
| System prompt for tools | 346 tokens | 346 tokens (API baseline) |
| Path validation | Per-permission | Sandboxed to allowed roots |
| Shell access | Default (Bash) | Opt-in, explicit |
| File editing | Edit tool (string replacement) | write_file (full overwrite) |

**Missing from Athanor (intentionally)**:
- `Edit` (string replacement) — Agents write full files. Partial edits are a source of bugs.
- `Bash` — Not needed for most agent work. Add explicitly when needed.
- `TodoWrite` — Athanor manages agent progress internally, not through the model.
- `WebSearch/WebFetch` — Not needed for most org work. Add via MCP when needed.
- `AskUserQuestion` — The harness handles user interaction, not the model.

## Future: MCP Tool Integration

When an agent needs tools beyond the core set (device commands, monitoring-service queries, etc.), we can integrate MCP tools by:

1. Listing tools from MCP server (`list_tools()`)
2. Converting `inputSchema` → `input_schema` (just a rename)
3. Adding to the agent's tool set
4. Routing tool calls to the MCP server via `call_tool()`

This is well-documented in the Anthropic docs and straightforward to implement. Deferred to Phase 2.

## Open Questions

1. Do we need an `edit_file` tool (string replacement) or is full-file `write_file` sufficient?
   - Argument for: Large files where you only change a few lines
   - Argument against: Simpler model, fewer edge cases, agents can read then write
   - Decision: Start without it. Add if we hit pain.

2. Should `search_content` use ripgrep (rg) as a subprocess or pure JS?
   - rg is faster for large codebases but adds a dependency
   - Pure JS (readline + regex) works for our scale
   - Decision: Pure JS first. Profile if slow.

3. What's the right approach for tool result truncation?
   - Large file reads or search results can overwhelm context
   - Truncate at executor level? Let the model see "truncated at 4000 chars"?
   - Decision: Truncate at 4000 chars with "[truncated]" marker.
