#!/usr/bin/env node
// The qmd-update cron job's entry: resolve the qmd CLI the way scripts/qmd-mcp.js does and run
// `update` (re-index changed files) and then `embed` (vectors for what update left unembedded).
// Why a script and not the bare `qmd` verb: the global install's `qmd.cmd` shim is generated for a
// POSIX bin (`bin/qmd` is a shell script), so under cmd.exe, which is what the cron runner's
// shell:true and Task Scheduler give it, the shim resolves `/bin/sh` and dies with "The system
// cannot find the path specified" while the same verb works in git-bash. Spawning node on the
// CLI's JS entry sidesteps the shim on every shell.
import { spawnSync, execFileSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const home = homedir();
const candidates = [];
if (process.env.QMD_JS) candidates.push(process.env.QMD_JS);
if (process.platform === "win32") {
  const appdata = process.env.APPDATA || path.join(home, "AppData", "Roaming");
  candidates.push(path.join(appdata, "nvm", "v22.21.1", "node_modules", "@tobilu", "qmd", "dist", "cli", "qmd.js"));
  candidates.push(path.join(appdata, "npm", "node_modules", "@tobilu", "qmd", "dist", "cli", "qmd.js"));
  candidates.push(path.join(process.env.ProgramFiles || "C:\\Program Files", "nodejs", "node_modules", "@tobilu", "qmd", "dist", "cli", "qmd.js"));
}
try {
  const { readFileSync } = await import("node:fs");
  const m = JSON.parse(readFileSync(path.join(home, ".amore", "instruments", "qmd", "manifest.json"), "utf8"));
  if (m.qmdJs) candidates.push(m.qmdJs);
} catch {}
try {
  const root = execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", ["root", "-g"], {
    encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 10000, shell: process.platform === "win32",
  }).trim();
  if (root) candidates.push(path.join(root, "@tobilu", "qmd", "dist", "cli", "qmd.js"));
} catch {}
for (const dir of (process.env.PATH || "").split(path.delimiter)) {
  if (!dir) continue;
  try {
    const real = realpathSync(path.join(dir, "qmd"));
    if (/\.m?js$/.test(real)) candidates.push(real);
  } catch {}
}
const cli = candidates.find((c) => existsSync(c));
if (!cli) {
  console.error(`qmd-update: no qmd CLI found (tried ${candidates.join(", ") || "nothing"}); set QMD_JS`);
  process.exit(1);
}

for (const verb of process.argv.slice(2).length ? process.argv.slice(2) : ["update", "embed"]) {
  const r = spawnSync(process.execPath, [cli, verb], { stdio: "inherit", timeout: 40 * 60_000 });
  if (r.status !== 0) {
    console.error(`qmd-update: qmd ${verb} exited ${r.status ?? r.signal}`);
    process.exit(r.status ?? 1);
  }
}
