// Where secrets live. In the desktop app the operating system encrypts them. In a browser they are
// encrypted with a key the page can use but cannot read, kept in IndexedDB. The two are not equally
// strong, and `vaultKind` lets every screen say which one it is.
import { own } from '../storage-key';
export type VaultKind = 'os' | 'browser' | 'none';
export interface Vault { kind: VaultKind; put(id: string, secret: string): Promise<boolean>; get(id: string): Promise<string | null>; remove(id: string): Promise<void> }

const PREFIX = own('material-radicle.secret.');
const native = () => (globalThis as any).window?.materialRadicle?.vault;

// A failed request reads as "not stored" or "not there", so no screen is left hanging.
const osVault = (api: any): Vault => ({ kind: 'os', put: async (id, s) => { try { return await api.put(id, s); } catch { return false; } }, get: async (id) => { try { return await api.get(id); } catch { return null; } }, remove: async (id) => { try { await api.remove(id); } catch { /* nothing to remove */ } } });
let osUsable = true;
/** Asks the desktop app once whether the operating system can really encrypt. */
export async function checkVault(): Promise<void> {
  const api = native();
  if (api?.available) osUsable = (await api.available().catch(() => false)) === true;
}

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('material-radicle-vault', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('keys');
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}
const request = <T>(r: IDBRequest<T>) => new Promise<T>((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

async function browserKey(): Promise<CryptoKey> {
  const db = await database();
  const found = await request<CryptoKey | undefined>(db.transaction('keys').objectStore('keys').get('key'));
  if (found) return found;
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  // `add` keeps the first key when two tabs race.
  try { await request(db.transaction('keys', 'readwrite').objectStore('keys').add(key, 'key')); return key; }
  catch { return request<CryptoKey>(db.transaction('keys').objectStore('keys').get('key')); }
}

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

const browserVault: Vault = {
  kind: 'browser',
  async put(id, secret) {
    try {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await browserKey(), new TextEncoder().encode(secret)));
      localStorage.setItem(PREFIX + id, `${b64(iv)}.${b64(data)}`);
      return true;
    } catch { return false; }
  },
  async get(id) {
    try {
      const [iv, data] = (localStorage.getItem(PREFIX + id) ?? '').split('.');
      if (!data) return null;
      return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await browserKey(), unb64(data)));
    } catch { return null; }
  },
  async remove(id) { localStorage.removeItem(PREFIX + id); },
};
const noVault: Vault = { kind: 'none', put: async () => false, get: async () => null, remove: async () => {} };

let override: Vault | null = null;
export const setVault = (v: Vault | null) => { override = v; };
export function vault(): Vault {
  if (override) return override;
  if (native()) return osUsable ? osVault(native()) : noVault;
  return typeof indexedDB !== 'undefined' && globalThis.crypto?.subtle ? browserVault : noVault;
}
export const vaultKind = () => vault().kind;
