// An action blocked by another one on the same working copy can be queued instead of waited for.
import { redraw } from './redraw';

export interface Queued { id: string; dir: string; op: Record<string, unknown> & { op: string }; title: string; after: string; paused?: 'failed' | 'restart' }
const KEY = 'material-radicle.queue.v1';
type Runner = (op: Queued['op'], title: string) => Promise<boolean>;

const busy = new Map<string, string>();
let runner: Runner | null = null;
let list: Queued[] = load();

function load(): Queued[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    // Nothing kept from an earlier visit runs by itself.
    return Array.isArray(v) ? v.filter((q) => q?.op?.op && typeof q.dir === 'string').map((q) => ({ ...q, paused: q.paused ?? 'restart' })) : [];
  } catch { return []; }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* the queue still works for this visit */ }
  redraw();
}

export const queue = {
  setRunner(r: Runner) { runner = r; },
  all: () => list,
  busyWith: (dir: string) => busy.get(dir),
  find: (dir: string, title: string) => list.find((q) => q.dir === dir && q.title === title),
  add(dir: string, op: Queued['op'], title: string) {
    list = [...list, { id: `${Date.now()}-${list.length}`, dir, op, title, after: list.filter((q) => q.dir === dir).at(-1)?.title ?? busy.get(dir) ?? '' }];
    save();
  },
  remove(id: string) { list = list.filter((q) => q.id !== id); save(); },
  clear() { list = []; save(); },
  move(id: string, by: -1 | 1) {
    const i = list.findIndex((q) => q.id === id), j = i + by;
    if (i < 0 || j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    list = next;
    save();
  },
  /** Resume one paused action now, or as soon as its working copy is free. */
  resume(id: string) { list = list.map((q) => (q.id === id ? { ...q, paused: undefined } : q)); save(); void pump(); },
  /** Marks a working copy busy for the length of one action, then starts what waits for it. */
  async hold(dir: string, title: string, work: () => Promise<boolean>): Promise<boolean> {
    busy.set(dir, title);
    redraw();
    let ok = false;
    try { ok = await work(); return ok; } finally {
      busy.delete(dir);
      // A failed action stops what was waiting on it, until the person decides.
      if (!ok) list = list.map((q) => (q.dir === dir ? { ...q, paused: 'failed' } : q));
      save();
      void pump();
    }
  },
};

async function pump(): Promise<void> {
  const next = list.find((q) => !q.paused && !busy.has(q.dir));
  if (!next || !runner) return;
  list = list.filter((q) => q !== next);
  save();
  await queue.hold(next.dir, next.title, () => runner!(next.op, next.title));
}
