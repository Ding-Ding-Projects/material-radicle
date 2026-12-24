// The GitHub layout extras: sync wording, list order and filters, Viewed ticks and Go to file.
import { describe, it, expect, vi } from 'vitest';
import { api } from '../src/api';
import { settings } from '../src/settings';
import { hostMessage, jobName } from '../src/words';
import { applyFilters, noFilters, sortItems } from '../src/views/repo/filters';
import { isViewed, setViewed } from '../src/views/repo/viewed';
import { allFiles } from '../src/views/github/find-file';
import { syncState } from '../src/views/github/server';

describe('GitHub layout extras', () => {
  it('reads rad sync status without guessing', () => {
    expect(syncState('demo-a synced d3m0 1 hour ago')).toBe('same');
    expect(syncState('demo-a synced\ndemo-b behind')).toBe('behind');
    expect(syncState('z6Mk out-of-sync')).toBe('behind');
    expect(syncState('Status  unsynced-ish')).toBe('');
    expect(syncState('')).toBe('');
  });

  it('filters by author and orders the list', () => {
    const item = (id: string, author: string, timestamp: number, n: number) => ({ id, n, title: id, author: { id: author }, state: 'open', labels: [], assignees: [], timestamp });
    const list = [item('a', 'x', 1, 5), item('b', 'y', 3, 0), item('c', 'x', 2, 1)];
    const ids = (l: typeof list) => l.map((i) => i.id).join('');
    expect(ids(applyFilters(list, { ...noFilters(), author: 'x' }, () => true) as typeof list)).toBe('ac');
    expect(ids(sortItems(list, 'newest', (i) => i.n))).toBe('bca');
    expect(ids(sortItems(list, 'oldest', (i) => i.n))).toBe('acb');
    expect(ids(sortItems(list, 'comments', (i) => i.n))).toBe('acb');
  });

  it('remembers Viewed ticks by update and file', () => {
    localStorage.clear();
    setViewed('r:p:1', 'a.ts', true);
    expect(isViewed('r:p:1', 'a.ts')).toBe(true);
    expect(isViewed('r:p:2', 'a.ts')).toBe(false);
    setViewed('r:p:1', 'a.ts', false);
    expect(isViewed('r:p:1', 'a.ts')).toBe(false);
  });

  it('walks every folder for Go to file', async () => {
    const trees: Record<string, { name: string; path: string; kind: string }[]> = {
      '': [{ name: 'z.md', path: 'z.md', kind: 'blob' }, { name: 'src', path: 'src', kind: 'tree' }],
      src: [{ name: 'a.ts', path: 'src/a.ts', kind: 'blob' }],
    };
    const spy = vi.spyOn(api, 'tree').mockImplementation(async (_r, _s, path = '') => ({ entries: trees[path] }) as never);
    expect(await allFiles('rad:x', 'h')).toEqual({ files: ['src/a.ts', 'z.md'], cut: false });
    spy.mockRestore();
  });
});

describe('text that reaches the screen from outside a template', () => {
  it('names a finished job the GitHub way, and leaves it alone with Radicle words', () => {
    settings.set({ words: 'github' });
    expect(jobName('seed-list finished')).toBe('mirror-list finished');
    expect(jobName('inbox failed')).toBe('notification failed');
    expect(jobName('patch-delete')).toBe('pull-request-delete');
    expect(jobName('demo-garden: alice/main changed')).toBe('demo-garden: alice/main changed');
    settings.set({ words: 'radicle' });
    expect(jobName('seed-list finished')).toBe('seed-list finished');
  });

  it('rewords the host\'s own messages and keeps program output as it is', () => {
    settings.set({ words: 'github' });
    expect(hostMessage('The patch conflicts with main. CONFLICT in node.js')).toBe('The pull request conflicts with main. CONFLICT in node.js');
    expect(hostMessage('error: no seed for patch')).toBe('error: no seed for patch');
    settings.set({ words: 'radicle' });
    expect(hostMessage('Connect your own node to do this for real.')).toBe('Connect your own node to do this for real.');
  });
});
