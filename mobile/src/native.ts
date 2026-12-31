// The page's side of the native part (PhonePlugin.java, PhonePlugin.swift). In a browser, where
// there is no native part, the same calls are answered by browser.ts, for work on the design.
import { Capacitor, registerPlugin } from '@capacitor/core';
import type { Disk, KeyStore, Writer } from './storage/disk.ts';
import { browserPlugin } from './browser.ts';

type Ask = Record<string, unknown>;
export interface Answered { status: number; cookies: string[]; type: string; bytes: string }
export interface PhonePlugin {
  storeList(): Promise<{ files: { name: string; size: number }[] }>;
  storeRead(o: { name: string; offset: number; length: number }): Promise<{ data: string }>;
  storeCreate(o: { name: string }): Promise<void>;
  storeAppend(o: { name: string; data: string }): Promise<void>;
  storeClose(o: { name: string }): Promise<void>;
  storeAbort(o: { name: string }): Promise<void>;
  storeRename(o: { from: string; to: string }): Promise<void>;
  storeRemove(o: { name: string }): Promise<void>;
  storeFree(): Promise<{ free: number }>;
  keySave(o: { name: string; value: string; guarded: boolean }): Promise<void>;
  keyState(o: { name: string }): Promise<{ state: 'none' | 'open' | 'guarded' }>;
  keyLoad(o: { name: string; title?: string; cancel?: string }): Promise<{ value: string | null }>;
  keyRemove(o: { name: string }): Promise<void>;
  /** Forgets every key. On an iPhone they outlive the app, so a fresh install starts with this. */
  keyReset(): Promise<void>;
  biometrics(): Promise<{ available: boolean; kind: 'face' | 'touch' }>;
  http(o: Ask): Promise<Answered>;
  saveStart(o: { name: string; type?: string }): Promise<{ handle: string | null }>;
  saveAppend(o: { handle: string; data: string }): Promise<void>;
  saveFrom(o: Ask): Promise<void>;
  saveEnd(o: { handle: string; whole: boolean }): Promise<{ saved: boolean }>;
  info(): Promise<{ platform: 'android' | 'ios' | 'web'; version: string; system: string; signed: boolean }>;
  cover(o: { on: boolean }): Promise<void>;
  leave(): Promise<void>;
  addListener(event: 'away' | 'back', fn: () => void): Promise<unknown>;
}

export const native: PhonePlugin = Capacitor.isNativePlatform() ? registerPlugin<PhonePlugin>('Phone') : browserPlugin();

/** Bytes cross to the native part as base64. In steps, because one call takes only so many arguments. */
export function toB64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(s: string): Uint8Array<ArrayBuffer> {
  const t = atob(s), out = new Uint8Array(t.length);
  for (let i = 0; i < t.length; i++) out[i] = t.charCodeAt(i);
  return out;
}

/**
 * Lets the page prepare the next piece while the phone still writes the ones before. The native part
 * takes calls in order, so the pieces stay in order; a failed one is reported by the next step.
 */
function ahead(most = 3) {
  const waiting: Promise<void>[] = [];
  let bad: unknown, failed = false;
  const take = async () => { await waiting.shift(); if (failed) throw bad; };
  return {
    async add(p: Promise<void>): Promise<void> { waiting.push(p.catch((e) => { if (!failed) { failed = true; bad = e; } })); while (waiting.length > most) await take(); if (failed) throw bad; },
    async end(): Promise<void> { while (waiting.length) await take(); if (failed) throw bad; },
  };
}

export const disk: Disk = {
  list: async () => (await native.storeList()).files,
  read: async (name, offset, length) => fromB64((await native.storeRead({ name, offset, length })).data),
  async create(name): Promise<Writer> {
    await native.storeCreate({ name });
    const line = ahead();
    return {
      append: (data) => line.add(native.storeAppend({ name, data: toB64(data) })),
      close: async () => { await line.end(); await native.storeClose({ name }); },
      abort: async () => { await line.end().catch(() => {}); await native.storeAbort({ name }); },
    };
  },
  rename: (from, to) => native.storeRename({ from, to }),
  remove: (name) => native.storeRemove({ name }),
  free: async () => (await native.storeFree()).free,
};

/** One value in the phone's key store. `ask` words the question for the face or fingerprint. */
export const kept = (name: string, ask: () => { title: string; cancel: string } = () => ({ title: '', cancel: '' })): KeyStore => ({
  save: (value, guarded) => native.keySave({ name, value, guarded }),
  load: async () => (await native.keyLoad({ name, ...ask() })).value,
  remove: () => native.keyRemove({ name }),
  state: async () => (await native.keyState({ name })).state,
});

/** `fetch` for a host: made by the phone, so it reaches any address and carries no cookies of its own. */
export async function hostFetch(url: string, o: { method?: string; headers?: Record<string, string>; body?: string | Uint8Array; timeout?: number; signal?: AbortSignal } = {}) {
  const late = new Promise<never>((_, no) => o.signal?.addEventListener('abort', () => no(o.signal!.reason), { once: true }));
  const asked = native.http({
    url, method: o.method ?? 'GET', headers: o.headers ?? {}, timeout: o.timeout ?? 6 * 60_000,
    ...(o.body instanceof Uint8Array ? { bytes: toB64(o.body) } : o.body !== undefined ? { body: o.body } : {}),
  }).catch((e: Error & { code?: string }) => { throw Object.assign(new Error(e.message), { name: e.code === 'TIMEOUT' ? 'TimeoutError' : 'Error' }); });
  late.catch(() => {});
  const { bytes, ...r } = await Promise.race([asked, late]);
  const data = fromB64(bytes);
  const text = async () => new TextDecoder().decode(data);
  if (r.status >= 300 && r.status < 400) throw new Error('It sent this phone on to another address, which is not allowed.');
  return { status: r.status, ok: r.status >= 200 && r.status < 300, headers: { getSetCookie: () => r.cookies, get: (k: string) => (k.toLowerCase() === 'content-type' ? r.type : null) }, text, json: async () => JSON.parse(await text()) };
}

/** Puts a file where the person chooses. Returns false when they changed their mind. */
export async function saveFile(name: string, type: string, pieces: AsyncIterable<Uint8Array> | Iterable<Uint8Array>): Promise<boolean> {
  const { handle } = await native.saveStart({ name, type });
  if (!handle) return false;
  const line = ahead();
  try { for await (const p of pieces) await line.add(native.saveAppend({ handle, data: toB64(p) })); await line.end(); }
  catch (e) { await native.saveEnd({ handle, whole: false }).catch(() => {}); throw e; }
  return (await native.saveEnd({ handle, whole: true })).saved;
}
export async function* blobPieces(b: Blob): AsyncGenerator<Uint8Array> {
  for (let at = 0; at < b.size; at += 1 << 20) yield new Uint8Array(await b.slice(at, at + (1 << 20)).arrayBuffer());
}
