import { beforeAll, describe, expect, it, vi } from 'vitest';
import { scopeCss, topRules, rootToScope } from '../src/companion/scope-css';
import { startCompanion, showPage, openSearch, PAGES, settings } from '../src/companion';
import { activeItems, limitItems } from '../src/views/settings-items';
import { own } from '../src/storage-key';

const host = { items: ['theme', 'language', 'contrast', 'locksLink'], commands: () => [{ id: 'x', group: 'pages' as const, label: 'Instances', run: vi.fn() }], tour: [{ hash: '', target: '#here', key: 'a', title: () => 'First', body: () => 'Body' }], open: vi.fn(), changed: vi.fn(), redraw: vi.fn() };
const settle = () => new Promise((r) => setTimeout(r, 30));

describe('the shared style sheet stays inside the shared parts', () => {
  it('keeps rules inside and moves keyframes outside', () => {
    const css = scopeCss('/* a */ :root { --a: 1; } p { color: red; } @keyframes k { from { top: 0; } } @media (max-width: 1px) { :root[data-dark="true"] { --b: 2; } .x { top: 1px; } }', ['.one', '.two']);
    expect(css.indexOf('@keyframes')).toBeLessThan(css.indexOf('@scope (.one, .two)'));
    expect(css).toContain(':scope { --a: 1; }');
    expect(css).toContain(':root[data-dark="true"] :scope { --b: 2; }');
    expect(scopeCss('.two, .x .two b { c: d }', ['.two'])).toContain(':is(.two, :scope.two), .x :is(.two, :scope.two) b { c: d }');
    expect(topRules('a{b:"}"}c{d:e}')).toHaveLength(2);
    expect(rootToScope(':root[data-look="x"] .card { a: b }')).toContain(':root[data-look="x"] .card');
  });
});

describe('the shared features in another program', () => {
  beforeAll(() => {
    document.body.innerHTML = '<div id="root" data-behind><main><button id="here">Go</button><a id="link" href="#/x">Link</a></main></div>';
    startCompanion(host);
    return () => limitItems(null);
  });
  it('shows only the settings that do something there', () => {
    expect(activeItems().map((i) => i.id).sort()).toEqual([...host.items].sort());
    const el = document.createElement('div'); document.body.append(el);
    expect(showPage(el, 'settings/access')).toBe(true);
    expect(el.textContent).toContain('contrast');
    expect(el.querySelectorAll('.settings-nav a')).toHaveLength(3);
    for (const name of Object.keys(PAGES)) { expect(showPage(el, name)).toBe(true); expect(el.querySelector('h1')!.textContent).toBeTruthy(); }
    expect(showPage(el, 'instances')).toBe(false);
    expect(showPage(el, 'constructor')).toBe(false);
    el.remove();
  });
  it('opens the search with the program\'s own entries', async () => {
    openSearch(); await settle();
    const box = document.querySelector('.palette')!;
    expect(box.textContent).toContain('Instances');
    expect(document.getElementById('root')!.hasAttribute('inert')).toBe(true);
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await settle();
    expect(document.querySelector('.palette')).toBeNull();
  });
  it('opens its own menu on a right-click, with working shortcuts', () => {
    document.getElementById('here')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }));
    const menu = document.querySelector('.context-menu')!;
    expect(menu.textContent).toContain('Edit appearance');
    expect(menu.textContent).toContain('Ctrl+Shift+F');
    expect(menu.querySelector('input, md-outlined-text-field')).toBeTruthy();
    menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
  it('tells the program when a shared setting changed', () => {
    settings.set({ theme: 'dark' });
    expect(host.changed).toHaveBeenCalledWith(expect.objectContaining({ theme: 'dark' }), ['theme']);
    settings.set({ theme: 'system' });
  });
  it('gives each program its own records', () => {
    expect(own('a')).toBe('a');
    (globalThis as any).MR_STORE = 'site.';
    expect(own('a')).toBe('site.a');
    delete (globalThis as any).MR_STORE;
  });
});
