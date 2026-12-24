// Newer Node versions define their own `localStorage` global, which is undefined unless a file is
// given and hides the one jsdom provides. The tests then use a plain in-memory store.
class MemoryStorage {
  private map = new Map<string, string>();
  get length() { return this.map.size; }
  clear() { this.map.clear(); }
  getItem(k: string) { return this.map.get(String(k)) ?? null; }
  setItem(k: string, v: string) { this.map.set(String(k), String(v)); }
  removeItem(k: string) { this.map.delete(String(k)); }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
}
if (!globalThis.localStorage) Object.defineProperty(globalThis, 'localStorage', { value: new MemoryStorage(), configurable: true });
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;

// No test may reach the internet: a real release or a slow server would change its answer.
// A test that needs an answer puts its own fetch in place.
globalThis.fetch = async () => { throw new TypeError('Tests have no network.'); };
