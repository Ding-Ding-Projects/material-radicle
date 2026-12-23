// The local history of what the person changed in the app. Stays on this device; in the desktop
// app a copy is also committed to the Git history of the profile folder.
export interface HistoryEntry {
  id: string; at: number; kind: string; detail: string; label?: string;
  /** For a setting change: which one, and the value before and after, so it can be put back. */
  key?: string; before?: unknown; after?: unknown;
}
const KEY = 'material-radicle.history.v1';
export const MAX_HISTORY = 2000;
const listeners = new Set<() => void>();

function read(): HistoryEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((e) => e && typeof e.at === 'number' && typeof e.kind === 'string').map((e, i) => ({ ...e, id: typeof e.id === 'string' ? e.id : `${e.at}-${i}` })) : [];
  } catch {
    return [];
  }
}
function write(list: HistoryEntry[]): void {
  // A full disk must never fail the change the person asked for.
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX_HISTORY))); } catch { /* keep going */ }
  for (const l of listeners) l();
}

export const history = {
  add(kind: string, detail: string, extra: Pick<HistoryEntry, 'key' | 'before' | 'after'> = {}) {
    const at = Date.now();
    write([...read(), { id: `${at}-${Math.random().toString(36).slice(2, 8)}`, at, kind, detail: detail.slice(0, 500), ...extra }]);
  },
  all(): HistoryEntry[] { return read().reverse(); },
  setLabel(id: string, label: string) { write(read().map((e) => (e.id === id ? { ...e, label: label.slice(0, 80) || undefined } : e))); },
  /** Removes lines and gives them back, so the caller can offer Undo. */
  remove(ids: Set<string>): HistoryEntry[] {
    const list = read();
    write(list.filter((e) => !ids.has(e.id)));
    return list.filter((e) => ids.has(e.id));
  },
  putBack(entries: HistoryEntry[]) {
    const have = new Set(read().map((e) => e.id));
    write([...read(), ...entries.filter((e) => !have.has(e.id))].sort((a, b) => a.at - b.at));
  },
  clear() { write([]); },
  subscribe(l: () => void) { listeners.add(l); return () => listeners.delete(l); },
};
