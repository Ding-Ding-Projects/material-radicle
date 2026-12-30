// Which tabs are open, pinned and recently closed, as pure functions. Pinned tabs always sit first.
// It knows no pages, so the deploy app's tabs use it without the main app's list of them.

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
