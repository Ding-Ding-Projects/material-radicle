// What the host says about Sync from GitHub, asked again every few seconds while a sync runs.
// The page, its settings in Settings and the command palette all read this one copy.
import { askBridge, runBridge } from '../../bridge';
import { redraw } from '../../load';
import { createStore } from '../../personal/store';
import { cleanRules, GhRepo, Manual, Rule } from './rules';
import './demo';

export type ItemState = 'waiting' | 'running' | 'done' | 'failed' | 'needs-split' | 'needs-approval' | 'skipped' | 'empty';
export interface QueueStep { name: 'fetch' | 'init' | 'push' | 'share'; state: 'pending' | 'started' | 'done' | 'failed'; note?: string; at?: number }
export interface QueueItem { id: string; fullName: string; private: boolean; bytes: number; state: ItemState; rid: string; error: string; steps: QueueStep[] }
export interface Notice { kind: 'resumed' | 'damaged' | 'no-rad'; at: number; repo?: string; step?: string; done?: number; total?: number }
export interface SyncState {
  accounts: { login: string; api: string; addedAt: number }[];
  settings: { syncPrivate: boolean; askPrivate: boolean; allow: string[]; releasesDisk?: string };
  approved: string[]; synced: Record<string, { rid: string; at: number; private: boolean }>;
  repos: GhRepo[]; refreshedAt: number; refreshError: string; limit: number; running: boolean;
  queue: { items: QueueItem[]; paused: boolean; stopAfter: boolean; startedAt: number; savedAt: number; notice: Notice | null; log: { at: number; text: string }[] };
}

let current: SyncState | null = null;
let error = '';
let asking = false;
let timer: ReturnType<typeof setTimeout> | undefined;

export const syncState = (): SyncState | null => current;
export const syncError = (): string => error;
export const busy = (s: SyncState | null = current): boolean => !!s && s.queue.items.some((i) => i.state === 'running' || i.state === 'waiting') && !s.queue.paused;

/** Asks the host again. While a sync runs it keeps asking every 2 seconds. */
export async function refreshSync(): Promise<void> {
  if (asking) return;
  asking = true;
  try {
    const r = await askBridge({ op: 'gh-sync-state' });
    if (r.ok) { current = JSON.parse(r.output) as SyncState; error = ''; } else error = r.error ?? '';
  } catch (e) { error = e instanceof Error ? e.message : String(e); }
  finally { asking = false; }
  clearTimeout(timer);
  if (busy() && typeof document !== 'undefined' && !document.hidden) timer = setTimeout(() => { void refreshSync().then(redraw); }, 2000);
  redraw();
}

/** Runs one change on the host and keeps its answer. Returns the error, or ''. */
export async function change(op: { op: `gh-sync-${string}`; [k: string]: unknown }): Promise<string> {
  const r = await runBridge(op);
  if (!r.ok) return r.error || 'The host did not answer.';
  try { const v = JSON.parse(r.output); if (v && Array.isArray(v.repos)) current = v as SyncState; } catch { /* answer without a state */ }
  await refreshSync();
  return '';
}

/** The owner's rules and ticks, kept on this device. */
export const picks = createStore<{ rules: Rule[]; manual: Manual }>('material-radicle.github-sync.v1', (raw) => {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const manual: Manual = {};
  if (o.manual && typeof o.manual === 'object') for (const [k, v] of Object.entries(o.manual).slice(0, 20_000)) if (typeof v === 'boolean') manual[k.slice(0, 300)] = v;
  return { rules: cleanRules(o.rules), manual };
});
