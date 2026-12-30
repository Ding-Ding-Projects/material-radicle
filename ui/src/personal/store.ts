// One small persisted record per personalisation feature. Each value is validated on the way in,
// so a damaged or hand-edited record falls back to its defaults instead of breaking the app.
import { own } from '../storage-key';

export interface Store<T> {
  get(): T;
  set(next: T): void;
  update(fn: (value: T) => T): void;
  reset(): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<T>(key: string, clean: (raw: unknown) => T): Store<T> {
  key = own(key);
  const listeners = new Set<() => void>();
  let cachedText: string | null | undefined;
  let cached: T;
  const read = (): T => {
    let text: string | null = null;
    try { text = localStorage.getItem(key); } catch { /* storage blocked: defaults */ }
    if (text === cachedText) return cached;
    let raw: unknown;
    try { raw = JSON.parse(text ?? 'null'); } catch { raw = null; }
    cachedText = text;
    cached = clean(raw);
    return cached;
  };
  const write = (next: T) => {
    const value = clean(next);
    const text = JSON.stringify(value);
    try { localStorage.setItem(key, text); cachedText = text; } catch { /* full: applies until closed */ }
    cached = value;
    for (const l of listeners) l();
  };
  // Another tab of this app changed the record: pick it up without a reload.
  if (typeof addEventListener === 'function') addEventListener('storage', (e) => { if ((e as StorageEvent).key === key) for (const l of listeners) l(); });
  return {
    get: read,
    set: write,
    update: (fn) => write(fn(read())),
    reset() {
      try { localStorage.removeItem(key); } catch { /* nothing to remove */ }
      cachedText = undefined;
      for (const l of listeners) l();
    },
    subscribe(l) { listeners.add(l); return () => listeners.delete(l); },
  };
}

export const obj = (v: unknown): Record<string, any> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : {});
export const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
export const text = (v: unknown, d = '', max = 200) => (typeof v === 'string' && v.length <= max ? v : d);
export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
