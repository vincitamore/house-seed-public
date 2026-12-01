#!/usr/bin/env node
// Starts one of the house MCP servers for the Antigravity CLI.
//
// The plugin's mcp_config.json names the servers; the root .mcp.json stays the one
// record of how each is started (command, arguments, environment). agy starts a
// plugin's MCP servers in the plugin's own directory, so this file finds the house
// root from its own path and runs the server exactly as .mcp.json describes it.
//
//   node mcp.mjs <server-name>
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const name = process.argv[2];
let spec;
try {
  spec = JSON.parse(readFileSync(resolve(root, ".mcp.json"), "utf8")).mcpServers?.[name];
} catch (error) {
  console.error(`opus-house mcp: cannot read ${resolve(root, ".mcp.json")}: ${error.message}`);
  process.exit(1);
}
if (!spec?.command) {
  console.error(`opus-house mcp: no server named "${name}" in .mcp.json`);
  process.exit(1);
}

function resolveCommand(cmd) {
  if (process.platform === "win32" && cmd === "python3") {
    const pathDirs = (process.env.PATH ?? "").split(";").filter(Boolean);
    const hasPython = pathDirs.some(
      (dir) => !/windowsapps/i.test(dir) && existsSync(join(dir, "python.exe")),
    );
    if (hasPython) return "python";
    const probe = spawnSync("python", ["--version"], { stdio: "ignore", windowsHide: true });
    if (probe.status === 0) return "python";
  }
  return cmd;
}

const specEnv = spec.env ?? {};
const childEnv = {
  ...process.env,
  ...specEnv,
};
if (!childEnv.ORG_ROOT) {
  childEnv.ORG_ROOT = root;
}

const child = spawn(resolveCommand(spec.command), spec.args ?? [], {
  cwd: root,
  env: childEnv,
  stdio: "inherit",
  windowsHide: true,
});
child.on("error", (error) => {
  console.error(`opus-house mcp: cannot start ${name}: ${error.message}`);
  process.exit(1);
});
child.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 0)));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
