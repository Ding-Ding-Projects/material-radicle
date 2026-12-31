// Storage: personal files on this phone, encrypted with one password. Nothing here talks to a
// network, a host or Radicle.
//
// On the disk: `vault.key` and its copy hold the random key, sealed with the password. Each file is
// `<id>.data` (its contents) and `<id>.meta` (its name). A file counts only once its .meta is in
// place, which happens last and in one step, so an app that stops half way leaves the old state.
import { b64, bytes, Damaged, type Derive, derive, fits, forget, KDF, type KeyFile, type Keys, keysFrom, newId, opener, openKey, openMeta, OVERHEAD, parseKeyFile, PIECE, ready, sealedSize, sealer, sealKey, sealMeta, sodium, STREAM_HEAD, unb64, WrongPassword } from './crypto.ts';
import type { Disk, KeyStore, Source, Writer } from './disk.ts';

export { Damaged, WrongPassword };
export interface Item { id: string; name: string; type: string; folder: string; size: number; added: number; changed: number; picture?: string }
export type State = 'none' | 'locked' | 'open' | 'broken';
export interface Progress { done: number; of: number }
export interface CopyInfo { files: number; bytes: number }
type Meta = Omit<Item, 'id'>;

const KEY = 'vault.key', COPY = 'vault.key.copy';
const MAGIC = 'MRSTORE1';
const part = (name: string) => `${name}.part`;
const u32 = (n: number) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n); return b; };
const u64 = (n: number) => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(n)); return b; };
const join = (...p: Uint8Array[]) => { const out = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of p) { out.set(x, at); at += x.length; } return out; };
export class Stopped extends Error { constructor() { super('Stopped.'); } }
export class NoRoom extends Error { constructor() { super('There is not enough free space on this phone.'); } }

export function createStorage(disk: Disk, store: KeyStore, how: Derive = derive, kdf = KDF) {
  let keyFile: KeyFile | null = null;
  let keys: Keys | null = null;
  let broken = false;
  let items: Map<string, Item> | null = null;
  let unreadable: string[] = [];
  let copying = 0; // backup copies being made: files deleted meanwhile leave the disk afterwards
  const later = new Set<string>();

  /** Locking wipes the keys at once, so work that is still running stops instead of sealing with wiped ones. */
  const still = (k: Keys): Keys => { if (keys !== k) throw new Stopped(); return k; };
  const need = (): Keys => { if (!keys) throw new Error('Storage is locked.'); return keys; };

  async function writeWhole(name: string, data: Uint8Array): Promise<void> {
    const w = await disk.create(part(name));
    try { await w.append(data); await w.close(); } catch (e) { await w.abort().catch(() => {}); throw e; }
    await disk.rename(part(name), name);
  }
  async function readWhole(name: string, sizes: Map<string, number>): Promise<Uint8Array | null> {
    const size = sizes.get(name);
    return size === undefined ? null : disk.read(name, 0, size);
  }
  const sizes = async () => new Map((await disk.list()).map((f) => [f.name, f.size]));

  /** Reads the key file, mends its copy, and clears what an interrupted save left behind. */
  async function start(): Promise<State> {
    await ready();
    const have = await sizes();
    const main = await readWhole(KEY, have), spare = await readWhole(COPY, have);
    const a = parseKeyFile(main), b = parseKeyFile(spare);
    keyFile = a ?? b;
    broken = !keyFile && (!!main || !!spare || [...have.keys()].some((n) => n.endsWith('.meta')));
    if (keyFile) {
      const text = bytes(JSON.stringify(keyFile));
      if (!a) await writeWhole(KEY, text);
      if (!b || b.check !== keyFile.check) await writeWhole(COPY, text);
    } else if (!broken) await store.remove(); // on iPhone the key store outlives a deleted app
    for (const name of have.keys()) {
      const id = /^([0-9a-f]{32})\.data$/.exec(name)?.[1];
      if (name.endsWith('.part') || (id && !broken && !have.has(`${id}.meta`))) await disk.remove(name);
    }
    return state();
  }
  const state = (): State => (keys ? 'open' : broken ? 'broken' : keyFile ? 'locked' : 'none');

  function use(master: Uint8Array): void { keys = keysFrom(master); items = null; }

  /** Opens with the key this phone kept, so the password is typed only once. */
  async function resume(): Promise<State> {
    if (keys || !keyFile) return state();
    const kept = await store.load();
    if (!kept) return state();
    let master: Uint8Array;
    try { master = unb64(kept); } catch { return state(); }
    if (fits(keyFile, master)) use(master);
    return state();
  }

  async function create(password: string): Promise<void> {
    if (keyFile || broken) throw new Error('There is already a Storage on this phone.');
    const master = sodium.randombytes_buf(32);
    const file = await sealKey(master, password, newId(), how, kdf);
    const text = bytes(JSON.stringify(file));
    await writeWhole(KEY, text);
    await writeWhole(COPY, text);
    keyFile = file;
    use(master);
    await store.save(b64(master), false);
  }

  async function unlock(password: string, guarded = false): Promise<void> {
    if (!keyFile) throw new Damaged('The key of this Storage cannot be read.');
    const master = await openKey(keyFile, password, how);
    use(master);
    await store.save(b64(master), guarded);
  }

  /** Locks at once and takes the key out of the phone's key store. The next opening needs the password. */
  async function lock(): Promise<void> { rest(); await store.remove(); }
  /** Takes the key out of memory but leaves it with the phone, behind the face or fingerprint. */
  function rest(): void { const k = keys; keys = null; if (k) forget(k); items = null; unreadable = []; }

  async function guard(on: boolean): Promise<void> { await store.save(b64(need().master), on); }

  async function changePassword(now: string, next: string): Promise<void> {
    const master = await openKey(keyFile!, now, how);
    const file = await sealKey(master, next, keyFile!.id, how, kdf);
    const text = bytes(JSON.stringify(file));
    await writeWhole(KEY, text); // from here the new password counts; start() mends the copy if the app stops now
    keyFile = file;
    await writeWhole(COPY, text);
    master.fill(0);
  }

  async function list(): Promise<Item[]> {
    const k = need();
    if (!items) {
      const found = new Map<string, Item>(), bad: string[] = [];
      const have = await sizes();
      for (const [name, size] of have) {
        const id = /^([0-9a-f]{32})\.meta$/.exec(name)?.[1];
        if (!id) continue;
        try {
          const m = openMeta<Meta>(await disk.read(name, 0, size), id, k);
          if (have.get(`${id}.data`) !== sealedSize(m.size)) throw new Damaged('cut off');
          found.set(id, { ...m, id });
        } catch { bad.push(id); }
      }
      if (keys !== k) throw new Error('Storage is locked.');
      items = found; unreadable = bad;
    }
    return [...items.values()];
  }

  /** Encrypts one file into Storage. Until the last step nothing of it is listed. */
  async function add(from: Source, about: { name: string; type?: string; folder?: string; picture?: string; changed?: number }, on?: (p: Progress) => void, signal?: AbortSignal): Promise<Item> {
    const k = need();
    await list();
    if ((await disk.free()) < sealedSize(from.size) + 4 * PIECE) throw new NoRoom();
    const id = newId();
    const w = await disk.create(part(`${id}.data`));
    try {
      await seal(from, id, k, w, on, signal);
      await w.close();
    } catch (e) { await w.abort().catch(() => {}); throw e; }
    await disk.rename(part(`${id}.data`), `${id}.data`);
    const meta: Meta = { name: about.name, type: about.type ?? '', folder: about.folder ?? '', size: from.size, added: Date.now(), changed: about.changed ?? Date.now(), ...(about.picture ? { picture: about.picture } : {}) };
    await writeWhole(`${id}.meta`, sealMeta(meta, id, still(k)));
    const item = { ...meta, id };
    items?.set(id, item);
    return item;
  }

  async function seal(from: Source, id: string, k: Keys, w: Writer, on?: (p: Progress) => void, signal?: AbortSignal): Promise<void> {
    const s = sealer(id, k);
    await w.append(s.head);
    for (let at = 0; ; at += PIECE) {
      if (signal?.aborted) throw new Stopped();
      const piece = await from.read(at, Math.min(PIECE, from.size - at));
      still(k);
      if (piece.length !== Math.min(PIECE, from.size - at)) throw new Error('The file changed while it was being added.');
      const last = at + PIECE >= from.size;
      await w.append(s.seal(piece, last));
      on?.({ done: Math.min(from.size, at + PIECE), of: from.size });
      if (last) return;
    }
  }

  /** The plain contents, piece by piece. Throws before giving a piece that was changed. */
  async function* pieces(source: Source, id: string, size: number, k: Keys): AsyncGenerator<Uint8Array> {
    if (source.size !== sealedSize(size)) throw new Damaged('Part of this file is missing, so it was not opened.');
    const open = opener(id, await source.read(0, STREAM_HEAD), k);
    const from = (at: number) => { const p = at < source.size ? source.read(at, Math.min(PIECE + OVERHEAD, source.size - at)) : null; p?.catch(() => {}); return p; };
    let next = from(STREAM_HEAD); // the next piece is read while this one is used
    for (let at = STREAM_HEAD; at < source.size; at += PIECE + OVERHEAD) {
      const piece = next!;
      next = from(at + PIECE + OVERHEAD);
      const { data, last } = open(await piece);
      if (last !== at + PIECE + OVERHEAD >= source.size) throw new Damaged('Part of this file is missing, so it was not opened.');
      yield data;
    }
  }
  const onDisk = (name: string, size: number): Source => ({ size, read: (o, n) => disk.read(name, o, n) });
  async function* contents(id: string): AsyncGenerator<Uint8Array> {
    const k = need();
    const item = (await list()).find((x) => x.id === id);
    if (!item) throw new Error('That file is no longer in Storage.');
    yield* pieces(onDisk(`${id}.data`, (await sizes()).get(`${id}.data`) ?? 0), id, item.size, k);
  }

  async function edit(id: string, change: { name?: string; folder?: string }): Promise<void> {
    const k = need();
    await list();
    const item = items!.get(id);
    if (!item) throw new Error('That file is no longer in Storage.');
    const { id: _, ...meta } = { ...item, ...change };
    await writeWhole(`${id}.meta`, sealMeta(meta, id, still(k)));
    items?.set(id, { ...meta, id });
  }

  async function remove(id: string): Promise<void> {
    need();
    if (copying) later.add(id);
    await disk.remove(`${id}.meta`);
    items?.delete(id);
    unreadable = unreadable.filter((x) => x !== id);
    if (!copying) await disk.remove(`${id}.data`);
  }

  /** Writes everything, still encrypted, into one backup copy. It opens with today's password. */
  async function copyTo(w: { append(d: Uint8Array): Promise<void> }, on?: (p: Progress) => void, signal?: AbortSignal): Promise<CopyInfo> {
    const k = need();
    const all = await list();
    const of = all.reduce((n, x) => n + sealedSize(x.size), 0);
    const hash = sodium.crypto_generichash_init(null, 32);
    const put = async (d: Uint8Array) => { sodium.crypto_generichash_update(hash, d); await w.append(d); };
    copying++;
    try {
      const head = bytes(JSON.stringify(keyFile));
      await put(join(bytes(MAGIC), u32(head.length), head));
      let done = 0;
      for (const item of all) {
        const { id, ...meta } = item;
        const sealed = sealMeta(meta, id, still(k)), size = sealedSize(item.size);
        await put(join(new Uint8Array([1]), sodium.from_hex(id), u32(sealed.length), sealed, u64(size)));
        for (let at = 0; at < size; at += PIECE) {
          if (signal?.aborted) throw new Stopped();
          await put(await disk.read(`${id}.data`, at, Math.min(PIECE, size - at)));
          done += Math.min(PIECE, size - at);
          on?.({ done, of });
        }
      }
      await put(join(new Uint8Array([0]), u32(all.length)));
      await w.append(sodium.crypto_auth(sodium.crypto_generichash_final(hash, 32), still(k).copy));
      return { files: all.length, bytes: of };
    } finally {
      copying--;
      if (!copying) for (const id of [...later]) { later.delete(id); await disk.remove(`${id}.data`).catch(() => {}); }
    }
  }

  /** Checks a backup copy from its first byte to its last with its own password, then can bring it back. */
  async function openCopy(from: Source, password: string, on?: (p: Progress) => void, signal?: AbortSignal) {
    await ready();
    const bad = () => new Damaged('This is not a whole backup copy. It may have been cut off or changed.');
    if (from.size < 12 + 32) throw bad();
    const top = await from.read(0, 12);
    if (new TextDecoder().decode(top.subarray(0, 8)) !== MAGIC) throw new Damaged('This is not a backup copy made by Storage.');
    const headSize = new DataView(top.buffer, top.byteOffset).getUint32(8);
    const head = headSize < 4096 ? parseKeyFile(await from.read(12, headSize)) : null;
    if (!head) throw bad();
    const theirs = keysFrom(await openKey(head, password, how));
    const end = from.size - 32;
    const hash = sodium.crypto_generichash_init(null, 32);
    for (let at = 0; at < end; at += PIECE) {
      if (signal?.aborted) throw new Stopped();
      sodium.crypto_generichash_update(hash, await from.read(at, Math.min(PIECE, end - at)));
      on?.({ done: Math.min(end, at + PIECE), of: end });
    }
    if (!sodium.crypto_auth_verify(await from.read(end, 32), sodium.crypto_generichash_final(hash, 32), theirs.copy)) throw bad();
    const found: { id: string; meta: Meta; at: number; size: number }[] = [];
    let at = 12 + headSize;
    for (;;) {
      const kind = (await from.read(at, 1))[0];
      if (kind === 0) break;
      if (kind !== 1) throw bad();
      const h = await from.read(at + 1, 20);
      const id = sodium.to_hex(h.subarray(0, 16)), n = new DataView(h.buffer, h.byteOffset).getUint32(16);
      const m = await from.read(at + 21, n + 8);
      const size = Number(new DataView(m.buffer, m.byteOffset).getBigUint64(n));
      found.push({ id, meta: openMeta<Meta>(m.subarray(0, n), id, theirs), at: at + 29 + n, size });
      at += 29 + n + size;
    }
    const info: CopyInfo = { files: found.length, bytes: found.reduce((n, x) => n + x.meta.size, 0) };

    /** On an empty phone the copy becomes its Storage, with its password. Otherwise its files are added. */
    async function bringBack(on2?: (p: Progress) => void, signal2?: AbortSignal): Promise<number> {
      const fresh = !keyFile && !broken;
      if (!fresh) need();
      if ((await disk.free()) < found.reduce((n, x) => n + x.size, 0) + 4 * PIECE) throw new NoRoom();
      const of = found.reduce((n, x) => n + x.meta.size, 0);
      let done = 0;
      if (fresh) {
        const text = bytes(JSON.stringify(head));
        await writeWhole(KEY, text); await writeWhole(COPY, text);
        keyFile = head;
        use(theirs.master.slice());
        await store.save(b64(theirs.master), false);
      }
      const mine = await list();
      const have = new Set(mine.map((x) => x.id));
      const names = new Set(mine.map((x) => `${x.folder}/${x.name}`));
      let added = 0;
      for (const x of found) {
        if (have.has(x.id)) { done += x.meta.size; continue; } // the same file is already here
        const plain: AsyncGenerator<Uint8Array> = pieces({ size: x.size, read: (o, n) => from.read(x.at + o, n) }, x.id, x.meta.size, theirs);
        let name = x.meta.name;
        for (let i = 2; names.has(`${x.meta.folder}/${name}`); i++) name = numbered(x.meta.name, i);
        names.add(`${x.meta.folder}/${name}`);
        const k = need();
        const w = await disk.create(part(`${x.id}.data`));
        try {
          const s = sealer(x.id, k);
          await w.append(s.head);
          let got = 0;
          for await (const piece of plain) {
            if (signal2?.aborted) throw new Stopped();
            got += piece.length;
            still(k);
            await w.append(s.seal(piece, got >= x.meta.size));
            on2?.({ done: done + got, of });
          }
          await w.close();
        } catch (e) { await w.abort().catch(() => {}); throw e; }
        done += x.meta.size;
        await disk.rename(part(`${x.id}.data`), `${x.id}.data`);
        const meta: Meta = { ...x.meta, name };
        await writeWhole(`${x.id}.meta`, sealMeta(meta, x.id, still(k)));
        items?.set(x.id, { ...meta, id: x.id });
        added++;
      }
      return added;
    }
    return { info, bringBack, close: () => forget(theirs) };
  }

  /** Deletes Storage and every file in it. */
  async function destroy(): Promise<void> {
    rest();
    await store.remove();
    for (const { name } of await disk.list()) await disk.remove(name);
    keyFile = null; broken = false;
  }

  return { start, state, resume, create, unlock, lock, rest, guard, guarded: () => store.state(), changePassword, list, unreadable: () => unreadable, add, contents, edit, remove, copyTo, openCopy, destroy, free: () => disk.free() };
}
export type Storage = ReturnType<typeof createStorage>;

/** "Lease.pdf" becomes "Lease (2).pdf". */
export function numbered(name: string, n: number): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? `${name.slice(0, dot)} (${n})${name.slice(dot)}` : `${name} (${n})`;
}
