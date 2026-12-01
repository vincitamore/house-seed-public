// cron runner — runs one registered job (scripts/cron/jobs.json) under a lock, enforces its write allow-list by
// diffing the tree before/after, appends one line to forge/cron/log.jsonl, and commits + pushes ONLY the files
// the job wrote inside its allow-list (enumerated paths, never `add -A`). Absence is loud: the SessionStart
// hook reads the log and reports a job as MISSING past its stale window.
//
// Usage: bun scripts/cron/run.ts <job> [--no-commit] [--dry]     (exit: 0 ok · 1 job failed · 2 lock/registry · 3 write violation)

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, unlinkSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname, delimiter } from 'node:path';

const extraPath = [join(homedir(), '.bun', 'bin'), dirname(process.execPath)];
process.env.PATH = [...extraPath, ...(process.env.PATH ?? '').split(delimiter)].filter((p, i, a) => p && a.indexOf(p) === i).join(delimiter);
const HERE = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const ROOT = join(HERE, '..', '..');
const args = process.argv.slice(2);
const JOB = args.find((a) => !a.startsWith('--'));
const NO_COMMIT = args.includes('--no-commit'), DRY = args.includes('--dry');
if (!JOB) { console.error('usage: bun scripts/cron/run.ts <job> [--no-commit] [--dry]'); process.exit(2); }
const registry = JSON.parse(readFileSync(join(HERE, 'jobs.json'), 'utf-8')).jobs as Record<string, any>;
const job = registry[JOB]; if (!job) { console.error(`unknown job ${JOB}; known: ${Object.keys(registry).join(', ')}`); process.exit(2); }

const CRON_DIR = join(ROOT, 'forge', 'cron'); mkdirSync(join(CRON_DIR, 'locks'), { recursive: true });
const LOG = join(CRON_DIR, 'log.jsonl'), LOCK = join(CRON_DIR, 'locks', `${JOB}.lock`);
const git = (...a: string[]) => spawnSync('git', ['-C', ROOT, ...a], { encoding: 'utf-8', maxBuffer: 256 << 20 });
// snapshot = every dirty/untracked path → its mtime, so a write to a file that was ALREADY dirty before the job
// (this trunk is chronically dirty) is still detected as a write by the mtime change, not only by a new path.
// A snapshot that fails (buffer overflow, git error) THROWS: read as empty it made every run report "wrote
// nothing" and commit nothing for nine days (the porcelain outgrew Node's 1 MiB default buffer).
const porcelain = () => {
  const r = git('status', '--porcelain', '--untracked-files=all');
  if (r.error || r.status !== 0) throw new Error(`git status failed: ${r.error?.message ?? `exit ${r.status}`} ${(r.stderr || '').trim().split('\n').slice(-2).join(' ')}`);
  const m = new Map<string, number>();
  for (const l of r.stdout.split('\n').filter(Boolean)) {
    const p = l.slice(3).trim().replace(/^"|"$/g, '');
    let mtime = -1; try { mtime = statSync(join(ROOT, p)).mtimeMs; } catch {}
    m.set(p, mtime);
  }
  return m;
};
const failRow = (started: string, msg: string) => {
  appendFileSync(LOG, JSON.stringify({ job: JOB, started, ended: new Date().toISOString(), exit: 2, wrote: [], violations: [], cost_usd: 0, committed: null, push_failed: false, stdout: '', stderr: msg }) + '\n');
  console.error(msg);
};
const inAllow = (p: string) => (job.writes as string[]).some((w) => p.startsWith(w));

// lock (pid-probed)
function pidAlive(pid: number): boolean {
  if (!pid || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e: unknown) { return typeof e === 'object' && e !== null && 'code' in e && e.code === 'EPERM'; }
}
if (existsSync(LOCK)) {
  const pid = Number(readFileSync(LOCK, 'utf-8').trim());
  if (pidAlive(pid)) { console.error(`job ${JOB} already running (pid ${pid})`); process.exit(2); }
  unlinkSync(LOCK);
}
writeFileSync(LOCK, String(process.pid));

const started = new Date().toISOString();
let before: Map<string, number>;
try { before = porcelain(); } catch (e) { try { unlinkSync(LOCK); } catch {} failRow(started, `snapshot before job: ${(e as Error).message}`); process.exit(2); }
let exit = 0, stdoutTail = '', stderrTail = '';
try {
  for (const v of job.env as string[]) if (!process.env[v]) console.warn(`warn: ${v} not set`);
  if (DRY) { console.log(`[dry] would run: ${job.command.join(' ')}`); }
  else {
    const r = spawnSync(job.command[0], job.command.slice(1), { cwd: ROOT, encoding: 'utf-8', shell: true, maxBuffer: 64 << 20, timeout: 45 * 60_000 });
    exit = r.status ?? 1; stdoutTail = (r.stdout || '').trim().split('\n').slice(-6).join('\n'); stderrTail = (r.stderr || '').trim().split('\n').slice(-6).join('\n');
  }
} finally { try { unlinkSync(LOCK); } catch {} }
let after: Map<string, number>;
try { after = porcelain(); } catch (e) { failRow(started, `snapshot after job (job exit ${exit}): ${(e as Error).message}`); process.exit(2); }
const wrote = [...after.entries()].filter(([p, mt]) => !before.has(p) || before.get(p) !== mt).map(([p]) => p);
const violations = wrote.filter((p) => !inAllow(p));
const allowedWrites = wrote.filter((p) => inAllow(p) && !p.startsWith('.tmp/'));
const ended = new Date().toISOString();

// cost, if the job reported one on its last stdout lines (`"cost_usd": 0.0241`)
const cost = Number((stdoutTail.match(/"cost_usd":\s*([0-9.]+)/) || [])[1] ?? 0);
if (job.cost_ceiling_usd && cost > job.cost_ceiling_usd) { console.error(`cost ${cost} exceeded ceiling ${job.cost_ceiling_usd}`); exit = exit || 1; }

let committed: string | null = null, pushFailed = false;
if (!DRY && exit === 0 && violations.length === 0 && allowedWrites.length && !NO_COMMIT) {
  // only files that exist in the tree (not gitignored) get staged; ignored paths simply don't show up in porcelain
  const add = git('add', '--', ...allowedWrites);
  if (add.status === 0) {
    const c = git('commit', '-q', '-m', `cron(${JOB}): ${job.summary.split('.')[0]}\n\nCo-Authored-By: cron`, '--', ...allowedWrites);
    if (c.status === 0) {
      committed = git('rev-parse', '--short', 'HEAD').stdout.trim();
      // A push refused as non-fast-forward used to be ignored and the commit logged as landed; on 2026-10-13
      // eleven commits (cron's among them) sat unpushed for a day. Merge origin and retry once: git refuses to
      // start a merge that would touch a dirty file, so a peer's uncommitted work is never at risk.
      const branch = git('rev-parse', '--abbrev-ref', 'HEAD').stdout.trim() || 'master';
      let p = git('push', '-q', 'origin', branch);
      if (p.status !== 0 && git('fetch', '-q', 'origin').status === 0) {
        const m = git('merge', '--no-edit', '-q', `origin/${branch}`);
        if (m.status === 0) p = git('push', '-q', 'origin', branch);
        else git('merge', '--abort');
      }
      pushFailed = p.status !== 0;
    }
  }
}
const row = { job: JOB, started, ended, exit, wrote: allowedWrites, violations, cost_usd: cost, committed, push_failed: pushFailed, stdout: stdoutTail, stderr: stderrTail };
appendFileSync(LOG, JSON.stringify(row) + '\n');
// the log line itself rides the next job's commit or the next session's; committing it here would recurse
console.log(JSON.stringify({ job: JOB, exit, wrote: allowedWrites.length, violations, cost_usd: cost, committed }));
process.exit(violations.length ? 3 : exit);
