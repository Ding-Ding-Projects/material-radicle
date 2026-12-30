// The row of tabs in the deploy app: every page is open at first, a closed tab stays closed, pinned
// ones come first, and the order is kept. The rules are the main app's (tab-state.ts); only the pages differ.
import { nothing, TemplateResult } from 'lit';
import { html } from '../words';
import { t, tf } from '../i18n';
import { icon, plain } from '../c';
import { settings } from '../settings';
import { contextMenu, MenuItem, toast } from '../ui';
import { closeKeys, moveBy, moveTo, normalise, reopenLast, TabState, togglePin } from '../tab-state';
import { shortcut } from '../records/shortcuts';

export interface TabHost {
  /** Every page, in order. These are the tabs a first start opens. */
  pages(): string[];
  title(key: string): string;
  /** False for a tab whose thing is gone, so its tab goes as well. */
  exists(key: string): boolean;
  current(): string;
  open(key: string): void;
}

let host: TabHost;
const state = (): TabState => { const { openTabs, pinnedTabs, closedTabs } = settings.get(); return { openTabs, pinnedTabs, closedTabs }; };
const apply = (next: TabState) => settings.set(next);

let shown = '';
/** The tab of the page on screen is always whole, however many there are. */
function showCurrent(): void {
  const tab = document.querySelector<HTMLElement>('.ctab.on'), row = tab?.parentElement;
  if (!tab || !row) { shown = ''; return; }
  const a = tab.getBoundingClientRect(), b = row.getBoundingClientRect();
  if (a.left < b.left + 4) row.scrollLeft -= b.left + 4 - a.left;
  else if (a.right > b.right - 4) row.scrollLeft += a.right - b.right + 4;
}

/** Opens the pages this row has never offered, and shows the tab of the page on screen. */
export function keepTabs(h: TabHost): void {
  if (!host) addEventListener('resize', showCurrent);
  host = h;
  const s = settings.get(), here = h.current(), all = h.pages();
  // After the page is drawn, and only when another tab came on screen: the row stays where the person scrolled it.
  if (`${here} ${s.openTabs}` !== shown) { shown = `${here} ${s.openTabs}`; setTimeout(showCurrent); }
  const fresh = all.filter((k) => !s.everOffered.includes(k) && !s.closedTabs.includes(k));
  const open = [...s.openTabs, ...fresh].filter((k) => h.exists(k));
  const next = open.includes(here) || !h.exists(here) ? open : [...open, here];
  if (fresh.length || next.length !== s.openTabs.length || next.some((k, n) => k !== s.openTabs[n])) {
    settings.set({ ...normalise({ ...state(), openTabs: next, closedTabs: s.closedTabs.filter((k) => h.exists(k)) }), everOffered: [...new Set([...s.everOffered, ...all])] });
  }
}

/** A closed tab that was on screen hands over to its neighbour. The last tab stays. */
function close(keys: string[]): void {
  const before = state(), here = host.current();
  let next = closeKeys(before, keys);
  if (!next.openTabs.length) next = closeKeys(before, keys.filter((k) => k !== here));
  if (next.openTabs.length === before.openTabs.length) return;
  if (!next.openTabs.includes(here)) host.open(next.openTabs[Math.max(0, Math.min(before.openTabs.indexOf(here), next.openTabs.length) - 1)]);
  apply(next);
}
export function closeTab(key: string): void {
  if (state().pinnedTabs.includes(key)) { toast(t('tabs.pinned.keep')); return; }
  close([key]);
  if (!state().openTabs.includes(key)) toast(tf('tabs.closed', { name: host.title(key) }), { action: t('tabs.reopen'), onAction: reopenTab });
}
export function reopenTab(): void {
  const s = state();
  const r = reopenLast({ ...s, closedTabs: s.closedTabs.filter((k) => host.exists(k)) });
  if (!r.key) { toast(t('tabs.nothingClosed')); return; }
  apply(r.state);
  host.open(r.key);
}
const move = (key: string, d: -1 | 1) => apply(moveBy(state(), key, d));

/** The menu of one tab. */
export function tabItems(key: string): MenuItem[] {
  const s = state(), pinned = s.pinnedTabs.includes(key);
  const others = s.openTabs.filter((k) => k !== key && !s.pinnedTabs.includes(k));
  const stuck = (d: -1 | 1) => (moveBy(s, key, d) === s ? t('tabs.edge') : undefined);
  return [
    { label: t(pinned ? 'tabs.unpin' : 'tabs.pin'), run: () => apply(togglePin(state(), key)) },
    { label: t('tabs.moveLeft'), shortcut: 'Alt+Shift+Left', run: () => move(key, -1), disabled: stuck(-1) },
    { label: t('tabs.moveRight'), shortcut: 'Alt+Shift+Right', run: () => move(key, 1), disabled: stuck(1) },
    { label: t('tabs.close'), shortcut: shortcut('closeTab'), run: () => closeTab(key), disabled: pinned ? t('tabs.pinned.keep') : s.openTabs.length < 2 ? t('tabs.edge') : undefined },
    { label: t('tabs.closeOthers'), run: () => close(others), disabled: others.length ? undefined : t('tabs.noOthers') },
    { label: t('tabs.reopen'), shortcut: shortcut('reopenTab'), run: reopenTab, disabled: s.closedTabs.length ? undefined : t('tabs.nothingClosed') },
  ];
}
/** Every tab in one searchable list, for a row that is wider than the window, and what was closed. */
function all(e: Event): void {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect(), s = state();
  const go = (k: string) => () => host.open(k);
  contextMenu(r.left, r.bottom, [
    ...s.openTabs.map((k) => ({ label: host.title(k), run: go(k) })),
    ...s.closedTabs.filter((k) => host.exists(k)).map((k) => ({ label: `${t('tabs.reopen')}: ${host.title(k)}`, run: go(k) })),
    { label: t('action.openEveryTab'), run: () => apply(normalise({ ...state(), openTabs: [...state().openTabs, ...host.pages()], closedTabs: [] })), disabled: s.closedTabs.length ? undefined : t('tabs.nothingClosed') },
  ]);
}

export function tabKeys(e: KeyboardEvent): boolean {
  const key = host?.current();
  if (!key) return false;
  if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'w') closeTab(key);
  else if (e.altKey && e.shiftKey && !e.ctrlKey && e.code === 'KeyT') reopenTab();
  else if (e.altKey && e.shiftKey && !e.ctrlKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) move(key, e.key === 'ArrowLeft' ? -1 : 1);
  else return false;
  return true;
}

let dragged = '';
export function tabRow(): TemplateResult {
  const s = state(), here = host.current();
  return html`<div class="companion ctabs"><div class="ctab-row" role="group" aria-label=${t('tabs.actions')} @wheel=${(e: WheelEvent) => { const r = e.currentTarget as HTMLElement; if (e.deltaY && r.scrollWidth > r.clientWidth) r.scrollLeft += e.deltaY; }}>${s.openTabs.map((k) => {
    const pinned = s.pinnedTabs.includes(k);
    return html`<span class="ctab ${k === here ? 'on' : ''}" data-tab=${k} draggable="true"
      @dragstart=${(e: DragEvent) => { dragged = k; e.dataTransfer?.setData('text/plain', host.title(k)); }}
      @dragover=${(e: DragEvent) => { if (dragged && dragged !== k) e.preventDefault(); }}
      @drop=${(e: DragEvent) => { if (dragged) { e.preventDefault(); apply(moveTo(state(), dragged, k)); dragged = ''; } }}
      @auxclick=${(e: MouseEvent) => { if (e.button === 1) { e.preventDefault(); closeTab(k); } }}>
      <button type="button" class="ctab-name" aria-current=${k === here ? 'page' : 'false'} @click=${() => host.open(k)}>${pinned ? html`<span class="ctab-pin" title=${t('tabs.pinnedMark')}>${plain() ? '*' : icon('keep')}</span>` : nothing}${host.title(k)}</button>
      ${pinned ? nothing : html`<button type="button" class="ctab-close" aria-label="${t('tabs.close')}: ${host.title(k)}" @click=${() => closeTab(k)}>×</button>`}</span>`;
  })}</div><button type="button" class="ctab-all" aria-haspopup="menu" aria-label=${t('tabs.new')} title=${t('tabs.new')} @click=${all}>${plain() ? '+' : icon('add')}</button></div>`;
}
