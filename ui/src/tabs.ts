// Browser-style tabs: which are open, pinned and recently closed. dock.ts shows them.
// The state functions are pure so they can be tested; pinned tabs always sit first.
import { nothing, TemplateResult } from 'lit';
import { shortcut } from './records/shortcuts';
import { settings } from './settings';
import { t, tf } from './i18n';
import { icon, plain } from './c';
import { toast, MenuItem } from './ui';
import { PAGES } from './pages';
import { drafts } from './drafts';
import { html } from './words';
import { phone } from './phone';

export interface TabState { openTabs: string[]; pinnedTabs: string[]; closedTabs: string[] }

export function normalise(s: TabState): TabState {
  const open = [...new Set(s.openTabs)];
  const pinned = open.filter((k) => s.pinnedTabs.includes(k));
  return { openTabs: [...pinned, ...open.filter((k) => !pinned.includes(k))], pinnedTabs: pinned, closedTabs: s.closedTabs.filter((k) => !open.includes(k)) };
}

/** Closes tabs, remembering them in order for reopening. Pinned tabs stay. */
export function closeKeys(s: TabState, keys: string[]): TabState {
  const gone = keys.filter((k) => s.openTabs.includes(k) && !s.pinnedTabs.includes(k));
  return normalise({ openTabs: s.openTabs.filter((k) => !gone.includes(k)), pinnedTabs: s.pinnedTabs, closedTabs: [...s.closedTabs.filter((k) => !gone.includes(k)), ...gone] });
}

export const closeOthers = (s: TabState, keep: string): TabState => closeKeys(s, s.openTabs.filter((k) => k !== keep));

export function reopenLast(s: TabState): { state: TabState; key?: string } {
  const key = s.closedTabs[s.closedTabs.length - 1];
  if (!key) return { state: s };
  return { key, state: normalise({ ...s, openTabs: [...s.openTabs, key], closedTabs: s.closedTabs.slice(0, -1) }) };
}

export function togglePin(s: TabState, key: string): TabState {
  const pinnedTabs = s.pinnedTabs.includes(key) ? s.pinnedTabs.filter((k) => k !== key) : [...s.pinnedTabs, key];
  return normalise({ ...s, pinnedTabs });
}

/** Moves a tab to where another one is. A tab cannot leave its pinned or unpinned group. */
export function moveTo(s: TabState, key: string, target: string): TabState {
  const from = s.openTabs.indexOf(key);
  const to = s.openTabs.indexOf(target);
  if (from < 0 || to < 0 || from === to || s.pinnedTabs.includes(key) !== s.pinnedTabs.includes(target)) return s;
  const openTabs = [...s.openTabs];
  openTabs.splice(from, 1);
  openTabs.splice(to, 0, key);
  return { ...s, openTabs };
}

export function moveBy(s: TabState, key: string, delta: -1 | 1): TabState {
  const target = s.openTabs[s.openTabs.indexOf(key) + delta];
  return target ? moveTo(s, key, target) : s;
}

export function tabKey(l: { name: string; params: string[] }): string {
  if (l.name === 'repo') return `repo/${l.params[0]}`;
  // "#/git/new" is a page of Git, not a working copy.
  if (l.name === 'git' && l.params[0] === 'new' && l.params.length === 1) return 'git';
  if (l.name === 'git' && l.params[0]) return `git/${l.params[0]}`;
  if (l.name === 'user' && l.params[0]) return `user/${l.params[0]}`;
  // An address that names no page shows "not found" in the Home tab rather than making a tab of it.
  return PAGES.some((p) => p.id === l.name) ? l.name : 'home';
}

export function tabHref(key: string): string {
  if (key.startsWith('repo/')) return `#/repo/${encodeURIComponent(key.slice(5))}/source`;
  if (key.startsWith('git/')) return `#/git/${encodeURIComponent(key.slice(4))}/changes`;
  if (key.startsWith('user/')) return `#/user/${encodeURIComponent(key.slice(5))}`;
  return `#/${key}`;
}

export function tabTitle(key: string): string {
  if (key.startsWith('repo/')) return key.slice(5).replace(/^rad:/, '').slice(0, 10) + '…';
  if (key.startsWith('git/')) return `Git: ${key.slice(4)}`;
  if (key.startsWith('user/')) return `${key.slice(5).replace(/^did:key:/, '').slice(0, 10)}…`;
  const p = PAGES.find((x) => x.id === key);
  return p ? (p.emojiOnly ?? t(p.key)) : key;
}

const current = () => tabKey({ name: location.hash.replace(/^#\/?/, '').split('/')[0] || 'home', params: location.hash.replace(/^#\/?/, '').split('/').slice(1).map(decodeURIComponent) });
const state = (): TabState => { const s = settings.get(); return { openTabs: s.openTabs, pinnedTabs: s.pinnedTabs, closedTabs: s.closedTabs }; };
const apply = (next: TabState) => settings.set(next);

/** Opens every page tab on first run; on update, only pages the strip has never offered. */
export function initTabs(): void {
  // A phone shows one page at a time, so nothing is opened beforehand.
  if (phone()) { settings.set({ openTabs: ['home'], pinnedTabs: [], closedTabs: [] }); return; }
  const s = settings.get();
  const all = PAGES.map((p) => p.id);
  const fresh = all.filter((id) => !s.everOffered.includes(id) && !s.closedTabs.includes(id));
  settings.set({ ...normalise({ ...state(), openTabs: [...s.openTabs, ...fresh] }), everOffered: [...new Set([...s.everOffered, ...all])] });
}

export function ensureTab(key: string): void {
  const s = state();
  if (!s.openTabs.includes(key)) apply(normalise({ ...s, openTabs: [...s.openTabs, key], closedTabs: s.closedTabs.filter((k) => k !== key) }));
}

/** After tabs close, move away if the page on screen was one of them. */
function leaveIfClosed(before: string[]): void {
  const now = current();
  const open = settings.get().openTabs;
  if (before.includes(now) && !open.includes(now)) {
    const next = open[Math.max(0, Math.min(before.indexOf(now), open.length) - 1)] ?? 'home';
    location.hash = tabHref(next);
  }
}

export function closeTab(key: string): void {
  const s = state();
  if (s.pinnedTabs.includes(key)) { toast(t('tabs.pinned.keep')); return; }
  if (settings.get().workspace.locked.includes(key)) { toast(t('dock.locked')); return; }
  apply(closeKeys(s, [key]));
  leaveIfClosed(s.openTabs);
  toast(drafts.has(key) ? t('draft.kept') : tf('tabs.closed', { name: tabTitle(key) }), { action: t('tabs.reopen'), onAction: reopenTab });
}

export function closeOtherTabs(key: string): void {
  const before = state().openTabs;
  const lockedTabs = settings.get().workspace.locked;
  apply(closeKeys(state(), before.filter((k) => k !== key && !lockedTabs.includes(k))));
  leaveIfClosed(before);
}

export function reopenTab(): void {
  const r = reopenLast(state());
  if (!r.key) { toast(t('tabs.nothingClosed')); return; }
  apply(r.state);
  location.hash = tabHref(r.key);
}

export const pinTab = (key: string): void => apply(togglePin(state(), key));

export function openEveryTab(): void {
  const s = state();
  apply(normalise({ ...s, openTabs: [...s.openTabs, ...PAGES.map((p) => p.id)], closedTabs: [] }));
}

export function tabMenu(key: string, beside?: (d: -1 | 1) => string | undefined): MenuItem[] {
  const s = state();
  const pinned = s.pinnedTabs.includes(key);
  const at = s.openTabs.indexOf(key);
  const moved = (from: TabState, d: -1 | 1) => (!beside ? moveBy(from, key, d) : beside(d) ? moveTo(from, key, beside(d)!) : from);
  const cannotMove = (d: -1 | 1) => (moved(s, d) === s ? t('tabs.edge') : undefined);
  return [
    { label: pinned ? t('tabs.unpin') : t('tabs.pin'), run: () => pinTab(key) },
    { label: t('tabs.moveLeft'), shortcut: 'Alt+Shift+Left', run: () => apply(moved(state(), -1)), disabled: cannotMove(-1) },
    { label: t('tabs.moveRight'), shortcut: 'Alt+Shift+Right', run: () => apply(moved(state(), 1)), disabled: cannotMove(1) },
    { label: t('tabs.close'), shortcut: shortcut('closeTab'), run: () => closeTab(key), disabled: pinned ? t('tabs.pinned.keep') : at < 0 ? t('tabs.edge') : undefined },
    { label: t('tabs.closeOthers'), run: () => closeOtherTabs(key), disabled: closeKeys(s, s.openTabs.filter((k) => k !== key && !settings.get().workspace.locked.includes(k))).openTabs.length === s.openTabs.length ? t('tabs.noOthers') : undefined },
    { label: t('tabs.reopen'), shortcut: shortcut('reopenTab'), run: reopenTab, disabled: s.closedTabs.length ? undefined : t('tabs.nothingClosed') },
    { label: t('action.openEveryTab'), run: openEveryTab },
  ];
}
