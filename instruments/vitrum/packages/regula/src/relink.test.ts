import { test, expect, beforeEach, afterEach } from 'bun:test';
import { mkdtempSync, mkdirSync, rmSync, existsSync, readFileSync, writeFileSync, symlinkSync, rmdirSync, unlinkSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { moveWithRelink, relinkReferences, rewriteLinks } from './relink';
import { completeTask } from './task';
import { resolveInbox } from './inbox';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'regula-relink-'));
  writeFileSync(join(root, 'CLAUDE.md'), '# org\n');
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function put(rel: string, body: string) {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), body);
}
const read = (rel: string) => readFileSync(join(root, rel), 'utf-8');

const FORMS_IN = [
  '[[tasks/foo]]',
  '[[tasks/foo|the foo]]',
  '[[tasks/foo#Plan]]',
  '[[tasks/foo.md]]',
  '`tasks/foo.md`',
  'see tasks/foo.md here',
  '[x](../../../tasks/foo.md)',
  '[y](./tasks/foo)',
].join('\n');
const FORMS_OUT = [
  '[[tasks/completed/foo]]',
  '[[tasks/completed/foo|the foo]]',
  '[[tasks/completed/foo#Plan]]',
  '[[tasks/completed/foo.md]]',
  '`tasks/completed/foo.md`',
  'see tasks/completed/foo.md here',
  '[x](../../../tasks/completed/foo.md)',
  '[y](./tasks/completed/foo)',
].join('\n');

test('rewriteLinks rewrites every link form, keeping the form', () => {
  const [out, n] = rewriteLinks(FORMS_IN, 'tasks/foo.md', 'tasks/completed/foo.md');
  expect(out).toBe(FORMS_OUT);
  expect(n).toBe(8);
});

test('boundary: tasks/foo never matches inside tasks/foo-bar, tasks/foo_x, or archive/tasks/foo', () => {
  const text = '[[tasks/foo-bar]] tasks/foo_x.md tasks/foobar archive/tasks/foo.md [[tasks/foo]]';
  const [out, n] = rewriteLinks(text, 'tasks/foo', 'tasks/completed/foo');
  expect(out).toBe('[[tasks/foo-bar]] tasks/foo_x.md tasks/foobar archive/tasks/foo.md [[tasks/completed/foo]]');
  expect(n).toBe(1);
});

for (const engine of ['rg', 'walk'] as const) {
  test(`relinkReferences (${engine}) rewrites org files, excludes projects/, reports what changed`, () => {
    put('knowledge/a.md', FORMS_IN);
    put('tasks/other.md', 'no links here\n');
    put('projects/repo/README.md', '[[tasks/foo]]\n');
    put('knowledge/node_modules/pkg/README.md', '[[tasks/foo]]\n');
    const changed = relinkReferences(root, 'tasks/foo.md', 'tasks/completed/foo.md', { engine });
    expect(changed).toEqual(['knowledge/a.md']);
    expect(read('knowledge/a.md')).toBe(FORMS_OUT);
    expect(read('projects/repo/README.md')).toBe('[[tasks/foo]]\n');
    expect(read('knowledge/node_modules/pkg/README.md')).toBe('[[tasks/foo]]\n');
    expect(read('tasks/other.md')).toBe('no links here\n');
  });

  test(`relinkReferences (${engine}) does not follow a symlinked/junctioned directory`, () => {
    const outside = mkdtempSync(join(tmpdir(), 'regula-relink-outside-'));
    try {
      writeFileSync(join(outside, 'SKILL.md'), '[[tasks/foo]]\n');
      mkdirSync(join(root, '.claude', 'skills'), { recursive: true });
      // 'junction' needs no elevation on Windows; the type argument is ignored elsewhere.
      symlinkSync(outside, join(root, '.claude', 'skills', 'linked'), 'junction');
      put('.claude/skills/real/SKILL.md', '[[tasks/foo]]\n');
      const changed = relinkReferences(root, 'tasks/foo', 'tasks/completed/foo', { engine });
      expect(changed).toEqual(['.claude/skills/real/SKILL.md']);
      expect(readFileSync(join(outside, 'SKILL.md'), 'utf-8')).toBe('[[tasks/foo]]\n');
    } finally {
      // Remove the link itself BEFORE any recursive delete of root (a recursive rm can follow it).
      const link = join(root, '.claude', 'skills', 'linked');
      try {
        rmdirSync(link);
      } catch {
        unlinkSync(link);
      }
      expect(existsSync(link)).toBe(false);
      rmSync(outside, { recursive: true, force: true });
    }
  });
}

test('moveWithRelink renames with zero inbound links', () => {
  put('tasks/lonely.md', '# lonely\n');
  const r = moveWithRelink(root, join(root, 'tasks/lonely.md'), join(root, 'tasks-lonely-moved.md'));
  expect(r).toEqual({ relinked: [] });
  expect(existsSync(join(root, 'tasks/lonely.md'))).toBe(false);
  expect(read('tasks-lonely-moved.md')).toBe('# lonely\n');
});

test('completeTask relinks inbound references and reports them', () => {
  put('tasks/foo.md', '---\ntype: task\nstatus: active\ncreated: 2026-01-01\ntags: []\n---\n# Foo\n');
  put('context/current-state.md', 'Working on [[tasks/foo]].\n');
  const r = completeTask(root, 'foo');
  expect(r.newPath).toBe('tasks/completed/foo.md');
  expect(r.relinked).toEqual(['context/current-state.md']);
  expect(read('context/current-state.md')).toBe('Working on [[tasks/completed/foo]].\n');
});

test('resolveInbox relinks a backticked path citation', () => {
  put('inbox/decisions/d.md', '---\ntype: inbox\nstatus: open\ncreated: 2026-01-01\n---\n# D\n');
  put('CLAUDE.md', 'See `inbox/decisions/d.md`.\n');
  const r = resolveInbox(root, 'inbox/decisions/d.md', { resolution: 'done' });
  expect(r.newPath).toBe('inbox/decisions/resolved/d.md');
  expect(r.relinked).toEqual(['CLAUDE.md']);
  expect(read('CLAUDE.md')).toBe('See `inbox/decisions/resolved/d.md`.\n');
});
