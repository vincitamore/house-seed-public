// org-lints — run the structural gates and write ONE capture only when something drifted. Report-only; moves nothing.

import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdirSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';

const ROOT = join(dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', '..');
const py = process.platform === 'win32' ? 'python' : 'python3';
// A gate marked `ifPresent` runs a script that not every house carries (a house planted from the seed
// has neither of these two): it runs where that script exists and is listed as skipped where it does
// not. Every other gate always runs, so a house that loses one of its own scripts still fails loudly.
const gates: { name: string; cmd: string[]; ifPresent?: string }[] = [
  { name: 'knowledge README drift', cmd: ['bun', 'run', 'scripts/knowledge-readme-drift-check.ts'] },
  { name: 'memory index drift', cmd: ['bun', 'run', 'scripts/memory-index-drift-check.ts'] },
  { name: 'claude-code seat drift', cmd: [py, 'scripts/claude-code/install-seat.py', '--check'] },
  { name: 'omp seat drift', cmd: [py, 'scripts/omp/install-seat.py', '--check'] },
  { name: 'tern seat drift', cmd: [py, 'scripts/tern/install-seat.py', '--check'] },
  { name: 'antigravity seat drift', cmd: [py, 'scripts/antigravity/install-seat.py', '--check'] },
  // The discovery root's links (.agents/skills -> .claude/skills). PowerShell, so the Windows seats only.
  ...(process.platform === 'win32' ? [{ name: 'skill discovery links', cmd: ['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'scripts/check-meta-skill-links.ps1', '-All'] }] : []),
  { name: 'fornax forensic triad', cmd: ['bun', 'run', 'scripts/fornax-forensic-gate.ts'], ifPresent: 'scripts/fornax-forensic-gate.ts' },
  { name: 'maintained surfaces', cmd: ['bun', 'run', 'scripts/maintained-surface-check.ts'], ifPresent: 'scripts/maintained-surface-check.ts' },
  { name: 'regula lint', cmd: ['regula', 'lint'] },
];
const results = gates.map((g) => {
  if (g.ifPresent && !existsSync(join(ROOT, g.ifPresent))) return { ...g, skipped: true, exit: 0, tail: '' };
  const r = spawnSync(g.cmd[0], g.cmd.slice(1), { cwd: ROOT, encoding: 'utf-8', shell: true, timeout: 10 * 60_000 }); const out = ((r.stdout || '') + (r.stderr || '')).trim();
  return { ...g, skipped: false, exit: r.status ?? 1, tail: out.split('\n').slice(-12).join('\n') };
});
const failed = results.filter((r) => r.exit !== 0);
console.log(results.map((r) => (r.skipped ? `skip ${r.name} (${r.ifPresent} is not in this house)` : `${r.exit === 0 ? 'ok  ' : 'FAIL'} ${r.name}`)).join('\n'));
if (failed.length) {
  const date = new Date().toISOString().slice(0, 10);
  const capDir = join(ROOT, 'inbox', 'captures'); mkdirSync(capDir, { recursive: true });
  const digest = createHash('sha256').update(failed.map((f) => `${f.name}:${f.tail}`).join('\n')).digest('hex').slice(0, 12);
  // an unfixed drift stays ONE capture: skip when an open org-lints capture already carries this digest
  const openFiles = readdirSync(capDir).filter((f) => f.endsWith('-org-lints-drift.md')).sort();
  const dup = openFiles.find((f) => readFileSync(join(capDir, f), 'utf-8').includes(`digest: ${digest}`));
  const alert = `ALERT: ${failed.length} gate(s) failing: ${failed.map((f) => f.name).join(', ')}`;
  if (dup) { console.log(`unchanged drift already captured in inbox/captures/${dup}; nothing written\n${alert}`); process.exit(0); }
  const targetFile = openFiles[openFiles.length - 1] ?? `${date}-org-lints-drift.md`;
  const path = join(capDir, targetFile);
  const body = `---\ntype: inbox\ncreated: ${date}\nsource: cron\ntags: [cron, org-lints, drift, maintenance]\ndigest: ${digest}\n---\n\n# org-lints: ${failed.length} gate${failed.length > 1 ? 's' : ''} drifted (${date})\n\nWritten by \`scripts/cron/org-lints.ts\` (report-only). Fix in a session, then the next nightly run stays silent.\n\n${failed.map((f) => `## ${f.name} (exit ${f.exit})\n\n\`\`\`\n${f.tail}\n\`\`\`\n`).join('\n')}`;
  writeFileSync(path, body);
  console.log(`capture -> inbox/captures/${targetFile}\n${alert}`);
}
process.exit(0);
