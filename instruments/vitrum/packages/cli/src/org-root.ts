import { existsSync } from 'fs';
import { dirname, join, resolve } from 'path';

/**
 * Resolve the org root: `$VITRUM_ORG_ROOT` if set, else walk up from `start` looking
 * for org markers — `(CLAUDE.md|AGENT.md)` beside a `tasks/` dir. Returns null when
 * neither resolves — callers REFUSE rather than fall back to cwd (a silent cwd
 * fallback would scaffold tasks/ into whatever directory the command happened to
 * run from). AGENT.md is the aether/Grok orientation surface; CLAUDE.md remains
 * the opus marker. Either is sufficient.
 */
export function resolveOrgRoot(start: string = process.cwd()): string | null {
  const env = process.env.VITRUM_ORG_ROOT;
  if (env) return resolve(env);
  let dir = resolve(start);
  for (;;) {
    const hasOrient =
      existsSync(join(dir, 'CLAUDE.md')) || existsSync(join(dir, 'AGENT.md'));
    if (hasOrient && existsSync(join(dir, 'tasks'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}
