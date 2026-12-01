/**
 * Athanor Pipeline Engine — CLI Entry Point
 *
 * Usage:
 *   bun run src/index.ts --recipe gather-synthesize --goal "..." --sources file1.md,file2.md
 *
 * Options:
 *   --recipe <name>          Recipe to execute (gather-synthesize, assay)
 *   --goal <text>            Pipeline goal (1-line purpose statement)
 *   --sources <paths>        Comma-separated source file paths
 *   --concerns <json>        JSON map of layer→concern names (for assay)
 *   --name <slug>            Pipeline name for manifest (auto-generated if omitted)
 *   --clean                  Clean output dirs before running
 *   --delay <ms>             Delay between agents in ms (default: 2000)
 *   --org-root <path>        Org root directory (default: ../../ relative to src/)
 *   --handles-dir <path>     Handle output dir (default: forge/handles)
 *   --output-dir <path>      Full output dir (default: forge/output)
 *   --sessions-dir <path>    Manifest dir (default: forge/sessions)
 */

import { resolve, relative } from "path";
import { readFileSync } from "fs";
import { PipelineEngine } from "./engine/pipeline";
import type { PipelineParams } from "./engine/types";

async function main() {
  const args = process.argv.slice(2);

  // Help
  if (args.includes("--help") || args.includes("-h") || args.length === 0) {
    console.log(`
Athanor Pipeline Engine

Usage:
  bun run src/index.ts --recipe <name> --goal "<text>" --sources file1.md,file2.md

Options:
  --recipe <name>       Recipe: gather-synthesize, assay
  --goal <text>         Pipeline goal (quoted)
  --sources <paths>     Comma-separated source files
  --concerns <json>     Layer→concerns map, e.g. '{"1":["security","usability","drift"]}'
  --name <slug>         Pipeline name for manifest
  --clean               Clean output dirs first
  --delay <ms>          Delay between agents (default: 2000)
  --org-root <path>     Org root directory

Examples:
  bun run src/index.ts \\
    --recipe gather-synthesize \\
    --goal "Analyze forge conventions" \\
    --sources forge/recipes/gather-synthesize.md,forge/recipes/assay.md,forge/recipes/forge-master.md

  bun run src/index.ts \\
    --recipe assay \\
    --goal "Audit forge system" \\
    --sources forge/README.md \\
    --concerns '{"1":["internal-consistency","completeness-gaps","overhead-efficiency"]}'
    `);
    process.exit(0);
  }

  const recipe = getArg(args, "--recipe");
  const goal = getArg(args, "--goal");
  const sourcesRaw = getArg(args, "--sources");
  const concernsRaw = getArg(args, "--concerns");
  const concernsFile = getArg(args, "--concerns-file");
  const name = getArg(args, "--name");
  const clean = args.includes("--clean");
  const cleanOutputs = args.includes("--cleanup-outputs");
  const delayMs = parseInt(getArg(args, "--delay") ?? "2000");
  const orgRoot = getArg(args, "--org-root") ?? resolve(import.meta.dir, "../../..");
  const handlesDir = getArg(args, "--handles-dir");
  const outputDir = getArg(args, "--output-dir");
  const sessionsDir = getArg(args, "--sessions-dir");
  const triggeredBy = getArg(args, "--triggered-by") as 'operator' | 'mercury-dream' | undefined;

  // Validate required args
  if (!recipe) {
    console.error("ERROR: --recipe is required");
    process.exit(1);
  }
  if (!goal) {
    console.error("ERROR: --goal is required");
    process.exit(1);
  }
  if (!sourcesRaw) {
    console.error("ERROR: --sources is required");
    process.exit(1);
  }

  // Resolve source paths relative to orgRoot.
  // User provides paths relative to their cwd; the subprocess runs from orgRoot.
  // Convert: absolute from caller's cwd, then relative to orgRoot.
  const resolvedOrgRoot = resolve(orgRoot);
  const callerCwd = process.cwd();
  const sources = sourcesRaw.split(",").filter(Boolean).map((s) => {
    const abs = resolve(callerCwd, s);
    return relative(resolvedOrgRoot, abs).replace(/\\/g, "/");
  });
  let concerns: Record<number, string[]> | undefined;

  // --concerns-file takes precedence (avoids shell escaping issues on Windows)
  const rawJson = concernsFile
    ? readFileSync(resolve(concernsFile), "utf-8")
    : concernsRaw;

  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      concerns = {};
      for (const [key, value] of Object.entries(parsed)) {
        concerns[parseInt(key)] = value as string[];
      }
    } catch {
      console.error("ERROR: --concerns/--concerns-file must be valid JSON, e.g. '{\"1\":[\"angle-a\",\"angle-b\"]}'");
      process.exit(1);
    }
  }

  const params: PipelineParams = {
    recipe,
    goal,
    sources,
    concerns,
    name,
    clean,
    delayMs,
    orgRoot: resolvedOrgRoot,
    handlesDir,
    outputDir,
    sessionsDir,
    triggeredBy,
    cleanOutputsOnComplete: cleanOutputs,
  };

  console.log("=== Athanor Pipeline Engine ===");
  console.log(`Recipe: ${recipe}`);
  console.log(`Goal: ${goal}`);
  console.log(`OrgRoot: ${resolvedOrgRoot}`);
  console.log(`Sources: ${sources.join(", ")}`);
  if (concerns) {
    console.log(`Concerns: ${JSON.stringify(concerns)}`);
  }
  console.log("");

  const engine = new PipelineEngine();
  const state = await engine.run(params);

  // Exit with appropriate code
  process.exit(state.status === "complete" ? 0 : 1);
}

function getArg(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : undefined;
}

main().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
