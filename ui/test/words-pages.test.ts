// @vitest-environment jsdom
// The drawn-page half of the missed-word check: every page and tab, drawn with sample data and
// GitHub words on, in English and in Chinese.
import { describe, it, expect, beforeAll, vi } from 'vitest';
import ts from 'typescript';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { settings } from '../src/settings';
import { startShell } from '../src/shell';
import { openCatalog, destinations } from '../src/catalog';
import { openPalette } from '../src/palette';
import { startOnboarding } from '../src/onboarding';
import { showSection } from '../src/views/node/nodes';
import { buildCommands } from '../src/commands';
import { PAGES } from '../src/pages';
import { SECTIONS } from '../src/views/settings-items';
import data from '../src/words.json';

const FORBIDDEN = new RegExp(data.forbidden);
const FORBIDDEN_DATA = FORBIDDEN;
const CHINESE = /補丁|節點|做種|同伴|收件匣|身份/;
/** "identity" is only Radicle's word in these places; GitHub says account and repository settings. */
const IDENTITY = /(an|your|Radicle|Create) identity|identity (document|page)/i;
/** Exact text, text a person wrote, and the one choice that shows both sets of words. */
// md-icon holds an icon name, not a word anyone reads.
const SKIP = 'code, pre, kbd, script, style, md-icon, .icon, [data-user-text], [data-both-words]';
function literals(path: string): string[] {
  const out: string[] = [];
  const visit = (n: ts.Node) => { if (ts.isStringLiteralLike(n)) out.push(n.text); ts.forEachChild(n, visit); };
  visit(ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true));
  return out;
}
/** Names, titles and messages in the sample records stand for what a person wrote. */
const WRITTEN = ['../src/demo.ts', '../src/demo-bridge.ts', '../src/views/node/demo.ts', '../src/views/git/demo.ts', '../src/views/repo/demo.ts'].filter((f) => existsSync(join(__dirname, f))).flatMap((f) => literals(join(__dirname, f)).flatMap((v) => v.split('\n')).map((v) => v.replace(/^(- |#+ )/, '')).filter((v) => v.length >= 6))
  .filter((v) => FORBIDDEN_DATA.test(v)).sort((a, b) => b.length - a.length);
const written = (s: string) => WRITTEN.reduce((t, v) => t.split(v).join(' '), s);
const SPOKEN = ['aria-label', 'title', 'placeholder', 'alt', 'label', 'supporting-text', 'data-label'];
/** Job names such as node-config are identifiers, shown as they are. */
const exact = (s: string) => s.replace(/\b(node|seed)-[a-z]+\b|\binbox finished\b|\bconfusion: inbox\b/g, ' ').replace(/https?:\S+|\S*\.example\.org\S*|\bnode\.[a-zA-Z]+|did:key:|\brad (node|patch|id) \w+/g, ' ');

const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 15)); };

function drawn(): string[] {
  const out: string[] = [];
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest(SKIP)) continue;
    for (const a of SPOKEN) { const v = el.getAttribute(a); if (v) out.push(v); }
    for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent!.trim()) out.push(n.textContent!);
  }
  return out;
}

const bad = (where: string) => drawn().filter((t) => FORBIDDEN.test(exact(written(t))) || CHINESE.test(written(t)) || IDENTITY.test(written(t))).map((t) => `${where}: ${t.replace(/\s+/g, ' ').trim()}`);

async function show(hash: string): Promise<string[]> {
  location.hash = hash;
  dispatchEvent(new HashChangeEvent('hashchange'));
  await settle();
  return bad(hash);
}

const REPO = 'rad:z3demoGardenWq8mLrT1p3PpL9Zr4L';
const repo = `#/repo/${encodeURIComponent(REPO)}`;
const ROUTES = [
  ...PAGES.map((p) => `#/${p.id}`),
  ...SECTIONS.map((s) => `#/settings/${s}`),
  ...['source', 'tree', 'blob/README.md', 'commits', 'commit/d3m0c0ffee00000000000000000000000000beef', 'issues', 'issue/a1b2c3d4e5f60718293a4b5c6d7e8f9012345678', 'new-issue', 'patches',
    ...['talk', 'changes', 'commits', 'merge'].map((t) => `patch/p1a2b3c4d5e6f70818293a4b5c6d7e8f90123456/${t}`), 'peers', 'activity', 'network', 'git', 'settings'].map((s) => `${repo}/${s}`),
  '#/git/new', '#/git/demo-garden', ...['changes', 'history', 'branches', 'stash', 'files', 'recover', 'radicle', 'lfs'].map((s) => `#/git/demo-garden/${s}`),
  `#/user/${encodeURIComponent('did:key:z6MkdemoBoVtJ3H5S2x9a8aMhYQK1n2dE7bE7Q6pGx3Ddemo')}`,
];

// A newer release whose notes use Radicle's words. They are what its author wrote, so they stay.
const release = (version: string) => ({ tag_name: `desktop-v${version}-9-abc123`, html_url: 'https://github.com/example/r', published_at: '2026-12-24T00:00:00Z', body: "Radicle's node and seed do not run here.", assets: ['RELEASES', 'app-full.nupkg'].map((name) => ({ name, size: 1 })) });

beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    if (!String(url).includes('/releases?')) throw new TypeError('Tests have no network.');
    return new Response(JSON.stringify([release('99.0.0')]));
  });
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
  document.body.innerHTML = '<div id="app"></div>';
  settings.set({ words: 'github', demo: true, onboarded: true });
  startShell(document.getElementById('app')!);
  await settle();
});

describe.each(['en', 'yue'] as const)('drawn pages in %s', (language) => {
  it('show no Radicle word on any page or tab', async () => {
    settings.set({ language });
    const found: string[] = [];
    for (const route of ROUTES) found.push(...await show(route));
    for (const section of ['overview', 'policies', 'activity', 'config', 'lookup'] as const) {
      showSection(section);
      found.push(...await show(`#/nodes`));
    }
    expect([...new Set(found)]).toEqual([]);
  }, 240_000);

  it('show none in the new tab list, the search or first-run setup', async () => {
    settings.set({ language });
    await show('#/home');
    const found: string[] = [];
    openCatalog(); await settle(); found.push(...bad('new tab'));
    document.querySelector<HTMLElement>('.sheet-close')!.click();
    openPalette(); await settle(); found.push(...bad('search'));
    document.querySelector<HTMLElement>('.sheet-close')!.click();
    startOnboarding();
    for (let step = 0; step < 5; step++) {
      await settle();
      found.push(...bad(`setup step ${step + 1}`));
      const next = [...document.querySelectorAll<HTMLElement>('.onboarding md-filled-button')].pop()!;
      next.click();
    }
    expect([...new Set(found)]).toEqual([]);
  }, 60_000);
});

describe('release notes', () => {
  it('are drawn as their author wrote them', async () => {
    settings.set({ language: 'en' });
    location.hash = '#/updates';
    dispatchEvent(new HashChangeEvent('hashchange'));
    await vi.waitFor(() => expect(document.body.textContent).toContain('do not run here'));
    expect(bad('#/updates')).toEqual([]);
  });
});

describe('search by either name', () => {
  it('finds a command and a page by the word that is not on screen', () => {
    for (const [words, typed] of [['github', 'node'], ['radicle', 'server'], ['github', 'inbox']] as const) {
      settings.set({ words, language: 'en' });
      const hit = (x: { label: string; words?: string }) => `${x.label} ${x.words}`.toLowerCase().includes(typed);
      expect(buildCommands().some(hit)).toBe(true);
    }
    settings.set({ words: 'github' });
    const inbox = destinations().find((d) => d.href.endsWith('inbox'))!;
    expect([inbox.label, inbox.other]).toEqual(['Notifications', 'Inbox']);
    settings.set({ words: 'radicle' });
  });
});
