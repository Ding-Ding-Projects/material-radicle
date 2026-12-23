import { describe, it, expect } from 'vitest';
import { splitLines, textLines, languageFor, highlightLines } from '../src/highlight';
import { normaliseDiffFiles, Comment } from '../src/api';
import { splitRows } from '../src/views/repo/diff';
import { parseSuffix, lineAddress } from '../src/views/repo/code';
import { imageSource } from '../src/views/repo/images';
import { threadOrder } from '../src/views/repo/comments';
import { applyFilters, noFilters } from '../src/views/repo/filters';
import { uncommitted } from '../src/views/repo/patch-merge';
import { commitsBetween, splitMessage } from '../src/views/repo/patch';
import { parseTags } from '../src/views/repo/source';

describe('highlighting', () => {
  it('keeps every line a complete piece of HTML', () => {
    expect(splitLines('<span class="a">one\ntwo</span>\nthree')).toEqual(['<span class="a">one</span>', '<span class="a">two</span>', 'three']);
  });
  it('does not count the final newline as a line', () => {
    expect(textLines('a\r\nb\n')).toEqual(['a', 'b']);
    expect(languageFor('src/main.rs')).toBe('rust');
    expect(languageFor('LICENSE')).toBeNull();
  });
  it('never lets file contents become markup', async () => {
    for (const name of ['x.txt', 'x.js', 'x.html']) {
      const out = (await highlightLines('<img src=x onerror=alert(1)>', name)).join('');
      expect(out).not.toContain('<img');
    }
  });
});

describe('diffs', () => {
  it('reads the radicle-httpd shape without doubled newlines', () => {
    const [f] = normaliseDiffFiles({ diff: { files: [{ status: 'added', path: 'f.txt', diff: { type: 'plain', hunks: [{ header: '@@ -0,0 +1 @@\n', lines: [{ line: 'feature\n', lineNo: 1, type: 'addition' }] }] } }] } });
    expect(f.state).toBe('added');
    expect(f.hunks[0].lines[0]).toEqual({ type: 'addition', line: 'feature', old: undefined, new: 1 });
  });
  it('pairs removed and added lines side by side', () => {
    const rows = splitRows([{ type: 'deletion', line: 'a', old: 1 }, { type: 'addition', line: 'b', new: 1 }, { type: 'addition', line: 'c', new: 2 }, { type: 'context', line: 'd', old: 2, new: 3 }]);
    expect(rows.map((r) => [r.left?.line, r.right?.line])).toEqual([['a', 'b'], [undefined, 'c'], ['d', 'd']]);
  });
});

describe('source links and pictures', () => {
  it('reads and writes line ranges', () => {
    expect(parseSuffix('#/repo/r/blob/a.rs?at=abcdef1&L=9-3')).toMatchObject({ at: 'abcdef1', range: { from: 3, to: 9 } });
    expect(parseSuffix('#/repo/r/blob/a%3Fb').suffix).toBe('');
    expect(lineAddress('#/repo/r/blob/a.rs?at=1111111&L=2', 'abcdef1', { from: 4, to: 4 })).toBe('#/repo/r/blob/a.rs?at=abcdef1&L=4');
  });
  it('shows a picture only when the contents match the name', () => {
    expect(imageSource('a.png', 'iVBORw0KGgo=', true)).toBe('data:image/png;base64,iVBORw0KGgo=');
    expect(imageSource('a.png', '<html>', true)).toBeNull();
    expect(imageSource('a.svg', '<svg/>', false)).toContain('data:image/svg+xml');
  });
});

describe('conversations and lists', () => {
  const c = (id: string, replyTo: string | null = null): Comment => ({ id, replyTo, author: { id: 'x' }, body: '', timestamp: 0, reactions: [], edits: 0 });
  it('puts replies under what they answer and loses none', () => {
    const order = threadOrder([c('root'), c('a', 'root'), c('b', 'a'), c('c', 'root'), c('d', 'e'), c('e', 'd')], 'root');
    expect(order.map((x) => `${x.comment.id}${x.depth}`)).toEqual(['root0', 'a0', 'b1', 'c0', 'd0', 'e1']);
  });
  it('filters by label, assignee, reason and text together', () => {
    const list = [
      { title: 'one', labels: ['bug'], assignees: [{ id: 'p' }], author: { id: 'x' }, state: 'closed', reason: 'solved' },
      { title: 'two', labels: [], assignees: [], author: { id: 'x' }, state: 'closed' },
    ];
    const all = () => true;
    expect(applyFilters(list, { ...noFilters(), label: 'bug', assignee: 'p', reason: 'solved' }, all).map((x) => x.title)).toEqual(['one']);
    expect(applyFilters(list, { ...noFilters(), assignee: '-', reason: 'other' }, all).map((x) => x.title)).toEqual(['two']);
    expect(applyFilters(list, noFilters(), (s) => s.includes('two'))).toHaveLength(1);
  });
});

describe('patch helpers', () => {
  it('names uncommitted files', () => {
    expect(uncommitted('# branch.head main\n1 .M N... 100644 100644 100644 aaa bbb my file.txt\n? new.txt\n')).toEqual(['my file.txt', 'new.txt']);
  });
  it('lists the commits above the base', async () => {
    const commit = (id: string) => ({ id }) as any;
    const got = await commitsBetween(async (page) => (page === 0 ? [commit('c'), commit('b')] : [commit('base')]), 'base', 2);
    expect(got.complete).toBe(true);
    expect(got.list.map((x) => x.id)).toEqual(['c', 'b']);
  });
  it('separates the title from the description, and reads tags', () => {
    expect(splitMessage('Title\n\nMore', 'Title')).toBe('More');
    expect(splitMessage('Only a description', 'Title')).toBe('Only a description');
    expect(parseTags('v1\x1ftagobj\x1fFirst\x1fcommit1\nv2\x1fcommit2\x1f\x1f\n')).toEqual([{ name: 'v1', sha: 'commit1' }, { name: 'v2', sha: 'commit2' }]);
  });
});
