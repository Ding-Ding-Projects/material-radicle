// The local history of what the person changed in the app. Stays on this device; in the desktop
// app a copy is also committed to the Git history of the profile folder.
import { own } from './storage-key';
export interface HistoryEntry {
  id: string; at: number; kind: string; detail: string; label?: string;
  /** For a setting change: which one, and the value before and after, so it can be put back. */
  key?: string; before?: unknown; after?: unknown;
}
const KEY = own('material-radicle.history.v1');
export const MAX_HISTORY = 2000;
const listeners = new Set<() => void>();
// Sliders, pickers and text boxes report every step. Steps this close together are one change.
const CONTINUOUS = new Set(['seedColor', 'fontScale', 'funnyEn', 'funnyYue', 'narrationRate', 'narrationPitch', 'motionSpeed', 'displayName', 'schoolModeName', 'apiBase']);
const SAME_CHANGE_MS = 2000;
let tracked = false;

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
    const list = read();
    if (extra.key) {
      tracked = true;
      queueMicrotask(() => { tracked = false; });
      const last = list[list.length - 1];
      if (kind === 'setting' && CONTINUOUS.has(extra.key) && last?.kind === kind && last.key === extra.key && !last.label && at - last.at < SAME_CHANGE_MS) {
        list[list.length - 1] = { ...last, at, after: extra.after };
        return write(list);
      }
    }
    write([...list, { id: `${at}-${Math.random().toString(36).slice(2, 8)}`, at, kind, detail: detail.slice(0, 500), ...extra }]);
  },
  /** True straight after a tracked setting change, so the caller does not write a second line for it. */
  justTracked(): boolean { return tracked; },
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
