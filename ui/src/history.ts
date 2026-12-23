// Append-only local history of every change the person makes in the app. Stays on this device.
export interface HistoryEntry { at: number; kind: string; detail: string }
const KEY = 'material-radicle.history.v1';
const MAX = 2000;

function read(): HistoryEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((e) => e && typeof e.at === 'number' && typeof e.kind === 'string') : [];
  } catch {
    return [];
  }
}

export const history = {
  add(kind: string, detail: string) {
    const list = read();
    list.push({ at: Date.now(), kind, detail: detail.slice(0, 500) });
    try { localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX))); } catch { /* full: keep going */ }
  },
  all(): HistoryEntry[] { return read().reverse(); },
  clear() { localStorage.removeItem(KEY); },
};
