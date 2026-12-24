// The GitHub layout: what the merge box says, what the settings form sends, and that nothing you can
// reach with Radicle words is out of reach with GitHub words.
// @vitest-environment jsdom
import { describe, it, expect, beforeAll } from 'vitest';
import { settings } from '../src/settings';
import { startShell } from '../src/shell';
import { mergeLines, missingCount, verdicts, MergeInput } from '../src/views/github/merge-state';
import { changesOf, fromDoc, needed } from '../src/views/repo/settings-page';
import { blocked, steps, NewRepo } from '../src/views/git/new';
import type { IdentityDoc } from '../src/parse/identity';
import { inboxText } from '../src/parse/inbox';
import { removeWord } from '../src/views/repo/comments';
import { say } from '../src/words';
import { refresh } from '../src/load';

const ready: MergeInput = { state: 'open', merged: false, canAct: true, copy: 'demo', copyError: '', dirty: [], maintainer: true, approvals: 0, changesRequested: 0, threshold: 1 };
const missing = (over: Partial<MergeInput>) => mergeLines({ ...ready, ...over }).filter((l) => l.state === 'missing').map((l) => l.id);

describe('merge box', () => {
  it('is ready when nothing is missing, even without an approval or with changes asked for', () => {
    expect(missing({})).toEqual([]);
    expect(missing({ changesRequested: 2 })).toEqual([]);
  });
  it('names exactly what is missing', () => {
    expect(missing({ state: 'draft' })).toEqual(['state']);
    expect(missing({ state: 'archived' })).toEqual(['state']);
    expect(missing({ canAct: false, copy: undefined })).toEqual(['host']);
    expect(missing({ copy: null })).toEqual(['clone']);
    expect(missing({ dirty: ['a.txt', 'b.txt'] })).toEqual(['clean']);
    expect(missing({ copyError: 'status failed' })).toEqual(['clean']);
    expect(missing({ maintainer: false })).toEqual(['maintainer']);
    expect(missingCount(mergeLines({ ...ready, state: 'draft', copy: null, maintainer: false }))).toBe(3);
  });
  it('does not claim what it was not told', () => {
    const lines = mergeLines({ ...ready, maintainer: undefined, threshold: 2 });
    expect(lines.find((l) => l.id === 'maintainer')!.state).toBe('later');
    expect(lines.find((l) => l.id === 'conflicts')!.state).toBe('later');
    expect(lines.find((l) => l.id === 'needed')).toEqual({ id: 'needed', state: 'later', count: 2 });
    expect(mergeLines(ready).some((l) => l.id === 'needed')).toBe(false);
  });
  it('counts only the newest verdict of each person', () => {
    const r = (id: string, verdict: 'accept' | 'reject' | null, timestamp: number) => ({ author: { id }, verdict, timestamp });
    expect(verdicts([r('a', 'reject', 1), r('a', 'accept', 3), r('b', 'reject', 2), r('b', null, 4)])).toEqual({ approvals: 1, changesRequested: 1 });
  });
});

describe('repository settings', () => {
  const doc: IdentityDoc = { name: 'demo', description: 'd', defaultBranch: 'main', delegates: ['did:key:a', 'did:key:b', 'did:key:c'], threshold: 2, visibility: 'public', allow: [], otherPayloads: [] };
  it('proposes only what changed', () => {
    const c = changesOf(doc, { ...fromDoc(doc), threshold: 3, description: 'new' });
    expect([c.threshold, c.projectDescription, c.name, c.visibility, c.defaultBranch, c.rescind]).toEqual(['3', 'new', '', '', '', '']);
    expect(c.title).toBe('Update threshold, projectDescription');
  });
  it('asks more than half of the maintainers, whatever the merge number is', () => {
    expect([1, 2, 3, 4, 5].map(needed)).toEqual([1, 2, 2, 3, 3]);
  });
});

describe('new repository', () => {
  const f: NewRepo = { from: 'empty', name: 'thing', folder: '', description: '', private: true };
  it('runs the same host actions as the command line', () => {
    expect(steps(f)).toEqual([{ op: 'git-init', name: 'thing', readme: true }, { op: 'git-rad-init', dir: 'thing', name: 'thing', description: '', private: true }]);
    expect(steps({ ...f, from: 'folder', folder: 'old' })).toEqual([{ op: 'git-rad-init', dir: 'old', name: 'thing', description: '', private: true }]);
  });
  it('says why it is off', () => {
    expect(blocked(f, true)).toBe('');
    expect(blocked({ ...f, name: 'a b' }, true)).not.toBe('');
    expect(blocked({ ...f, from: 'folder' }, true)).not.toBe('');
    expect(blocked(f, false)).not.toBe('');
    expect(blocked(f, true, true)).not.toBe('');
  });
});

describe('route and feature parity between the two sets of words', () => {
  const REPO = 'rad:z3demoGardenWq8mLrT1p3PpL9Zr4L';
  const base = `#/repo/${encodeURIComponent(REPO)}`;
  const settle = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 15)); };
  async function show(hash: string): Promise<HTMLElement> {
    location.hash = hash;
    dispatchEvent(new HashChangeEvent('hashchange'));
    await settle();
    return document.getElementById('content')!;
  }
  const links = (el: HTMLElement) => [...el.querySelectorAll<HTMLAnchorElement>('a[href]')].map((a) => a.getAttribute('href')!);

  beforeAll(async () => {
    window.scrollTo = () => {};
    Element.prototype.scrollIntoView = () => {};
    document.body.innerHTML = '<div id="app"></div>';
    settings.set({ demo: true, onboarded: true, language: 'en' });
    startShell(document.getElementById('app')!);
    await settle();
  });

  it('reaches every repository section in both', async () => {
    const sections = ['source', 'issues', 'patches', 'peers', 'activity', 'network', 'git', 'settings'];
    for (const words of ['radicle', 'github'] as const) {
      settings.set({ words });
      const here = links(await show(`${base}/source`));
      for (const s of sections) expect(here, `${words} ${s}`).toContain(`${base}/${s}`);
      // Commits has its own tab with Radicle words and the commit count above the files with GitHub words.
      expect(here, `${words} commits`).toContain(`${base}/commits`);
    }
  }, 30_000);

  it('keeps every old address working in both', async () => {
    const routes = ['source', 'tree', 'blob/README.md', 'commits', 'issues', 'new-issue', 'patches', 'peers', 'activity', 'network', 'git', 'settings',
      'issue/a1b2c3d4e5f60718293a4b5c6d7e8f9012345678', ...['talk', 'changes', 'commits', 'merge'].map((t) => `patch/p1a2b3c4d5e6f70818293a4b5c6d7e8f90123456/${t}`)];
    for (const words of ['radicle', 'github'] as const) {
      settings.set({ words });
      for (const r of routes) {
        const el = await show(`${base}/${r}`);
        expect(el.textContent!.trim().length, `${words} ${r}`).toBeGreaterThan(20);
        expect(el.textContent, `${words} ${r}`).not.toContain('Technical details');
      }
    }
  }, 60_000);

  it('shows your repositories on your profile, and the settings as a form', async () => {
    settings.set({ words: 'github' });
    expect((await show('#/identity')).querySelector('h1')!.textContent).toContain('demo-alice');
    expect((await show(`${base}/settings`)).querySelector('.hub-settings .hub-propose')).not.toBeNull();
  });

  it('counts pull requests in GitHub words', async () => {
    settings.set({ words: 'github' });
    const count = (await show(`${base}/patches`)).querySelector('.count')!.textContent!;
    expect(count).not.toMatch(/patch/i);
    expect(count).toContain('pull request');
  });

  it('puts the merge box in Conversation with GitHub words, and the old merge address opens it', async () => {
    settings.set({ words: 'github' });
    const patch = `${base}/patch/p1a2b3c4d5e6f70818293a4b5c6d7e8f90123456`;
    for (const tab of ['talk', 'merge']) expect((await show(`${patch}/${tab}`)).querySelector('#merge-box'), tab).not.toBeNull();
    expect(links(await show(patch))).not.toContain(`${patch}/merge`);
  });

  it('rewords an activity list that is already loaded', async () => {
    settings.set({ words: 'github' });
    expect((await show(`${base}/activity`)).textContent).toContain('opened pull request');
    settings.set({ words: 'radicle' });
    await settle();
    expect(document.getElementById('content')!.textContent).not.toContain('pull request Add');
  });

  it('keeps the merge box working when the words are switched on an open pull request', async () => {
    const patch = `${base}/patch/p1a2b3c4d5e6f70818293a4b5c6d7e8f90123456`;
    const errors: string[] = [];
    const seen = (e: ErrorEvent) => errors.push(e.message);
    addEventListener('error', seen);
    refresh();
    settings.set({ words: 'github' });
    await show(`${patch}/talk`);
    settings.set({ words: 'radicle' });
    const page = await show(`${patch}/merge`);
    removeEventListener('error', seen);
    expect(errors).toEqual([]);
    expect(page.textContent).toContain('Check that the working copy has no uncommitted changes.');
  });
});

describe('words that are not in a template', () => {
  it('turns the inbox type column into GitHub words and leaves titles alone', () => {
    expect(inboxText('patch  Fix the patch list  open', true)).toBe('pull request  Fix the patch list  open');
    expect(inboxText('patch  Fix the patch list  open', false)).toBe('patch  Fix the patch list  open');
    expect(inboxText('issue  patch the roof', true)).toBe('issue  patch the roof');
  });

  it('calls removing a comment Delete with GitHub words and Redact with Radicle words', () => {
    settings.set({ words: 'github', language: 'en' });
    expect(removeWord()).toBe('Delete');
    settings.set({ words: 'radicle' });
    expect(removeWord()).toBe('Redact');
  });

  it('keeps the wording that needs more than half of the maintainers', () => {
    settings.set({ words: 'github' });
    expect(say('A change takes effect when more than half of the delegates accept it.')).toContain('more than half of the maintainers');
    settings.set({ words: 'radicle' });
  });

  it('names the data folder and the publish message without the engine name in GitHub words', () => {
    settings.set({ words: 'github' });
    expect(say('Where Radicle keeps data')).toBe('Where your server keeps data');
    expect(say('Shared on the Radicle network')).toBe('Repository created');
    settings.set({ words: 'radicle' });
  });
});
