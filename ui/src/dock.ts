// The docked workspace: the open tabs as movable, splittable, floating groups (dockview-core).
// Which tabs are open, pinned and recently closed stays in tabs.ts; this module only arranges them
// and draws each visible tab's page into its own panel.
import { createDockview, DockviewApi, themeLight } from 'dockview-core';
import { render, nothing, TemplateResult } from 'lit';
import { html } from './words';
import { settings } from './settings';
import { t, tf } from './i18n';
import { btn, icon, plain, select } from './c';
import { contextMenu, toast, confirm, formatTime, record, MenuItem } from './ui';
import { openModal } from './modal';
import { newSearch, searchBox, filterBy } from './regex/search-box';
import { parse, inRoute, Location } from './router';
import { PAGES } from './pages';
import { tabKey, tabHref, tabTitle, tabMenu, closeTab, pinTab, reopenTab, ensureTab, moveTo } from './tabs';
import { lockedRoute, promptUnlock, Lock } from './personal/locks';
import { WorkspacePrefs, SavedLayout } from './workspace-prefs';

let api: DockviewApi | null = null;
let host: HTMLElement | null = null;
let content: (l: Location) => TemplateResult;
let tools: (() => TemplateResult) | undefined;
const toolHosts = new Map<string, HTMLElement>(); // the end of each group's tab row
let narrow = false;
let busy = false; // true while this module rearranges, so it does not answer its own events
const bodies = new Map<string, HTMLElement>();
const tabs = new Map<string, () => void>(); // redraws each tab's own header
const last = new Map<string, string>(); // the address each tab was last on

const prefs = () => settings.get().workspace;
const save = (patch: Partial<WorkspacePrefs>) => settings.set({ workspace: { ...prefs(), ...patch } });
const currentKey = () => tabKey(parse());
const hashFor = (key: string) => last.get(key) ?? tabHref(key);

/** Whether a tab id from a stored layout still names a page this version has. */
export function knownKey(key: string): boolean {
  return /^(repo|git|user)\/./.test(key) || PAGES.some((p) => p.id === key);
}

/** The tab ids a stored layout holds, or null when it is not a layout this version can restore. */
export function layoutKeys(layout: unknown): string[] | null {
  const l = layout as { grid?: unknown; panels?: unknown } | null;
  if (!l || typeof l !== 'object' || !l.grid || !l.panels || typeof l.panels !== 'object') return null;
  const keys = Object.keys(l.panels as object);
  return keys.length && keys.every(knownKey) ? keys : null;
}

export const isLocked = (key: string) => prefs().locked.includes(key);
export function toggleLock(key: string): void {
  const l = prefs().locked;
  save({ locked: l.includes(key) ? l.filter((k) => k !== key) : [...l, key] });
}

function header(key: string): TemplateResult {
  const s = settings.get();
  const pinned = s.pinnedTabs.includes(key);
  const locked = isLocked(key);
  return html`${pinned ? html`<span class="pin-mark" title=${t('tabs.pinnedMark')} aria-label=${t('tabs.pinnedMark')}>📌</span>` : nothing}${locked ? html`<span class="pin-mark" title=${t('dock.lockedMark')} aria-label=${t('dock.lockedMark')}>🔒</span>` : nothing}<span class="mr-tab-title">${tabTitle(key)}</span>
    ${pinned || locked ? nothing : html`<button class="tab-close" aria-label="${t('tabs.close')}: ${tabTitle(key)}" @pointerdown=${(e: Event) => e.stopPropagation()} @click=${(e: Event) => { e.stopPropagation(); closeTab(key); }}>${plain() ? '×' : icon('close')}<span>${t('dock.close')}</span></button>`}`;
}

const groupKeys = (key: string) => api?.getPanel(key)?.group.panels.map((p) => p.id) ?? [];
const neighbour = (key: string, delta: -1 | 1) => { const ids = groupKeys(key); return ids[ids.indexOf(key) + delta]; };

/** Docks a tab somewhere else. Every drag has one of these as its keyboard and menu equivalent. */
export function place(key: string, where: 'right' | 'below' | 'first' | 'float'): void {
  const panel = api?.getPanel(key);
  if (!api || !panel || narrow) { toast(t('dock.narrowOnly')); return; }
  if (api.hasMaximizedGroup()) api.exitMaximizedGroup();
  if (where === 'float') {
    api.addFloatingGroup(panel, { width: 460, height: 320 });
  } else if (where === 'first') {
    const first = api.groups[0];
    if (first && panel.group !== first) panel.api.moveTo({ group: first });
    else toast(t('dock.oneGroup'));
  } else {
    const ref = panel.group.panels.length > 1 ? panel.group : api.groups.find((g) => g !== panel.group);
    if (!ref) { toast(t('dock.oneGroup')); return; }
    panel.api.moveTo({ group: ref, position: where === 'below' ? 'bottom' : 'right' });
  }
  api.getPanel(key)?.api.setActive();
}

export function toggleFill(key: string): void {
  const panel = api?.getPanel(key);
  if (!api || !panel) return;
  if (api.hasMaximizedGroup()) api.exitMaximizedGroup();
  else api.maximizeGroup(panel);
}

function resize(key: string, width: number, height: number): void {
  const group = api?.getPanel(key)?.group;
  if (group) group.api.setSize({ width: group.width + width, height: group.height + height });
}

const COLOURS = ['blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange', 'grey'];

function nameGroup(key: string): void {
  const panel = api?.getPanel(key);
  if (!api || !panel) return;
  let name = '';
  let colour = COLOURS[0];
  const modal = openModal(() => html`<h2>${t('dock.groupTitle')}</h2>
    <label class="plain-field"><span>${t('dock.groupName')}</span><input autofocus maxlength="30" data-no-draft @input=${(e: Event) => (name = (e.target as HTMLInputElement).value)}></label>
    ${select(t('dock.groupColour'), colour, COLOURS.map((c) => [c, c] as [string, string]), (v) => (colour = v), 'dock-group-colour')}
    <div class="actions row">${btn(t('action.cancel'), () => modal.close(), { kind: 'text' })}${btn(t('action.save'), () => {
      if (!name.trim() || !api) return;
      const groupId = panel.group.id;
      const existing = api.getTabGroups({ groupId }).find((g) => g.label === name.trim());
      const tabGroup = existing ?? api.createTabGroup({ groupId, label: name.trim(), color: colour });
      tabGroup.setColor(colour);
      api.addPanelToTabGroup({ groupId, tabGroupId: tabGroup.id, panelId: key });
      modal.close();
    })}</div>`, { label: t('dock.groupTitle') });
}

export function dockMenu(key: string): MenuItem[] {
  const locked = isLocked(key);
  const panel = api?.getPanel(key);
  const off = narrow ? t('dock.narrowOnly') : undefined;
  const grouped = !!(panel && api?.getTabGroupForPanel({ groupId: panel.group.id, panelId: key }));
  return [
    ...tabMenu(key, (d) => neighbour(key, d)),
    { label: locked ? t('dock.unlock') : t('dock.lock'), run: () => toggleLock(key) },
    { label: t('dock.right'), shortcut: 'Alt+Shift+R', run: () => place(key, 'right'), disabled: off },
    { label: t('dock.below'), shortcut: 'Alt+Shift+B', run: () => place(key, 'below'), disabled: off },
    { label: t('dock.main'), shortcut: 'Alt+Shift+M', run: () => place(key, 'first'), disabled: off },
    { label: t('dock.float'), shortcut: 'Alt+Shift+F', run: () => place(key, 'float'), disabled: off },
    { label: api?.hasMaximizedGroup() ? t('dock.unmax') : t('dock.max'), shortcut: 'Alt+Shift+Enter', run: () => toggleFill(key), disabled: off },
    { label: t('dock.wider'), run: () => resize(key, 80, 0), disabled: off },
    { label: t('dock.narrower'), run: () => resize(key, -80, 0), disabled: off },
    { label: t('dock.taller'), run: () => resize(key, 0, 80), disabled: off },
    { label: t('dock.shorter'), run: () => resize(key, 0, -80), disabled: off },
    { label: t('dock.groupNew'), run: () => nameGroup(key) },
    ...(grouped ? [{ label: t('dock.groupLeave'), run: () => api?.removePanelFromTabGroup({ groupId: panel!.group.id, panelId: key }) }] : []),
    ...settings.get().openTabs.filter((k) => k !== key).map((k) => ({ label: tf('tabs.switchTo', { name: tabTitle(k) }), run: () => { location.hash = tabHref(k); } })),
  ];
}

/** What a panel shows while its page is locked. */
const lockedPage = (lock: Lock) => html`<div class="dock-locked"><p>${tf('dock.pageLocked', { name: lock.name })}</p>${btn(t('dock.pageUnlock'), (e: Event) => promptUnlock(lock, e.currentTarget as Element, drawBodies))}</div>`;

/** Draws the page of every panel that is on screen. Hidden tabs are drawn when they come forward. */
function drawBodies(): void {
  if (!api) return;
  const active = currentKey();
  for (const panel of api.panels) {
    const el = bodies.get(panel.id);
    if (!el || (!panel.api.isVisible && panel.id !== active)) continue;
    const raw = panel.id === active ? location.hash : hashFor(panel.id);
    el.dataset.route = raw.replace(/^#\/?/, '') || 'home';
    el.dataset.page = parse(raw).name;
    const lock = lockedRoute(raw);
    // Pages read their own address while they draw, not the address of the panel in front.
    inRoute(raw, () => render(lock ? lockedPage(lock) : content(parse(raw)), el.firstElementChild as HTMLElement));
  }
}

function add(key: string): void {
  const reference = api!.activeGroup ?? api!.groups[0];
  api!.addPanel({ id: key, component: 'page', tabComponent: 'tab', title: tabTitle(key), inactive: true, ...(reference ? { position: { referenceGroup: reference } } : {}) });
}

/** Makes the panels agree with the open tabs: adds, removes, and keeps the tabs' order. */
function reconcile(): void {
  if (!api) return;
  const open = settings.get().openTabs;
  for (const panel of [...api.panels]) if (!open.includes(panel.id)) api.removePanel(panel);
  for (const key of open) if (!api.getPanel(key)) add(key);
  for (const group of api.groups) {
    const want = group.panels.map((p) => p.id).sort((a, b) => open.indexOf(a) - open.indexOf(b));
    want.forEach((id, index) => {
      if (group.panels[index]?.id !== id) api!.getPanel(id)?.api.moveTo({ group, index, skipSetActive: true } as never);
    });
  }
  for (const panel of api.panels) if (panel.title !== tabTitle(panel.id)) panel.api.setTitle(tabTitle(panel.id));
}

/** One group holding every open tab: the default layout, and the only one on a narrow window. */
function defaultLayout(): void {
  api!.clear();
  for (const key of settings.get().openTabs) add(key);
}

/** Restores a stored layout. Returns false, leaving the default on screen, when it cannot. */
function restore(layout: object): boolean {
  const keys = layoutKeys(layout);
  if (keys) {
    try { api!.clear(); api!.fromJSON(layout as never); return true; }
    catch { /* a damaged copy: fall through to the default and keep the stored one */ }
  }
  defaultLayout();
  toast(t('dock.bad'), { tone: 'error' });
  return false;
}

function during(fn: () => void): void {
  const was = busy;
  busy = true;
  try { fn(); } finally { busy = was; }
}

export function resetLayout(): void {
  during(() => { defaultLayout(); api!.getPanel(currentKey())?.api.setActive(); });
  save({ layout: null });
  toast(t('dock.resetDone'));
  drawBodies();
}

export function saveLayout(name: string): void {
  if (!api || !name.trim()) return;
  const full = prefs().saved.length >= 20 && !prefs().saved.some((s) => s.name === name.trim().slice(0, 60));
  if (full) { toast(t('layouts.full'), { tone: 'error' }); return; }
  const entry: SavedLayout = { name: name.trim().slice(0, 60), layout: api.toJSON(), at: Date.now() };
  save({ saved: [...prefs().saved.filter((s) => s.name !== entry.name), entry] });
  record('layout', `saved ${entry.name}`);
  toast(tf('layouts.savedToast', { name: entry.name }));
}

export function useLayout(entry: SavedLayout): void {
  const keys = layoutKeys(entry.layout);
  if (!api || narrow) { toast(t('dock.narrowOnly')); return; }
  if (keys) keys.forEach(ensureTab);
  let ok = false;
  during(() => { ok = restore(entry.layout); if (ok) { reconcile(); api!.getPanel(currentKey())?.api.setActive(); } });
  if (ok) { save({ layout: api.toJSON() }); record('layout', `used ${entry.name}`); toast(tf('layouts.restored', { name: entry.name })); }
  drawBodies();
}

export function openLayouts(): void {
  let name = '';
  const modal = openModal(() => {
    const p = prefs();
    return html`<div class="sheet-head"><h2>${t('dock.layouts')}</h2><button class="plain-btn sheet-close" aria-label=${t('action.close')} @click=${() => modal.close()}>×</button></div>
      <p class="help">${t('layouts.about')}</p>
      <div class="row"><label class="plain-field"><span>${t('layouts.name')}</span><input maxlength="60" data-no-draft .value=${name} @input=${(e: Event) => (name = (e.target as HTMLInputElement).value)}></label>
        ${btn(t('layouts.save'), () => { saveLayout(name); name = ''; modal.redraw(); }, { important: true, icon: 'bookmark_add' })}</div>
      ${p.saved.length ? html`<ul class="layout-list">${p.saved.map((s) => html`<li><span><strong>${s.name}</strong><small>${tf('layouts.saved', { when: formatTime(s.at) })}</small></span>
        ${btn(t('layouts.use'), () => { modal.close(); useLayout(s); }, { kind: 'tonal' })}
        ${btn(t('layouts.replace'), () => { saveLayout(s.name); modal.redraw(); }, { kind: 'text' })}
        ${btn(t('layouts.delete'), async () => {
          modal.close();
          if (await confirm(t('layouts.delete'), tf('layouts.deleteAsk', { name: s.name }), t('layouts.delete'))) save({ saved: prefs().saved.filter((x) => x.name !== s.name) });
          openLayouts();
        }, { kind: 'text' })}</li>`)}</ul>` : html`<p>${t('layouts.none')}</p>`}
      ${select(t('layouts.start'), p.start, [['restore', t('layouts.startRestore')], ['default', t('layouts.startDefault')]], (v) => { save({ start: v === 'default' ? 'default' : 'restore' }); modal.redraw(); }, 'layouts-start')}
      <div class="row">${btn(t('dock.reset'), () => { modal.close(); resetLayout(); }, { kind: 'outlined', icon: 'restart_alt' })}</div>
      <p class="help">${t('layouts.keys')}</p>`;
  }, { label: t('dock.layouts'), className: 'sheet layouts' });
}

/** Search over open and recently closed tabs, with the same regex builder as every other search. */
export function openTabSearch(): void {
  const search = newSearch();
  const modal = openModal(() => {
    const s = settings.get();
    const all = [...s.openTabs.map((key) => ({ key, open: true })), ...s.closedTabs.map((key) => ({ key, open: false }))];
    const found = filterBy(search, all, (x) => `${tabTitle(x.key)} ${x.key}`, () => modal.redraw());
    return html`<div class="sheet-head"><h2>${t('dock.find')}</h2><button class="plain-btn sheet-close" aria-label=${t('action.close')} @click=${() => modal.close()}>×</button></div>
      ${searchBox({ label: t('dock.findSearch'), state: search, onChange: () => modal.redraw(), id: 'tab-search' })}
      <ul class="catalog-list">${found.items.map((x) => html`<li><a href=${tabHref(x.key)} @click=${() => { ensureTab(x.key); modal.close(); }}><span>${tabTitle(x.key)}<small>${x.open ? t('dock.open') : t('dock.closed')}</small></span></a></li>`)}</ul>
      <p class="muted" role="status">${found.pending ? t('regex.running') : found.items.length ? '' : t('command.none')}</p>`;
  }, { label: t('dock.find'), className: 'sheet catalog' });
}

function onKey(e: KeyboardEvent): void {
  if (!api) return;
  if (e.key === 'F6') {
    e.preventDefault();
    const groups = api.groups;
    const at = groups.indexOf(api.activeGroup!);
    const next = groups[(at + (e.shiftKey ? groups.length - 1 : 1)) % groups.length];
    const panel = next?.activePanel;
    if (panel) { panel.api.setActive(); (bodies.get(panel.id) as HTMLElement | undefined)?.focus(); }
    return;
  }
  // The library puts the focus on its own tab element, around ours.
  const tab = (e.target as HTMLElement).classList?.contains('dv-tab') ? (e.target as HTMLElement).querySelector<HTMLElement>('.mr-tab')?.dataset.key : undefined;
  if (tab && e.key === 'Delete') {
    e.preventDefault();
    closeTab(tab);
    // Keep the keyboard on the strip, on the tab that came forward.
    requestAnimationFrame(() => host?.querySelector<HTMLElement>('.dv-tab[tabindex="0"]')?.focus());
    return;
  }
  if (!e.altKey || !e.shiftKey || e.ctrlKey) return;
  if ((e.target as HTMLElement).closest('input, textarea, select, md-outlined-text-field')) return;
  const key = currentKey();
  const act: Record<string, () => void> = {
    KeyR: () => place(key, 'right'), KeyB: () => place(key, 'below'), KeyM: () => place(key, 'first'), KeyF: () => place(key, 'float'), Enter: () => toggleFill(key), KeyP: () => pinTab(key), KeyT: reopenTab,
    ArrowLeft: () => { const n = neighbour(key, -1); if (n) settings.set(moveTo(settings.get(), key, n)); },
    ArrowRight: () => { const n = neighbour(key, 1); if (n) settings.set(moveTo(settings.get(), key, n)); },
  };
  // Alt+Shift+T is already handled by the shell.
  if (e.code !== 'KeyT' && act[e.code]) { e.preventDefault(); act[e.code](); }
}

/** The workspace actions belong to one tab row: the top one furthest to the right. */
function placeTools(): void {
  if (!api || !host) return;
  const boxed = api.groups.filter((g) => g.api.location.type === 'grid').map((g) => ({ g, box: g.element.getBoundingClientRect() })).filter((x) => x.box.width > 0);
  boxed.sort((a, b) => a.box.top - b.box.top || b.box.right - a.box.right);
  const chosen = boxed[0]?.g ?? api.groups[0];
  for (const [id, el] of toolHosts) render(tools && id === chosen?.id ? tools() : nothing, el);
  // With every tab closed there is no tab row, so they stand alone and New tab stays in reach.
  let spare = host.parentElement?.querySelector<HTMLElement>(':scope > .dock-spare');
  if (!spare && host.parentElement) { spare = document.createElement('div'); spare.className = 'dock-spare'; host.parentElement.append(spare); }
  if (spare) render(tools && !api.groups.length ? tools() : nothing, spare);
}

function create(element: HTMLElement): void {
  api = createDockview(element, {
    theme: { ...themeLight, className: 'dockview-theme-light mr-dock', gap: 12 },
    createRightHeaderActionComponent: (group) => {
      const el = document.createElement('div');
      el.className = 'dock-tools';
      toolHosts.set(group.id, el);
      return { element: el, init: () => queueMicrotask(placeTools), dispose: () => { if (toolHosts.get(group.id) === el) toolHosts.delete(group.id); } };
    },
    createComponent: ({ id }) => {
      const el = document.createElement('div');
      el.className = 'dock-page';
      el.tabIndex = -1;
      el.append(document.createElement('div'));
      bodies.set(id, el);
      let sub: { dispose(): void } | undefined;
      return { element: el, init: (p) => { sub = p.api.onDidVisibilityChange((v) => v.isVisible && queueMicrotask(drawBodies)); }, dispose: () => { sub?.dispose(); if (bodies.get(id) === el) bodies.delete(id); } };
    },
    createTabComponent: ({ id }) => {
      const el = document.createElement('div');
      el.className = 'mr-tab';
      el.dataset.key = id;
      const draw = () => { el.classList.toggle('pinned', settings.get().pinnedTabs.includes(id)); render(header(id), el); };
      tabs.set(id, draw);
      return { element: el, init: draw, dispose: () => { if (tabs.get(id) === draw) tabs.delete(id); } };
    },
  });
  api.onDidActivePanelChange((e: any) => {
    const panel = e?.panel ?? e;
    if (busy || !panel?.id || panel.id === currentKey()) return;
    location.hash = hashFor(panel.id);
  });
  api.onWillDragPanel((e) => { if (narrow || isLocked(e.panel.id)) e.nativeEvent.preventDefault(); });
  api.onDidLayoutChange(() => {
    requestAnimationFrame(placeTools);
    if (busy || narrow || !api || !api.panels.length) return;
    const order = api.groups.flatMap((g) => g.panels.map((p) => p.id));
    const s = settings.get();
    if (order.length === s.openTabs.length && order.join('|') !== s.openTabs.join('|')) {
      const pinned = order.filter((k) => s.pinnedTabs.includes(k));
      settings.set({ openTabs: [...pinned, ...order.filter((k) => !pinned.includes(k))] });
    }
    save({ layout: api.toJSON() });
  });
}

/**
 * Called after every draw of the app frame with the element the frame leaves empty for this module.
 */
export function syncDock(element: HTMLElement, pageContent: (l: Location) => TemplateResult, isNarrow: boolean, dockTools?: () => TemplateResult): void {
  content = pageContent;
  tools = dockTools;
  const fresh = element !== host;
  if (fresh) {
    api?.dispose();
    bodies.clear();
    tabs.clear();
    toolHosts.clear();
    host?.removeEventListener('keydown', onKey);
    host = element;
    create(element);
    removeEventListener('keydown', onKey);
    addEventListener('keydown', onKey);
  }
  const key = currentKey();
  last.set(key, location.hash || '#/home');
  const was = narrow;
  narrow = isNarrow;
  element.classList.toggle('one-thing', settings.get().adhd.oneThing);
  during(() => {
    const p = prefs();
    if (fresh || was !== narrow) {
      if (!narrow && p.layout && p.start === 'restore') restore(p.layout);
      else defaultLayout();
      api!.updateOptions({ disableDnd: narrow });
    }
    reconcile();
    const panel = api!.getPanel(key);
    if (panel && api!.activePanel?.id !== key) panel.api.setActive();
  });
  for (const redraw of tabs.values()) redraw();
  placeTools();
  drawBodies();
}

/** Scrolls the tab on screen back to the top, after a move to another address. */
export function scrollTop(): void {
  bodies.get(currentKey())?.scrollTo?.(0, 0);
}
