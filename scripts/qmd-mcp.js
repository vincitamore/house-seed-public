#!/usr/bin/env node
// QMD MCP wrapper — spawns QMD with --index flag, pipes stdio.
// Resolves the qmd CLI per seat: QMD_JS env override, the Windows primary's nvm
// install, or the iris-managed instrument (~/.amore/instruments/qmd/manifest.json
// records `qmdJs`) on POSIX seats where `iris qmd setup` installed it, then a
// global npm install (`npm root -g`, or the `qmd` on PATH) on any other seat.
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const home = process.env.HOME || process.env.USERPROFILE || os.homedir();

function resolveQmd() {
  if (process.env.QMD_JS && fs.existsSync(process.env.QMD_JS)) return process.env.QMD_JS;
  const candidates = [];
  if (process.platform === 'win32') {
    candidates.push(path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'),
      'nvm', 'v22.21.1', 'node_modules', '@tobilu', 'qmd', 'dist', 'cli', 'qmd.js'));
    candidates.push(path.join(process.env.ProgramFiles || 'C:\Program Files', 'nodejs', 'node_modules', '@tobilu', 'qmd', 'dist', 'cli', 'qmd.js'));
  }
  const manifest = path.join(home, '.amore', 'instruments', 'qmd', 'manifest.json');
  try {
    const m = JSON.parse(fs.readFileSync(manifest, 'utf8'));
    if (m.qmdJs) candidates.push(m.qmdJs);
  } catch {}
  for (const c of candidates) if (fs.existsSync(c)) return c;
  // Fallback for any seat: a global install. The package under `npm root -g`,
  // then the `qmd` on PATH when it resolves (through its symlink) to the CLI script.
  const tried = candidates.slice();
  try {
    const root = execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['root', '-g'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 10000, shell: process.platform === 'win32' }).trim();
    const js = path.join(root, '@tobilu', 'qmd', 'dist', 'cli', 'qmd.js');
    tried.push(js);
    if (root && fs.existsSync(js)) return js;
  } catch {}
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    if (!dir) continue;
    const bin = path.join(dir, 'qmd');
    try {
      const real = fs.realpathSync(bin);
      tried.push(real);
      if (/\.m?js$/.test(real)) return real;
    } catch {}
  }
  console.error(`qmd-mcp: no qmd CLI found (tried ${tried.join(', ') || 'nothing'}); set QMD_JS`);
  process.exit(1);
}

const child = spawn(process.execPath, [resolveQmd(), 'mcp', '--index', 'index'], {
  stdio: 'inherit',
  env: { ...process.env, HOME: home },
});

child.on('exit', (code) => process.exit(code || 0));
