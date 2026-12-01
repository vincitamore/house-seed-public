#!/usr/bin/env node
/**
 * Athanor MCP Server
 *
 * Exposes the pipeline engine as MCP tools for any Claude session.
 * Pipelines run as background `bun run pipeline` subprocesses.
 * Status is tracked via manifest files (append-only, real-time).
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { spawn } from "child_process";
import { readFileSync, readdirSync, existsSync } from "fs";
import { join, resolve } from "path";

// Resolve paths relative to the MCP server location
// mcp/src/index.ts → mcp/ → athanor/ → instruments/ → materia/
const ATHANOR_ROOT = resolve(import.meta.dirname ?? __dirname, "../..");
const ORG_ROOT = resolve(ATHANOR_ROOT, "../..");
const SESSIONS_DIR = join(ORG_ROOT, "forge", "sessions");
const HANDLES_DIR = join(ORG_ROOT, "forge", "handles");
const OUTPUT_DIR = join(ORG_ROOT, "forge", "output");

// Track running pipelines
const runningPipelines = new Map<
  string,
  { pid: number; startedAt: string; recipe: string; goal: string }
>();

const server = new Server(
  { name: "athanor", version: "0.1.0" },
  { capabilities: { tools: {} } }
);

// --- Tools ---

const tools = [
  {
    name: "athanor_run",
    description:
      "Start a pipeline. Returns immediately with pipeline name. " +
      "Use athanor_status to monitor progress. Pipelines take 10-20 minutes.",
    inputSchema: {
      type: "object" as const,
      properties: {
        recipe: {
          type: "string",
          description: "Recipe name: gather-synthesize, assay, deep-review, knowledge-consolidation, dream-digest, translation-batch, project-health, distill, intent-learning, or self-orient",
          enum: ["gather-synthesize", "assay", "deep-review", "knowledge-consolidation", "dream-digest", "translation-batch", "project-health", "distill", "intent-learning", "self-orient"],
        },
        goal: {
          type: "string",
          description: "Pipeline goal (1-line purpose statement)",
        },
        sources: {
          type: "array",
          items: { type: "string" },
          description:
            "Source file paths relative to org root (e.g. forge/README.md)",
        },
        concerns: {
          type: "object",
          description:
            'Layer→concerns map for assay (e.g. {"1":["security","usability"]})',
        },
        name: {
          type: "string",
          description: "Pipeline name slug (auto-generated from goal if omitted)",
        },
        clean: {
          type: "boolean",
          description: "Clean output dirs before running (default: false)",
        },
      },
      required: ["recipe", "goal", "sources"],
    },
  },
  {
    name: "athanor_status",
    description:
      "Get status of a pipeline by reading its manifest. " +
      "Shows plan, execution log, and completion status in real-time.",
    inputSchema: {
      type: "object" as const,
      properties: {
        name: {
          type: "string",
          description: "Pipeline name (from athanor_run result)",
        },
      },
      required: ["name"],
    },
  },
  {
    name: "athanor_results",
    description:
      "Read pipeline results: synthesis handle and/or full output. " +
      "Only available after pipeline completes.",
    inputSchema: {
      type: "object" as const,
      properties: {
        name: {
          type: "string",
          description: "Pipeline name",
        },
        layer: {
          type: "number",
          description: "Layer number to read results from (default: highest layer)",
        },
        full: {
          type: "boolean",
          description: "Include full output in addition to handle (default: false)",
        },
      },
      required: ["name"],
    },
  },
  {
    name: "athanor_list",
    description:
      "List all pipeline manifests with their status and timing.",
    inputSchema: {
      type: "object" as const,
      properties: {
        limit: {
          type: "number",
          description: "Max results (default: 10)",
        },
      },
    },
  },
  {
    name: "athanor_recipes",
    description: "List available pipeline recipes with descriptions.",
    inputSchema: {
      type: "object" as const,
      properties: {},
    },
  },
];

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    let result: unknown;

    switch (name) {
      case "athanor_run":
        result = handleRun(args as unknown as RunArgs);
        break;
      case "athanor_status":
        result = handleStatus(args as unknown as { name: string });
        break;
      case "athanor_results":
        result = handleResults(
          args as unknown as { name: string; layer?: number; full?: boolean }
        );
        break;
      case "athanor_list":
        result = handleList((args ?? {}) as unknown as { limit?: number });
        break;
      case "athanor_recipes":
        result = handleRecipes();
        break;
      default:
        throw new Error(`Unknown tool: ${name}`);
    }

    return {
      content: [
        {
          type: "text" as const,
          text: typeof result === "string" ? result : JSON.stringify(result, null, 2),
        },
      ],
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return {
      content: [{ type: "text" as const, text: `Error: ${msg}` }],
      isError: true,
    };
  }
});

// --- Handlers ---

interface RunArgs {
  recipe: string;
  goal: string;
  sources: string[];
  concerns?: Record<string, string[]>;
  name?: string;
  clean?: boolean;
}

function handleRun(args: RunArgs): object {
  const { recipe, goal, sources, concerns, name, clean } = args;

  // Build CLI args
  const cliArgs = [
    "run",
    join(ATHANOR_ROOT, "src", "index.ts"),
    "--recipe",
    recipe,
    "--goal",
    goal,
    "--sources",
    sources.join(","),
    "--org-root",
    ORG_ROOT,
  ];

  if (name) {
    cliArgs.push("--name", name);
  }
  if (clean) {
    cliArgs.push("--clean");
  }
  if (concerns) {
    cliArgs.push("--concerns", JSON.stringify(concerns));
  }

  // Spawn detached bun process
  const child = spawn("bun", cliArgs, {
    cwd: ORG_ROOT,
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });

  child.unref();

  // Derive pipeline name (same logic as RecipeBuilder.slugify)
  const pipelineName =
    name ??
    goal
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60);

  runningPipelines.set(pipelineName, {
    pid: child.pid ?? 0,
    startedAt: new Date().toISOString(),
    recipe,
    goal,
  });

  return {
    started: true,
    name: pipelineName,
    recipe,
    goal,
    sources,
    message: `Pipeline "${pipelineName}" started. Use athanor_status to monitor progress.`,
  };
}

function handleStatus(args: { name: string }): object {
  const manifestPath = join(SESSIONS_DIR, `${args.name}.manifest.md`);

  if (!existsSync(manifestPath)) {
    // Check if it's still starting up
    const running = runningPipelines.get(args.name);
    if (running) {
      return {
        name: args.name,
        status: "starting",
        recipe: running.recipe,
        goal: running.goal,
        startedAt: running.startedAt,
        message: "Pipeline process started but manifest not yet written.",
      };
    }
    throw new Error(
      `No pipeline found: "${args.name}". Use athanor_list to see available pipelines.`
    );
  }

  const content = readFileSync(manifestPath, "utf-8");

  // Parse frontmatter
  const frontmatterMatch = content.match(/^---\n([\s\S]*?)\n---/);
  const frontmatter: Record<string, string> = {};
  if (frontmatterMatch) {
    for (const line of frontmatterMatch[1].split("\n")) {
      const [key, ...rest] = line.split(": ");
      if (key && rest.length > 0) {
        frontmatter[key.trim()] = rest.join(": ").replace(/^'|'$/g, "");
      }
    }
  }

  // Extract execution log
  const logMatch = content.match(
    /## Execution Log\n<!-- .*? -->\n([\s\S]*?)(?=\n## |$)/
  );
  const logLines = logMatch
    ? logMatch[1]
        .trim()
        .split("\n")
        .filter((l) => l.startsWith("- "))
    : [];

  // Extract outcome
  const outcomeMatch = content.match(/## Outcome\n([\s\S]*?)$/);
  const outcome = outcomeMatch ? outcomeMatch[1].trim() : null;

  return {
    name: args.name,
    status: frontmatter.status ?? "unknown",
    recipe: frontmatter.recipe,
    goal: frontmatter.goal,
    started: frontmatter.started,
    completed: frontmatter.completed ?? null,
    depth: parseInt(frontmatter.depth ?? "0"),
    width: parseInt(frontmatter.width ?? "0"),
    totalAgents: parseInt(frontmatter["total-agents"] ?? "0"),
    recentEvents: logLines.slice(-5),
    totalEvents: logLines.length,
    outcome,
  };
}

function handleResults(args: {
  name: string;
  layer?: number;
  full?: boolean;
}): object {
  const manifestPath = join(SESSIONS_DIR, `${args.name}.manifest.md`);

  if (!existsSync(manifestPath)) {
    throw new Error(`No pipeline found: "${args.name}"`);
  }

  // Find the highest layer's synthesis handle/output
  const content = readFileSync(manifestPath, "utf-8");

  // Parse status
  const statusMatch = content.match(/status: (\w+)/);
  const status = statusMatch ? statusMatch[1] : "unknown";

  if (status !== "complete" && status !== "partial") {
    return {
      name: args.name,
      status,
      message: `Pipeline is ${status}. Results not yet available. Use athanor_status to check progress.`,
    };
  }

  // Find handles and outputs — check pipeline-namespaced subdir first, fall back to flat
  const namespacedHandlesDir = join(HANDLES_DIR, args.name);
  const namespacedOutputDir = join(OUTPUT_DIR, args.name);
  const effectiveHandlesDir = existsSync(namespacedHandlesDir) ? namespacedHandlesDir : HANDLES_DIR;
  const effectiveOutputDir = existsSync(namespacedOutputDir) ? namespacedOutputDir : OUTPUT_DIR;

  const handleFiles = existsSync(effectiveHandlesDir)
    ? readdirSync(effectiveHandlesDir).filter((f) => f.endsWith(".md"))
    : [];
  const outputFiles = existsSync(effectiveOutputDir)
    ? readdirSync(effectiveOutputDir).filter((f) => f.endsWith(".md"))
    : [];

  // Determine target layer
  const layerNums = handleFiles
    .map((f) => {
      const m = f.match(/^layer(\d+)-/);
      return m ? parseInt(m[1]) : -1;
    })
    .filter((n) => n >= 0);
  const targetLayer = args.layer ?? Math.max(...layerNums, 0);

  // Get files for target layer
  const layerHandles = handleFiles
    .filter((f) => f.startsWith(`layer${targetLayer}-`))
    .sort();
  const layerOutputs = outputFiles
    .filter((f) => f.startsWith(`layer${targetLayer}-`))
    .sort();

  const results: Record<string, { handle: string; output?: string }> = {};

  for (const hFile of layerHandles) {
    const concern = hFile.replace(`layer${targetLayer}-`, "").replace(".md", "");
    const handleContent = readFileSync(join(effectiveHandlesDir, hFile), "utf-8");

    let outputContent: string | undefined;
    if (args.full) {
      const oFile = layerOutputs.find((f) => f === hFile);
      if (oFile) {
        outputContent = readFileSync(join(effectiveOutputDir, oFile), "utf-8");
      }
    }

    results[concern] = {
      handle: handleContent,
      ...(outputContent ? { output: outputContent } : {}),
    };
  }

  return {
    name: args.name,
    status,
    layer: targetLayer,
    files: layerHandles.length,
    results,
  };
}

function handleList(args: { limit?: number }): object {
  const limit = args.limit ?? 10;

  if (!existsSync(SESSIONS_DIR)) {
    return { pipelines: [], total: 0 };
  }

  const manifests = readdirSync(SESSIONS_DIR)
    .filter((f) => f.endsWith(".manifest.md"))
    .sort()
    .reverse()
    .slice(0, limit);

  const pipelines = manifests.map((f) => {
    const content = readFileSync(join(SESSIONS_DIR, f), "utf-8");
    const frontmatter: Record<string, string> = {};
    const fmMatch = content.match(/^---\n([\s\S]*?)\n---/);
    if (fmMatch) {
      for (const line of fmMatch[1].split("\n")) {
        const [key, ...rest] = line.split(": ");
        if (key && rest.length > 0) {
          frontmatter[key.trim()] = rest.join(": ").replace(/^'|'$/g, "");
        }
      }
    }

    return {
      name: f.replace(".manifest.md", ""),
      status: frontmatter.status ?? "unknown",
      recipe: frontmatter.recipe ?? "unknown",
      goal: frontmatter.goal ?? "",
      started: frontmatter.started ?? null,
      completed: frontmatter.completed ?? null,
      agents: parseInt(frontmatter["total-agents"] ?? "0"),
    };
  });

  return { pipelines, total: manifests.length };
}

function handleRecipes(): object {
  return {
    recipes: [
      {
        name: "gather-synthesize",
        description:
          "N gatherers fan out over source material, 1 synthesizer fans in over their handles.",
        layers: 2,
        placeholder: "{source} → one gatherer per source file",
        example:
          'athanor_run({ recipe: "gather-synthesize", goal: "Analyze X", sources: ["file1.md", "file2.md"] })',
      },
      {
        name: "assay",
        description:
          "1 gatherer, N analysts with different concerns, 1 synthesizer. Multi-perspective audit.",
        layers: 3,
        placeholder: "{concern} → one analyst per concern name",
        example:
          'athanor_run({ recipe: "assay", goal: "Audit X", sources: ["file.md"], concerns: {"1":["security","usability"]} })',
      },
      {
        name: "deep-review",
        description:
          "Multi-perspective review: N analysts examine source from different lenses, synthesizer identifies tensions between perspectives.",
        layers: 3,
        placeholder: "{concern} → one reviewer per lens (e.g. security, architecture, completeness)",
        example:
          'athanor_run({ recipe: "deep-review", goal: "Review auth system", sources: ["src/auth/"], concerns: {"1":["security","architecture","completeness"]} })',
      },
      {
        name: "knowledge-consolidation",
        description:
          "Cross-domain pattern mining: gatherers read knowledge domains, synthesizer finds structural isomorphisms across them.",
        layers: 3,
        placeholder: "{source} → one gatherer per knowledge domain",
        example:
          'athanor_run({ recipe: "knowledge-consolidation", goal: "Find cross-domain patterns", sources: ["knowledge/architecture/", "knowledge/claude-tooling/", "knowledge/publishing/"] })',
      },
      {
        name: "dream-digest",
        description:
          "Proto-dream-cycle: scans recent activity across forge, tasks, knowledge, and inbox to surface unconscious patterns.",
        layers: 4,
        placeholder: "{source} → one gatherer per activity domain (forge, tasks, knowledge, inbox)",
        example:
          'athanor_run({ recipe: "dream-digest", goal: "Dream digest for week of Feb 10", sources: ["forge/sessions/", "tasks/", "knowledge/", "inbox/"] })',
      },
      {
        name: "translation-batch",
        description:
          "Parallel scholar-translators process source texts, distiller produces Translator's Note from observation blocks.",
        layers: 2,
        placeholder: "{source} → one scholar-translator per source chapter",
        example:
          'athanor_run({ recipe: "translation-batch", goal: "Translate chapters 1-5", sources: ["sources/ch1.txt", "sources/ch2.txt", "sources/ch3.txt"] })',
      },
      {
        name: "project-health",
        description:
          "Portfolio diagnostic: gatherers scan projects and tasks, synthesizer produces energy map with momentum, blockers, and coupling analysis.",
        layers: 2,
        placeholder: "{source} → one gatherer per project group or task directory",
        example:
          'athanor_run({ recipe: "project-health", goal: "Q1 portfolio health check", sources: ["projects/", "tasks/"] })',
      },
      {
        name: "distill",
        description:
          "Quality-evaluated distillation: compress to irreducible essence, then verify no novel content was lost. Uses ISDA strata as objective function.",
        layers: 2,
        placeholder: "{source} → one distiller per source file",
        example:
          'athanor_run({ recipe: "distill", goal: "Distill council synthesis into actionable brief", sources: ["forge/output/my-pipeline/layer2-synthesis.md"] })',
      },
      {
        name: "intent-learning",
        description:
          "Analyze NL interpretation failures and operator feedback to produce actionable LocalInterpreter prompt fixes. Dream-cycle recipe for Mercury self-improvement.",
        layers: 3,
        placeholder: "Gatherer → Analyst (prompt-engineering) → Synthesizer (actionable fixes)",
        example:
          'athanor_run({ recipe: "intent-learning", goal: "Analyze recent feedback and misroutes to improve LocalInterpreter prompt", sources: ["forge/dreams/intent-staging.md", "instruments/mercury/src/local-interpreter.ts"] })',
      },
      {
        name: "self-orient",
        description:
          "Orientation drift analysis: 3 gatherers (staleness, unintegrated insights, operational drift) → tier-classification analyst → proposal synthesizer. Produces structured proposals for protected file updates.",
        layers: 3,
        placeholder: "3 literal-concern gatherers (all read same sources) → analyst → synthesizer",
        example:
          'athanor_run({ recipe: "self-orient", goal: "Analyze orientation drift and propose updates", sources: ["CLAUDE.md", "context/current-state.md", "context/project-map.md", "context/voice.md", "instruments/mercury/src/governance.ts"] })',
      },
    ],
  };
}

// --- Main ---

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Athanor MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal:", error);
  process.exit(1);
});
