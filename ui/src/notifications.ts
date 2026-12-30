// The notification centre: what finished, what failed and what changed in watched repositories.
// Kept on this device only.
import { own } from './storage-key';
import { jobs, Job } from './jobs';

export type NoticeSource = 'action' | 'fetch' | 'watch' | 'reminder';
export interface Notice { id: string; at: number; source: NoticeSource; tone: 'info' | 'error'; title: string; detail?: string; href: string; read: boolean }
export type NoticeFilter = 'all' | 'unread' | 'problems' | 'watched';

const KEY = own('material-radicle.notifications.v1');
const MAX = 200;
const REPEAT_MS = 60_000;
const listeners = new Set<() => void>();

function read(): Notice[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((n) => n && typeof n.id === 'string' && typeof n.title === 'string' && typeof n.at === 'number' && typeof n.href === 'string' && n.href.startsWith('#/')) : [];
  } catch {
    return [];
  }
}

function write(list: Notice[]): void {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch { /* storage full: keep going */ }
  for (const l of listeners) l();
}

export function filterNotices(list: Notice[], filter: NoticeFilter): Notice[] {
  if (filter === 'unread') return list.filter((n) => !n.read);
  if (filter === 'problems') return list.filter((n) => n.tone === 'error');
  if (filter === 'watched') return list.filter((n) => n.source === 'watch');
  return list;
}

/** What a finished job is worth telling: every host action, and any fetch that failed. */
export function noticeFromJob(j: Job): Omit<Notice, 'id' | 'read' | 'at'> | null {
  if (j.kind === 'Action' && j.state === 'done') return { source: 'action', tone: 'info', title: `${j.title} finished`, href: '#/activity' };
  if (j.kind === 'Action' && j.state === 'failed') return { source: 'action', tone: 'error', title: `${j.title} failed`, detail: j.error, href: '#/activity' };
  if (j.kind === 'Fetch' && j.state === 'failed') return { source: 'fetch', tone: 'error', title: `Could not load ${j.title}`, detail: j.error, href: '#/activity' };
  return null;
}

export const notifications = {
  all: read,
  unread(): number { return read().filter((n) => !n.read).length; },
  add(n: Omit<Notice, 'id' | 'read' | 'at'>, at = Date.now()): void {
    const list = read();
    // The same message again within a minute is one event, not many.
    if (list.some((x) => x.title === n.title && x.tone === n.tone && at - x.at < REPEAT_MS)) return;
    list.unshift({ ...n, detail: n.detail?.slice(0, 500), id: `${at}-${Math.random().toString(36).slice(2, 8)}`, at, read: false });
    write(list);
  },
  markRead(id: string): void { write(read().map((n) => (n.id === id ? { ...n, read: true } : n))); },
  markAllRead(): void { write(read().map((n) => ({ ...n, read: true }))); },
  remove(id: string): void { write(read().filter((n) => n.id !== id)); },
  clear(): void { write([]); },
  putBack(items: Notice[]): void {
    const have = new Set(read().map((n) => n.id));
    write([...read(), ...items.filter((n) => !have.has(n.id))].sort((a, b) => b.at - a.at));
  },
  subscribe(l: () => void): () => void { listeners.add(l); return () => listeners.delete(l); },
};

let feeding = false;
export function feedFromJobs(): void {
  if (feeding) return;
  feeding = true;
  const done = new Set<number>();
  jobs.subscribe(() => {
    for (const j of jobs.all()) {
      if (done.has(j.id) || (j.state !== 'done' && j.state !== 'failed')) continue;
      done.add(j.id);
      const n = noticeFromJob(j);
      if (n) notifications.add(n);
    }
  });
}
