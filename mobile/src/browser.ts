// Answers the native calls in a plain browser: files and keys last until the page is closed.
import type { PhonePlugin } from './native.ts';

const b64 = (b: Uint8Array) => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); };
const un = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const join = (p: Uint8Array[]) => { const out = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of p) { out.set(x, at); at += x.length; } return out; };

export function browserPlugin(): PhonePlugin {
  const files = new Map<string, Uint8Array>(), open = new Map<string, Uint8Array[]>(), keys = new Map<string, { value: string; guarded: boolean }>();
  const saves = new Map<string, { name: string; parts: Uint8Array[] }>();
  let next = 1;
  const need = <T>(v: T | undefined): T => { if (v === undefined) throw new Error('No such file.'); return v; };
  return {
    storeList: async () => ({ files: [...files].map(([name, b]) => ({ name, size: b.length })) }),
    storeRead: async ({ name, offset, length }) => ({ data: b64(need(files.get(name)).subarray(offset, offset + length)) }),
    storeCreate: async ({ name }) => { open.set(name, []); },
    storeAppend: async ({ name, data }) => { need(open.get(name)).push(un(data)); },
    storeClose: async ({ name }) => { files.set(name, join(need(open.get(name)))); open.delete(name); },
    storeAbort: async ({ name }) => { open.delete(name); files.delete(name); },
    storeRename: async ({ from, to }) => { files.set(to, need(files.get(from))); files.delete(from); },
    storeRemove: async ({ name }) => { files.delete(name); },
    storeFree: async () => ({ free: 48e9 }),
    keySave: async ({ name, value, guarded }) => { keys.set(name, { value, guarded }); },
    keyState: async ({ name }) => ({ state: !keys.has(name) ? 'none' : keys.get(name)!.guarded ? 'guarded' : 'open' }),
    keyLoad: async ({ name }) => ({ value: keys.get(name)?.value ?? null }),
    keyRemove: async ({ name }) => { keys.delete(name); },
    keyReset: async () => { keys.clear(); },
    biometrics: async () => ({ available: true, kind: 'face' }),
    async http(o) {
      const r = await fetch(String(o.url), { method: String(o.method), headers: o.headers as Record<string, string>, body: o.bytes ? un(String(o.bytes)) : (o.body as string | undefined) });
      return { status: r.status, cookies: [], type: r.headers.get('content-type') ?? '', bytes: b64(new Uint8Array(await r.arrayBuffer())) };
    },
    saveStart: async ({ name }) => { const handle = String(next++); saves.set(handle, { name, parts: [] }); return { handle }; },
    saveAppend: async ({ handle, data }) => { need(saves.get(handle)).parts.push(un(data)); },
    saveFrom: async () => { throw new Error('This needs the phone app.'); },
    async saveEnd({ handle, whole }) {
      const s = need(saves.get(handle));
      saves.delete(handle);
      if (!whole) return { saved: false };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(s.parts as BlobPart[])); a.download = s.name; a.dataset.plain = ''; a.click();
      return { saved: true };
    },
    info: async () => ({ platform: 'web', version: '0.1.0', system: '', signed: true }),
    cover: async () => {}, leave: async () => {}, addListener: async () => ({}),
  };
}
