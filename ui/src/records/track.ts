// Writes one history line for every setting the person changes, with the value before and after.
import { settings, Settings } from '../settings';
import { history, HistoryEntry } from '../history';

// Window bookkeeping, not choices.
const SKIP = new Set(['version', 'openTabs', 'pinnedTabs', 'closedTabs', 'everOffered', 'recentCommands', 'lastCleanReminder', 'tidySince', 'tourStep', 'setupStep', 'onboarded', 'tourDone', 'locks', 'schoolMode', 'workspace']);

/** A name or password typed inside an address is never written to the history. */
export const redact = (v: unknown): unknown => (typeof v === 'string' ? v.replace(/(\/\/)[^/@\s]+@/, '$1***@') : v);

let restoring = false;
let started = false;
export function trackSettings(): void {
  if (started) return;
  started = true;
  // The desktop app also commits a copy of the history in its profile folder.
  const keep = (globalThis as any).materialRadicle?.records;
  if (keep) {
    let wait: ReturnType<typeof setTimeout> | undefined;
    history.subscribe(() => { clearTimeout(wait); wait = setTimeout(() => void keep.history(history.all()), 2000); });
  }
  let last: Settings = structuredClone(settings.get());
  settings.subscribe((next, changed) => {
    for (const key of changed) {
      if (SKIP.has(key)) continue;
      history.add(restoring ? 'restore' : 'setting', key, { key, before: redact(last[key]), after: redact(next[key]) });
    }
    last = structuredClone(next);
  });
}

export const canRestore = (e: HistoryEntry): boolean => !!e.key && e.key in settings.get() && !SKIP.has(e.key) && !String(e.before).includes('***');

/** Puts the old value back. This is itself a new history line, so it can be undone too. */
export function restore(e: HistoryEntry): boolean {
  if (!canRestore(e)) return false;
  restoring = true;
  try { settings.set({ [e.key!]: e.before } as Partial<Settings>); } finally { restoring = false; }
  return true;
}
