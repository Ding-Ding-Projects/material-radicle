// What was converted on this device: names, sizes and sums, with undo. Content is kept only when
// the person asks for it, and nothing leaves the device.
export interface Entry { at: number; tool: 'converter' | 'base64' | 'types'; what: string; name: string; before: number; after: number; kind: string; sha: string; content?: string }
interface Store { list: Entry[]; cut: number; keep: boolean }
export const RECORD_KEY = 'material-radicle.tools.v1';
const MAX = 200;
const KEEP_LIMIT = 20_000;

function read(): Store {
  try {
    const v = JSON.parse(localStorage.getItem(RECORD_KEY) ?? '{}');
    const list = Array.isArray(v.list) ? v.list.filter((e: Entry) => e && typeof e.name === 'string' && typeof e.at === 'number') : [];
    return { list, cut: Math.max(0, Math.min(list.length, Number(v.cut) || 0)), keep: v.keep === true };
  } catch { return { list: [], cut: 0, keep: false }; }
}
const write = (s: Store) => { try { localStorage.setItem(RECORD_KEY, JSON.stringify(s)); } catch { /* storage full: the work itself is unaffected */ } };

export const record = {
  /** Newest first. The first `cut` of them are undone. */
  read,
  add(e: Omit<Entry, 'at' | 'content'> & { content?: string }): void {
    const s = read();
    const entry: Entry = { ...e, at: Date.now() };
    if (!s.keep || (entry.content?.length ?? 0) > KEEP_LIMIT) delete entry.content;
    // A new step after undoing forgets the undone ones, as undo does everywhere.
    write({ ...s, list: [entry, ...s.list.slice(s.cut)].slice(0, MAX), cut: 0 });
  },
  undo(): void { const s = read(); write({ ...s, cut: Math.min(s.list.length, s.cut + 1) }); },
  redo(): void { const s = read(); write({ ...s, cut: Math.max(0, s.cut - 1) }); },
  setKeep(keep: boolean): void { const s = read(); write({ ...s, keep, list: keep ? s.list : s.list.map(({ content: _drop, ...e }) => e) }); },
  clear(): void { write({ list: [], cut: 0, keep: read().keep }); },
};
