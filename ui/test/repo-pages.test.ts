// Real renders of the source pages against a stand-in node.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'lit';
import { repoView } from '../src/views/repo';
import { quoteLine } from '../src/views/repo/patch';
import { pathOf } from '../src/views/repo/code';
import { md } from '../src/markdown';

const HEAD = 'a'.repeat(40);
const OLD = 'c'.repeat(40);
const seen: string[] = [];
const tick = () => new Promise((r) => setTimeout(r, 30));

beforeEach(() => {
  seen.length = 0;
  vi.stubGlobal('fetch', async (url: string) => {
    const path = url.replace(/.*api\/v1/, '');
    seen.push(path);
    let body: unknown = [];
    const rid = /^\/repos\/([^/]+)$/.exec(path)?.[1];
    if (rid) body = { rid, head: HEAD, payloads: { 'xyz.radicle.project': { data: { name: rid, defaultBranch: 'main' } } } };
    else if (path.includes('/tree/')) body = { entries: [{ name: 'f.ts', path: 'f.ts', kind: 'blob' }] };
    else if (path.includes('/blob/')) body = { name: path.split('/').pop(), content: `inside ${path}\n`, binary: false };
    else if (path.includes('/readme/')) body = { path: 'README', content: '' };
    return { ok: true, status: 200, json: async () => body };
  });
});

/** Opens a route the way the shell does: the parameters are read once, then redrawn as data arrives. */
async function open(address: string) {
  location.hash = address;
  const params = address.slice(2).split('/').map(decodeURIComponent).slice(1);
  const el = document.createElement('div');
  const draw = () => render(repoView(params, draw), el);
  const settle = async () => { for (let i = 0; i < 5; i++) { draw(); await tick(); } };
  await settle();
  return { el, settle };
}
const asked = (kind: string) => seen.filter((s) => s.includes(`/${kind}/`));

describe('source pages', () => {
  it('keeps the whole path after a line is selected', async () => {
    const page = await open('#/repo/line/blob/main.ts');
    page.el.querySelector<HTMLElement>('a.ln')!.click();
    await page.settle();
    expect(location.hash).toContain('L=1');
    expect(asked('blob').filter((s) => !s.endsWith('/main.ts'))).toEqual([]);
  });
  it('shows each file its own contents when two share a name', async () => {
    const one = await open('#/repo/same/blob/a/mod.rs');
    expect(one.el.querySelector('.source-code')!.textContent).toContain('/a/mod.rs');
    const two = await open('#/repo/same/blob/b/mod.rs');
    expect(two.el.querySelector('.source-code')!.textContent).toContain('/b/mod.rs');
  });
  it('browses the files of an older commit', async () => {
    const page = await open(`#/repo/old/tree?at=${OLD}`);
    expect(asked('tree').length).toBeGreaterThan(0);
    expect(asked('tree').filter((s) => !s.includes(OLD))).toEqual([]);
    expect(page.el.querySelector('.tree a')!.getAttribute('href')).toContain(`?at=${OLD}`);
  });
  it('stays on a pinned commit when switching to the rendered view', async () => {
    const page = await open(`#/repo/pin/blob/x.md?at=${OLD}&L=1`);
    const chip = [...page.el.querySelectorAll('md-filter-chip')].find((c) => c.getAttribute('label') === 'Rendered')!;
    (chip as HTMLElement).click();
    await page.settle();
    expect(location.hash).toBe(`#/repo/pin/blob/x.md?at=${OLD}`);
  });
  it('opens a folder with a question mark in its name', async () => {
    await open('#/repo/mark/tree/why%3F');
    expect(asked('tree').some((s) => s.endsWith('/why%3F'))).toBe(true);
    expect(pathOf('a?b=1')).toBe('a?b=1');
  });
  it('quotes a source line as text, not as markup', () => {
    const line = '<img src=x> **bold** ``` ticks';
    const el = document.createElement('div');
    render(md(quoteLine('a.html', 1, line)), el);
    expect(el.querySelector('img, strong')).toBeNull();
    expect(el.querySelector('blockquote code')!.textContent!.trim()).toBe(line);
  });
});
