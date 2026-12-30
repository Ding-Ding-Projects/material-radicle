// The one Storage of this phone: its state, the work it is doing, and when it closes by itself.
import { tp } from '../../ui/src/i18n';
import { jobs } from '../../ui/src/jobs';
import { redraw } from '../../ui/src/load';
import { derive, type Derive } from './storage/crypto.ts';
import { fromBlob } from './storage/disk.ts';
import { createStorage, type Item, type State, Stopped } from './storage/storage.ts';
import { disk, kept, native } from './native.ts';

/** Turning the password into a key takes a moment on purpose, so it is done beside the page. */
const beside: Derive = (password, salt, ops, mem) => new Promise((resolve, reject) => {
  let w: Worker;
  const here = () => derive(password, salt, ops, mem).then(resolve, reject);
  try { w = new Worker(new URL('./kdf.worker.ts', import.meta.url), { type: 'module' }); } catch { void here(); return; }
  w.onmessage = (e: MessageEvent<{ key?: Uint8Array; error?: string }>) => { w.terminate(); if (e.data.key) resolve(e.data.key); else reject(new Error(e.data.error)); };
  w.onerror = () => { w.terminate(); void here(); };
  w.postMessage({ password, salt, ops, mem });
});

export const storage = createStorage(disk, kept('storage', () => ({ title: tp('Open Storage', '開儲存'), cancel: tp('Use the password', '用密碼') })), beside);

export interface Adding { name: string; index: number; of: number; done: number; size: number }
const GUARD = 'mr.phone.guard', COPIED = 'mr.phone.copied', AWAY = 30_000;
export const vault = {
  state: 'locked' as State,
  started: false,
  problem: '',
  items: [] as Item[],
  unreadable: [] as string[],
  adding: null as Adding | null,
  waiting: 0,
  free: 0,
  face: { available: false, kind: 'touch' as 'face' | 'touch' },
  get guarded() { return localStorage.getItem(GUARD) === 'on'; },
  /** When a backup copy was last made, and of how many files. */
  get copied(): { at: number; files: number } | null { try { return JSON.parse(localStorage.getItem(COPIED) ?? 'null'); } catch { return null; } },
};

async function read(): Promise<void> {
  if (vault.state === 'open') {
    vault.items = await storage.list();
    vault.unreadable = storage.unreadable();
    vault.free = await disk.free().catch(() => 0);
  } else { vault.items = []; vault.unreadable = []; }
  void native.cover({ on: vault.state === 'open' });
  redraw();
}
const settle = async (s: State) => { vault.state = s; await read(); };

let starting: Promise<void> | null = null;
/** Looks at what is on the phone. With no lock by face or fingerprint, Storage opens by itself. */
export function begin(): Promise<void> {
  return (starting ??= (async () => {
    try {
      vault.face = await native.biometrics().catch(() => vault.face);
      const s = await storage.start();
      vault.state = s;
      if (s === 'locked' && !vault.guarded) vault.state = await storage.resume();
      if (s === 'none') { localStorage.removeItem(GUARD); localStorage.removeItem(COPIED); }
    } catch (e) { vault.problem = String((e as Error)?.message ?? e); starting = null; }
    vault.started = true;
    await read();
  })());
}

export async function openWithFace(): Promise<boolean> { await settle(await storage.resume()); return vault.state === 'open'; }
export async function openWith(password: string): Promise<void> { await storage.unlock(password, vault.guarded); await settle('open'); }
export async function make(password: string): Promise<void> { await storage.create(password); await settle('open'); }
export async function lockNow(): Promise<void> { stopAdding(); await storage.lock(); await settle('locked'); location.hash = '#/my-storage'; }
export async function setGuard(on: boolean): Promise<void> { await storage.guard(on); if (on) localStorage.setItem(GUARD, 'on'); else localStorage.removeItem(GUARD); redraw(); }
export const newPassword = (now: string, next: string): Promise<void> => storage.changePassword(now, next);
export async function destroy(): Promise<void> { stopAdding(); await storage.destroy(); localStorage.removeItem(GUARD); localStorage.removeItem(COPIED); await settle('none'); }
export function copyMade(files: number): void { localStorage.setItem(COPIED, JSON.stringify({ at: Date.now(), files })); redraw(); }
export async function change(id: string, to: { name?: string; folder?: string }): Promise<void> { await storage.edit(id, to); await read(); }
export async function remove(id: string): Promise<void> { await storage.remove(id); await read(); }
/** After files were brought back, or after anything else that changed Storage underneath. */
export async function again(): Promise<void> { await settle(storage.state()); }

/** A small picture for the list, kept inside the encrypted name of the file. */
async function thumb(f: File): Promise<string | undefined> {
  if (!/^image\//.test(f.type) || f.size > 40e6) return undefined;
  try {
    const b = await createImageBitmap(f, { resizeWidth: 144, resizeQuality: 'medium' });
    const side = Math.min(b.width, b.height), c = document.createElement('canvas');
    c.width = c.height = 96;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, 96, 96);
    g.drawImage(b, (b.width - side) / 2, (b.height - side) / 2, side, side, 0, 0, 96, 96);
    b.close();
    return c.toDataURL('image/jpeg', .7);
  } catch { return undefined; }
}

let stop: AbortController | null = null;
let line: Promise<unknown> = Promise.resolve();
export function stopAdding(): void { stop?.abort(); }

/** Adds files one after another. More can be handed over while it runs; the rest of the app stays free. */
export function add(files: File[], folder = ''): Promise<{ added: number; problem?: string }> {
  vault.waiting += files.length;
  const work = line.then(async () => {
    const mine = (stop = new AbortController());
    const job = jobs.start('Storage', 'storage-add', [`Encrypting ${files.length} file${files.length === 1 ? '' : 's'} on this phone`]);
    let added = 0;
    try {
      for (const [i, f] of files.entries()) {
        if (mine.signal.aborted) throw new Stopped();
        vault.adding = { name: f.name, index: i + 1, of: files.length, done: 0, size: f.size };
        redraw();
        let shown = 0;
        await storage.add(fromBlob(f), { name: f.name || 'file', type: f.type, folder, picture: await thumb(f), changed: f.lastModified }, (p) => {
          vault.adding!.done = p.done;
          if (Date.now() - shown > 200) { shown = Date.now(); redraw(); }
        }, mine.signal);
        added++; vault.waiting--;
        jobs.step(job, `${added} of ${files.length} finished`);
        await read();
      }
      jobs.finish(job);
      return { added };
    } catch (e) {
      vault.waiting -= files.length - added;
      const stopped = e instanceof Stopped;
      jobs.fail(job, stopped ? 'Stopped' : String((e as Error)?.message ?? e));
      return { added, problem: stopped ? '' : String((e as Error)?.message ?? e) };
    } finally { vault.adding = null; await read(); }
  });
  line = work.catch(() => {});
  return work;
}

// With the lock by face or fingerprint on, Storage closes when the app was left for half a minute.
let left = 0;
let picking = 0;
/** A file chooser also leaves the app; Storage waits for it. */
export async function whilePicking<T>(work: () => Promise<T>): Promise<T> { picking++; try { return await work(); } finally { picking--; } }
export function watchAway(): void {
  void native.addListener('away', () => { left = Date.now(); });
  void native.addListener('back', () => {
    const long = left && Date.now() - left > AWAY;
    left = 0;
    if (!long || !vault.guarded || vault.state !== 'open' || picking || vault.adding) return;
    storage.rest();
    void settle('locked');
  });
}
