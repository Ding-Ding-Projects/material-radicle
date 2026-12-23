import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { html } from 'lit';
import { syncDock, saveLayout, useLayout, resetLayout, layoutKeys, toggleLock, dockMenu, place } from '../src/dock';
import { settings, defaults, sanitize } from '../src/settings';
import { sanitizeWorkspace } from '../src/workspace-prefs';
import { closeTab, ensureTab } from '../src/tabs';
import { hasKey } from '../src/i18n';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;

const page = (l: { name: string }) => html`<p class="who">${l.name}</p>`;
let host: HTMLElement;
const open = (keys: string[], narrow = false) => {
  settings.set({ openTabs: keys, pinnedTabs: [], closedTabs: [] });
  syncDock(host, page, narrow);
};
const tabIds = () => [...host.querySelectorAll<HTMLElement>('.mr-tab')].map((e) => e.dataset.key);

beforeEach(() => {
  settings.set({ ...defaults });
  location.hash = '#/home';
  host = document.createElement('div');
  document.body.replaceChildren(host);
});

describe('docked workspace', () => {
  it('shows every open tab as a dockview tab and draws the active page into its panel', () => {
    open(['home', 'inbox', 'help']);
    expect(host.querySelector('.dv-dockview')).not.toBeNull();
    expect(tabIds()).toEqual(['home', 'inbox', 'help']);
    expect(host.querySelector('.dock-page [class="who"]')?.textContent).toBe('home');
    expect(host.querySelector('.mr-tab[data-key="home"] .tab-close')?.textContent).toContain('Close');
  });
  it('moves a tab beside another from the menu, then saves, resets and restores that layout', () => {
    open(['home', 'inbox', 'help']);
    const right = dockMenu('inbox').find((i) => i.label === 'Move to the right')!;
    expect(right.shortcut).toBe('Alt+Shift+R');
    right.run!();
    expect(host.querySelectorAll('.dv-groupview').length).toBe(2);
    saveLayout('Two up');
    expect(settings.get().workspace.saved.map((s) => s.name)).toEqual(['Two up']);
    resetLayout();
    expect(host.querySelectorAll('.dv-groupview').length).toBe(1);
    useLayout(settings.get().workspace.saved[0]);
    expect(host.querySelectorAll('.dv-groupview').length).toBe(2);
  });
  it('floats a group', () => {
    open(['home', 'inbox']);
    place('inbox', 'float');
    expect(host.querySelector('.dv-resize-container')).not.toBeNull();
  });
  it('keeps a locked tab open and without a close button', () => {
    open(['home', 'inbox']);
    toggleLock('inbox');
    syncDock(host, page, false);
    expect(host.querySelector('.mr-tab[data-key="inbox"] .tab-close')).toBeNull();
    closeTab('inbox');
    expect(settings.get().openTabs).toContain('inbox');
  });
  it('closes and reopens tabs with the panels following', () => {
    open(['home', 'inbox']);
    closeTab('inbox');
    syncDock(host, page, false);
    expect(tabIds()).toEqual(['home']);
    ensureTab('inbox');
    syncDock(host, page, false);
    expect(tabIds()).toEqual(['home', 'inbox']);
  });
  it('uses one group on a narrow window', () => {
    open(['home', 'inbox'], true);
    place('inbox', 'right');
    expect(host.querySelectorAll('.dv-groupview').length).toBe(1);
  });
  it('falls back to the default layout and keeps the damaged copy', () => {
    const damaged = { grid: { root: 7 }, panels: { home: {} } };
    settings.set({ workspace: { ...defaults.workspace, layout: damaged } });
    open(['home', 'inbox']);
    expect(tabIds()).toEqual(['home', 'inbox']);
    expect(settings.get().workspace.layout).toEqual(damaged);
  });
  it('refuses layouts that name unknown pages and cleans stored choices', () => {
    expect(layoutKeys({ grid: {}, panels: { 'no-such-page': {} } })).toBeNull();
    expect(layoutKeys({ grid: {}, panels: { home: {}, 'repo/rad:x': {} } })).toEqual(['home', 'repo/rad:x']);
    expect(sanitizeWorkspace({ start: 'sideways', saved: [{ name: '' }], locked: [3, 'home'], drawDock: 'up' })).toEqual({ ...defaults.workspace, locked: ['home'] });
    expect(sanitize({ version: 1 }).workspace).toEqual(defaults.workspace);
  });
  it('has its commands, setting, copy and the pinned library, and no other docking library', () => {
    const root = resolve(__dirname, '..');
    const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
    expect(pkg.dependencies['dockview-core']).toBe('8.11.1');
    expect(Object.keys(pkg.dependencies).filter((n) => /golden-layout|flexlayout|rc-dock|react-mosaic|split\.js|lumino/.test(n))).toEqual([]);
    for (const id of ['layout-reset', 'layout-find', 'layout-save']) expect(readFileSync(resolve(root, 'src/commands.ts'), 'utf8')).toContain(id);
    expect(readFileSync(resolve(root, 'src/shell.ts'), 'utf8')).toContain('syncDock(');
    expect(readFileSync(resolve(root, 'src/views/settings-items.ts'), 'utf8')).toContain("id: 'layoutStart'");
    for (const key of ['dock.close', 'dock.layouts', 'layouts.save']) expect(hasKey(key)).toBe(true);
  });
  it('ships the stylesheet of the installed library version', async () => {
    const { dockviewStylesheet } = await import('../../scripts/extract-dockview-css.mjs' as string);
    const mine = readFileSync(resolve(__dirname, '../src/styles/dockview.css'), 'utf8').replace(/\r\n/g, '\n');
    expect(mine).toBe(dockviewStylesheet(resolve(__dirname, '../..')).replace(/\r\n/g, '\n'));
  });
});
