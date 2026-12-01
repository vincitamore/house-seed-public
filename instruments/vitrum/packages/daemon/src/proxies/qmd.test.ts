// ─────────────────────────────────────────────────────────────────────────────
// proxies/qmd.test.ts — the QMD proxy. Pure helpers (mode→subqueries, n clamp,
// collection resolution, file-ref normalization) plus the orchestrator with an
// INJECTED probe/post (no live :8181 dependency — deterministic + offline). The
// mapping to the wire shape the TUI reads and every error arm are asserted.
// ─────────────────────────────────────────────────────────────────────────────

import { afterEach, describe, expect, test } from 'bun:test';
import {
  __resetQmdCache,
  buildSubQueries,
  clampN,
  normalizeFileRef,
  qmdSearch,
  resolveCollections,
} from './qmd.ts';

afterEach(() => __resetQmdCache());

const ORG = 'D:\\Home\\house';

// ── pure helpers ────────────────────────────────────────────────────────────────
describe('buildSubQueries', () => {
  test('vec / vector / semantic → [vec]', () => {
    for (const m of ['vec', 'vector', 'semantic']) {
      expect(buildSubQueries(m, 'q')).toEqual([{ type: 'vec', query: 'q' }]);
    }
  });
  test('hybrid → [lex, vec]', () => {
    expect(buildSubQueries('hybrid', 'q')).toEqual([{ type: 'lex', query: 'q' }, { type: 'vec', query: 'q' }]);
  });
  test('lex / unknown → [lex]', () => {
    expect(buildSubQueries('lex', 'q')).toEqual([{ type: 'lex', query: 'q' }]);
    expect(buildSubQueries('bogus', 'q')).toEqual([{ type: 'lex', query: 'q' }]);
  });
});

describe('clampN', () => {
  test('undefined/NaN → 15; clamp [1,50]', () => {
    expect(clampN(undefined)).toBe(15);
    expect(clampN(Number.NaN)).toBe(15);
    expect(clampN(25)).toBe(25);
    expect(clampN(0)).toBe(1);
    expect(clampN(999)).toBe(50);
  });
});

describe('resolveCollections', () => {
  test('undefined → undefined (daemon searches all)', () => {
    expect(resolveCollections(ORG, undefined)).toBeUndefined();
  });
  test('names → <orgRoot>\\<short> backslash paths, blanks dropped', () => {
    expect(resolveCollections('D:/Home/house', 'forge, knowledge ,, tasks')).toEqual([
      'D:\\Home\\house\\forge',
      'D:\\Home\\house\\knowledge',
      'D:\\Home\\house\\tasks',
    ]);
  });
  test('empty string → empty array (present-but-empty, not undefined)', () => {
    expect(resolveCollections(ORG, '')).toEqual([]);
  });
});

describe('normalizeFileRef', () => {
  test('qmd:// scheme + trailing :N line stripped; org root removed', () => {
    expect(normalizeFileRef('qmd://D:\\Home\\house\\knowledge/foo.md:75', ORG)).toEqual({
      path: 'knowledge/foo.md',
      line: 75,
    });
  });
  test('no line number', () => {
    expect(normalizeFileRef('qmd:///home/user/house/tasks/thing.md', '/home/user/house')).toEqual({ path: 'tasks/thing.md' });
  });
  test('non-org (sibling tree) path stays absolute, forward-slashed, no line key', () => {
    const out = normalizeFileRef('qmd://D:\\Home\\other\\knowledge/bar.md', ORG);
    expect(out.path).toBe('D:/Home/other/knowledge/bar.md');
    expect('line' in out).toBe(false);
  });
  test('case-insensitive drive-letter strip', () => {
    expect(normalizeFileRef('qmd://d:\\home\\house\\knowledge/a.md', ORG).path).toBe('knowledge/a.md');
  });
});

// ── orchestrator (injected probe/post) ────────────────────────────────────────────
const okResp = (body: unknown): Response =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

describe('qmdSearch', () => {
  test('empty/whitespace query → mode forced "lex", zero items, no daemon call', async () => {
    let called = false;
    const out = await qmdSearch(
      ORG,
      { q: '   ', mode: 'hybrid' },
      async () => {
        called = true;
        return 'http://x';
      },
      async () => okResp({ results: [] }),
    );
    expect(out).toEqual({ query: '', mode: 'lex', count: 0, items: [] });
    expect(called).toBe(false);
  });

  test('daemon unreachable (probe → null) → error string, empty items, 200-shaped', async () => {
    const out = await qmdSearch(ORG, { q: 'hi' }, async () => null, async () => okResp({ results: [] }));
    expect(out.items).toEqual([]);
    expect(out.count).toBe(0);
    expect(out.mode).toBe('lex');
    expect(out.error).toContain('unreachable');
  });

  test('happy path → results mapped to wire items (path/title/score/snippet/docid), count', async () => {
    let sentBody: any;
    const out = await qmdSearch(
      'D:/Home/house',
      { q: 'mercury', mode: 'hybrid', n: 25, rerank: false },
      async () => 'http://[::1]:8181',
      async (_url, body) => {
        sentBody = body;
        return okResp({
          results: [
            { docid: '#abc', score: 0.93, file: 'qmd://D:/Home/house/knowledge/m.md:12', title: 'M', snippet: 's' },
            { docid: '#def', score: 0.5, file: 'qmd://D:/Home/other/tasks/t.md', title: 'T', snippet: '' },
          ],
        });
      },
    );
    // request body mapping
    expect(sentBody).toEqual({
      searches: [{ type: 'lex', query: 'mercury' }, { type: 'vec', query: 'mercury' }],
      limit: 25,
      rerank: false,
    });
    // response mapping
    expect(out.query).toBe('mercury');
    expect(out.mode).toBe('hybrid');
    expect(out.count).toBe(2);
    expect(out.items[0]).toEqual({ path: 'knowledge/m.md', line: 12, title: 'M', score: 0.93, snippet: 's', docid: '#abc' });
    expect('error' in out).toBe(false);
    // sibling-tree hit: absolute path retained, no line (undefined → omitted from wire)
    expect(out.items[1].path).toBe('D:/Home/other/tasks/t.md');
    expect(out.items[1].line).toBeUndefined();
    expect(JSON.stringify(out.items[1])).not.toContain('line');
    expect(Object.keys(JSON.parse(JSON.stringify(out.items[1])))).toEqual(['path', 'title', 'score', 'snippet', 'docid']);
    // item key order matches QmdSearchItem struct (path, [line], title, score, snippet, docid)
    expect(Object.keys(out.items[0])).toEqual(['path', 'line', 'title', 'score', 'snippet', 'docid']);
  });

  test('collections param resolved into request body; default rerank true', async () => {
    let sentBody: any;
    await qmdSearch(
      'D:/Home/house',
      { q: 'hi', collections: 'forge,tasks' },
      async () => 'http://x',
      async (_u, body) => {
        sentBody = body;
        return okResp({ results: [] });
      },
    );
    expect(sentBody.rerank).toBe(true);
    expect(sentBody.collections).toEqual(['D:\\Home\\house\\forge', 'D:\\Home\\house\\tasks']);
  });

  test('non-2xx daemon response → error arm', async () => {
    const out = await qmdSearch(
      ORG,
      { q: 'hi' },
      async () => 'http://x',
      async () => new Response('boom', { status: 500 }),
    );
    expect(out.error).toContain('qmd daemon error 500');
    expect(out.items).toEqual([]);
  });

  test('unparseable daemon JSON → error arm', async () => {
    const out = await qmdSearch(
      ORG,
      { q: 'hi' },
      async () => 'http://x',
      async () => new Response('not json', { status: 200, headers: { 'content-type': 'application/json' } }),
    );
    expect(out.error).toContain('parse error');
  });

  test('post throws → unreachable-at error arm', async () => {
    const out = await qmdSearch(
      ORG,
      { q: 'hi' },
      async () => 'http://x',
      async () => {
        throw new Error('ECONNREFUSED');
      },
    );
    expect(out.error).toContain('ECONNREFUSED');
  });
});
