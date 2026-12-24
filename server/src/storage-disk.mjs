// Encrypted storage disks. A disk is a folder of encrypted containers (the format in
// encrypted-container.mjs) on this computer, synced to Radicle as encrypted parts with a master
// repository whose manifest is encrypted too.
//
// What this is and is not:
//  - It is an encrypted folder store. Files are put in, listed, read back and removed through
//    the app. It is NOT mounted as a drive letter: no drive shows in File Explorer. Mounting needs
//    a file system driver or an unencrypted virtual disk, and this app ships neither. The mount
//    letter typed at creation is kept for when that exists, and the app says so.
//  - The password is chosen by the person. It is never stored, logged, written to disk, put on a
//    command line or sent to Radicle. While a disk is unlocked, only the derived key is held in
//    memory; locking (or the idle timer) overwrites it.
//
// Layout of one disk folder:
//   disk.json        settings, salt, iteration count and the nonce counter. No secret.
//   check.sealed     a small container that tells a right password from a wrong one.
//   index.sealed     the encrypted list of files: names, sizes, dates, which object holds each.
//   objects/*.sealed one container per stored file, named by a sequence number and random id.
//   sync.json        the sync journal, so a crash or a closed window resumes part by part.
//
// Every container of a disk written on this computer uses the disk's salt, so one key opens them,
// and each gets a nonce prefix from a counter kept in disk.json, which is saved (and flushed)
// before the prefix is used. A prefix is therefore never used twice with the same key, even after
// a crash. A copy fetched on another computer is read only, so two computers never write with
// the same key.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile, open } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { deriveKey, sealBuffer, openBuffer, sealFile, openFile, makeHeader, chunkWriter, parseHeader, HEADER_BYTES, TAG_BYTES, openChunk, DEFAULT_ITERATIONS, DEFAULT_CHUNK } from './encrypted-container.mjs';
import { DEFAULT_PART_SIZE, fetchLimit, partSizeFor, partRanges, writeRange, makeManifest, masterFiles, MiB } from './split-parts.mjs';
import { radicleParts, isDid, toDid } from './split-radicle.mjs';

export const STORE = () => resolve(process.env.STORAGE_DIR ?? join(process.env.RAD_HOME ?? join(homedir(), '.radicle'), 'material-storage'));
const NAME = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const CHECK_TEXT = 'material-radicle storage disk';
export const MIN_PASSWORD = 8;
const MAX_PASSWORD = 1024;

const dirOf = (name) => join(STORE(), 'disks', name);
const keys = new Map(); // disk name -> { key, salt (hex), others: Map(salt hex -> key), timer }
const locks = new Map(); // disk name -> promise chain, so writes to one disk never overlap
const syncing = new Map(); // disk name -> { step, index, of, since }
const lockAfterSync = new Set();
const lastWrite = new Map();

function serial(name, fn) {
  const before = locks.get(name) ?? Promise.resolve();
  const next = before.catch(() => {}).then(fn);
  locks.set(name, next.catch(() => {}));
  return next;
}

async function writeJson(path, value) {
  const tmp = `${path}.tmp-${randomBytes(4).toString('hex')}`;
  const fh = await open(tmp, 'wx');
  try { await fh.writeFile(`${JSON.stringify(value, null, 2)}\n`); await fh.sync(); } finally { await fh.close(); }
  await rename(tmp, path);
}
const readJson = async (path, fallback) => { try { return JSON.parse(await readFile(path, 'utf8')); } catch { return fallback; } };

/** Why a password cannot be used, or ''. The strength meter in the app asks for more than this. */
export function passwordProblem(pw) {
  if (typeof pw !== 'string' || !pw) return 'Type a password.';
  if ([...pw].length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (pw.length > MAX_PASSWORD) return 'That password is too long.';
  if (/^(.)\1*$/su.test(pw)) return 'Use more than one kind of character.';
  return '';
}

/** A rough number of guesses for a password, used by the strength meter and its tests. */
export function guessBits(pw) {
  if (!pw) return 0;
  let pool = 0;
  if (/[a-z]/.test(pw)) pool += 26;
  if (/[A-Z]/.test(pw)) pool += 26;
  if (/[0-9]/.test(pw)) pool += 10;
  if (/[^A-Za-z0-9]/.test(pw)) pool += 33;
  const unique = new Set(pw).size;
  return Math.round(Math.log2(Math.max(pool, 2)) * Math.min([...pw].length, unique * 2));
}

async function loadDisk(name) {
  if (!NAME.test(name ?? '')) throw new Error('That is not a disk name.');
  const d = await readJson(join(dirOf(name), 'disk.json'), null);
  if (!d) throw new Error('There is no disk with that name.');
  return d;
}

const held = (name) => keys.get(name);
function touch(name) {
  const k = held(name);
  if (!k) return;
  clearTimeout(k.timer);
  k.timer = setTimeout(() => { lockDisk(name).catch(() => {}); }, Math.max(1, k.idleMinutes) * 60_000);
  k.timer.unref?.();
}
function needKey(name) {
  const k = held(name);
  if (!k) throw new Error('The disk is locked. Type its password to unlock it.');
  touch(name);
  return k;
}
/** The key for a container's salt: the disk's own, or one derived (and kept) for a fetched copy. */
const keyFor = (k, password) => async (salt, iterations) => {
  const hex = Buffer.from(salt).toString('hex');
  if (hex === k.salt) return k.key;
  if (k.others.has(hex)) return k.others.get(hex);
  if (!password) throw new Error('This disk holds files written with another key. Lock it and unlock it again.');
  const key = await deriveKey(password, Buffer.from(salt), iterations);
  k.others.set(hex, key);
  return key;
};
const wipe = (k) => { k.key.fill(0); for (const v of k.others.values()) v.fill(0); clearTimeout(k.timer); };

const settingsLocks = new Map();
/** Every change to disk.json goes through here, one at a time, so no counter value is lost. */
function updateDisk(name, change) {
  const before = settingsLocks.get(name) ?? Promise.resolve();
  const next = before.catch(() => {}).then(async () => {
    const path = join(dirOf(name), 'disk.json');
    const d = await readJson(path, null);
    if (!d) throw new Error('There is no disk with that name.');
    const out = change(d);
    await writeJson(path, out.disk);
    return out.value;
  });
  settingsLocks.set(name, next.catch(() => {}));
  return next;
}
const patchDisk = (name, patch) => updateDisk(name, (d) => { const disk = { ...d, ...(typeof patch === 'function' ? patch(d) : patch) }; return { disk, value: disk }; });

/** Takes the next nonce prefix and saves the counter before it is used. */
function nextPrefix(name) {
  return updateDisk(name, (d) => {
    if (d.nextPrefix >= 2 ** 32) throw new Error('This disk has used all of its encryption counters. Make a new disk and move the files.');
    const prefix = Buffer.alloc(4);
    prefix.writeUInt32BE(d.nextPrefix);
    return { disk: { ...d, nextPrefix: d.nextPrefix + 1 }, value: prefix };
  });
}

async function readIndex(name, k) {
  try { return JSON.parse((await openBuffer(await readFile(join(dirOf(name), 'index.sealed')), { keyFor: keyFor(k) })).toString('utf8')); }
  catch (e) { if (e.code === 'ENOENT') return { files: [], seq: 0 }; throw e; }
}
async function writeIndex(name, k, index, d) {
  const sealed = await sealBuffer(Buffer.from(JSON.stringify(index)), { key: k.key, salt: Buffer.from(k.salt, 'hex'), iterations: d.iterations, chunkSize: d.chunkSize, prefix: await nextPrefix(name) });
  const path = join(dirOf(name), 'index.sealed');
  await writeFile(`${path}.tmp`, sealed);
  await rename(`${path}.tmp`, path);
  lastWrite.set(name, Date.now());
  await patchDisk(name, { dirty: true, updated: Date.now(), fileCount: index.files.length });
}

const publicDisk = (d, used, count) => ({
  name: d.name, size: d.size, used, files: count, letter: d.letter, visibility: d.visibility, allow: d.allow, auto: d.auto, readOnly: !!d.readOnly,
  idleMinutes: d.idleMinutes, partSize: d.partSize, created: d.created, updated: d.updated, dirty: !!d.dirty, master: d.master ?? null, radicleName: d.radicleName,
  locked: !held(d.name), sync: syncing.get(d.name) ?? null, lockAfterSync: lockAfterSync.has(d.name), mounted: false,
});

async function usedBytes(name) {
  let n = 0;
  for (const f of await readdir(join(dirOf(name), 'objects')).catch(() => [])) n += (await stat(join(dirOf(name), 'objects', f)).catch(() => ({ size: 0 }))).size;
  return n;
}

export async function listDisks() {
  const names = (await readdir(join(STORE(), 'disks')).catch(() => [])).filter((n) => NAME.test(n));
  const out = [];
  for (const n of names) {
    const d = await readJson(join(dirOf(n), 'disk.json'), null);
    if (!d) continue;
    const journal = await readJson(join(dirOf(n), 'sync.json'), {});
    out.push({ ...publicDisk(d, await usedBytes(n), d.fileCount ?? 0), parts: (journal.sent ?? []).map((p) => ({ index: p.index, rid: p.rid, size: p.size })), paused: journal.state && journal.state !== 'done' ? journal.state : null, lastSync: journal.finished ?? null, error: journal.error ?? null });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** Makes a new disk and leaves it unlocked. */
export async function createDisk(op) {
  const name = String(op.name ?? '').trim().toLowerCase();
  if (!NAME.test(name)) throw new Error('Name the disk with lower-case letters, digits, dots, dashes or underscores, up to 64.');
  const problem = passwordProblem(op.password);
  if (problem) throw new Error(problem);
  if (await stat(dirOf(name)).catch(() => null)) throw new Error('A disk with that name already exists.');
  const visibility = op.visibility === 'public' ? 'public' : 'private';
  const allow = (Array.isArray(op.allow) ? op.allow : []).map((x) => toDid(String(x).trim())).filter(isDid).slice(0, 50);
  const size = Number.isSafeInteger(op.size) && op.size >= 0 ? op.size : 0;
  const letter = /^[D-Z]:?$/i.test(op.letter ?? '') ? `${op.letter[0].toUpperCase()}:` : '';
  const limit = await fetchLimit();
  const partSize = partSizeFor(limit, Number.isSafeInteger(op.partSize) ? op.partSize : (limit === 500 * MiB ? DEFAULT_PART_SIZE : undefined));
  const iterations = Number.isSafeInteger(op.iterations) && op.iterations >= 100_000 ? op.iterations : (process.env.STORAGE_TEST_ITERATIONS ? Number(process.env.STORAGE_TEST_ITERATIONS) : DEFAULT_ITERATIONS);
  const salt = randomBytes(16);
  const key = await deriveKey(op.password, salt, iterations);
  // The name on Radicle does not give away the disk's name unless the person asks for that.
  const radicleName = op.showName === true ? name : `encrypted-storage-${randomBytes(4).toString('hex')}`;
  const d = { version: 1, name, size, letter, visibility, allow, auto: op.auto !== false, idleMinutes: Number.isSafeInteger(op.idleMinutes) && op.idleMinutes > 0 ? Math.min(op.idleMinutes, 24 * 60) : 30, salt: salt.toString('hex'), iterations, chunkSize: DEFAULT_CHUNK, nextPrefix: 0, partSize, radicleName, created: Date.now(), updated: Date.now(), fileCount: 0, dirty: true };
  await mkdir(join(dirOf(name), 'objects'), { recursive: true });
  await writeJson(join(dirOf(name), 'disk.json'), d);
  const k = { key, salt: d.salt, others: new Map(), idleMinutes: d.idleMinutes, timer: undefined };
  await writeFile(join(dirOf(name), 'check.sealed'), await sealBuffer(Buffer.from(CHECK_TEXT), { key, salt, iterations, prefix: await nextPrefix(name) }));
  keys.set(name, k);
  touch(name);
  await writeIndex(name, k, { files: [], seq: 0 }, d);
  return publicDisk(await loadDisk(name), 0, 0);
}

export async function unlockDisk(name, password) {
  const d = await loadDisk(name);
  if (typeof password !== 'string' || !password || password.length > MAX_PASSWORD) throw new Error('Type the password.');
  const key = await deriveKey(password, Buffer.from(d.salt, 'hex'), d.iterations);
  let text;
  try { text = await openBuffer(await readFile(join(dirOf(name), 'check.sealed')), { keyFor: async () => key }); }
  catch { key.fill(0); throw new Error('That password does not open this disk.'); }
  if (text.length !== CHECK_TEXT.length || !timingSafeEqual(text, Buffer.from(CHECK_TEXT))) { key.fill(0); throw new Error('That password does not open this disk.'); }
  // Already unlocked: the right password changes nothing, and the new copy of the key goes.
  if (held(name)) { key.fill(0); touch(name); return publicDisk(d, await usedBytes(name), d.fileCount ?? 0); }
  const k = { key, salt: d.salt, others: new Map(), idleMinutes: d.idleMinutes ?? 30, timer: undefined };
  // A fetched copy holds files written on the computer that made it, under that computer's salt.
  if (d.readOnly && d.originSalt) k.others.set(d.originSalt, await deriveKey(password, Buffer.from(d.originSalt, 'hex'), d.originIterations ?? d.iterations));
  keys.set(name, k);
  touch(name);
  return publicDisk(d, await usedBytes(name), d.fileCount ?? 0);
}

/** Locks the disk now, or after the sync that is running. */
export async function lockDisk(name) {
  if (syncing.has(name)) { lockAfterSync.add(name); return { later: true }; }
  // Through the disk's queue, so a file being encrypted finishes before its key is overwritten.
  await serial(name, async () => {
    const k = held(name);
    if (k) { wipe(k); keys.delete(name); }
  });
  lockAfterSync.delete(name);
  return { later: false };
}

export async function listFiles(name) {
  await loadDisk(name);
  const k = needKey(name);
  return (await readIndex(name, k)).files.map(({ path, size, modified }) => ({ path, size, modified }));
}

const cleanPath = (p) => {
  const parts = String(p ?? '').replace(/\\/g, '/').split('/').filter((x) => x && x !== '.');
  if (!parts.length || parts.some((x) => x === '..' || x.length > 255 || /[\u0000-\u001f]/.test(x)) || parts.join('/').length > 1024) throw new Error('That file name is not allowed.');
  return parts.join('/');
};

async function roomFor(name, d, bytes) {
  if (!d.size) return;
  const used = await usedBytes(name);
  if (used + bytes > d.size) throw new Error(`The disk has room for ${Math.max(0, d.size - used)} more bytes; this needs ${bytes}.`);
}

async function putObject(name, k, d, path, objectId, size) {
  const index = await readIndex(name, k);
  const old = index.files.find((f) => f.path === path);
  index.files = [...index.files.filter((f) => f.path !== path), { path, object: objectId, size, modified: Date.now(), seq: ++index.seq }];
  await writeIndex(name, k, index, d);
  if (old) await rm(join(dirOf(name), 'objects', `${old.object}.sealed`), { force: true });
}

const newObjectId = (seq) => `${String(seq).padStart(10, '0')}-${randomBytes(6).toString('hex')}`;

/** Adds a file from a path on this computer (the desktop app). */
export function addFileFromPath(name, src, path) {
  return serial(name, async () => {
    const d = await loadDisk(name);
    if (d.readOnly) throw new Error('This copy was fetched from another computer and is read only.');
    const k = needKey(name);
    path = cleanPath(path);
    const s = await stat(src);
    if (!s.isFile()) throw new Error('That is not a file.');
    await roomFor(name, d, s.size);
    const seq = (await readIndex(name, k)).seq + 1;
    const id = newObjectId(seq);
    await sealFile(src, join(dirOf(name), 'objects', `${id}.sealed`), { key: k.key, salt: Buffer.from(k.salt, 'hex'), iterations: d.iterations, chunkSize: d.chunkSize, prefix: await nextPrefix(name) });
    await putObject(name, k, d, path, id, s.size);
    return { path, size: s.size };
  });
}

/**
 * Starts writing a file that arrives in pieces (an upload). The plaintext is encrypted chunk by
 * chunk as it arrives and never written in clear. Returns what the upload journal keeps.
 */
export function beginEncryptedUpload(name, path, size) {
  return serial(name, async () => {
    const d = await loadDisk(name);
    if (d.readOnly) throw new Error('This copy was fetched from another computer and is read only.');
    const k = needKey(name);
    path = cleanPath(path);
    await roomFor(name, d, size);
    const seq = (await readIndex(name, k)).seq + 1;
    const id = newObjectId(seq);
    const header = makeHeader({ salt: Buffer.from(k.salt, 'hex'), iterations: d.iterations, chunkSize: d.chunkSize, prefix: await nextPrefix(name) });
    return { disk: name, path, object: id, header: header.toString('base64'), file: join(dirOf(name), 'objects', `${id}.sealed.upload`) };
  });
}
/** A writer for an upload into a disk; it needs the disk to be unlocked. */
export async function encryptedUploadWriter(target, size) {
  const k = needKey(target.disk);
  lastWrite.set(target.disk, Date.now());
  // The key is looked up for every chunk: if the disk is locked meanwhile, the upload stops.
  const key = () => { if (held(target.disk) !== k) throw new Error('The disk was locked. Unlock it to continue the upload.'); touch(target.disk); return k.key; };
  return chunkWriter(target.file, { key, header: Buffer.from(target.header, 'base64'), size });
}
export function finishEncryptedUpload(target, size) {
  return serial(target.disk, async () => {
    const d = await loadDisk(target.disk);
    const k = needKey(target.disk);
    await rename(target.file, join(dirOf(target.disk), 'objects', `${target.object}.sealed`));
    await putObject(target.disk, k, d, target.path, target.object, size);
  });
}

/** Decrypts a stored file to a path on this computer. */
export async function exportFile(name, path, dest) {
  const k = needKey(name);
  const entry = (await readIndex(name, k)).files.find((f) => f.path === cleanPath(path));
  if (!entry) throw new Error('There is no such file on the disk.');
  await openFile(join(dirOf(name), 'objects', `${entry.object}.sealed`), dest, { keyFor: keyFor(k) });
  return { path: entry.path, size: entry.size };
}

/**
 * Decrypts a stored file piece by piece, for a download. Each piece is checked before it is given
 * out. A damaged or cut-off file stops with an error, so the download fails instead of finishing.
 */
export async function* readStoredFile(name, path) {
  const k = needKey(name);
  const entry = (await readIndex(name, k)).files.find((f) => f.path === cleanPath(path));
  if (!entry) throw new Error('There is no such file on the disk.');
  const fh = await open(join(dirOf(name), 'objects', `${entry.object}.sealed`), 'r');
  try {
    const total = (await fh.stat()).size;
    const hbuf = Buffer.alloc(HEADER_BYTES);
    await fh.read(hbuf, 0, HEADER_BYTES, 0);
    const h = parseHeader(hbuf);
    const key = await keyFor(k)(h.salt, h.iterations);
    let at = HEADER_BYTES;
    for (let i = 0; ; i++) {
      const lb = Buffer.alloc(4);
      if ((await fh.read(lb, 0, 4, at)).bytesRead < 4) throw new Error('The stored file is incomplete.');
      const len = lb.readUInt32BE(0);
      if (len > h.chunkSize) throw new Error('The stored file is damaged.');
      const body = Buffer.alloc(len + TAG_BYTES);
      if ((await fh.read(body, 0, body.length, at + 4)).bytesRead < body.length) throw new Error('The stored file is incomplete.');
      const end = at + 4 + len + TAG_BYTES;
      yield openChunk(key, h.header, i, body.subarray(0, len), body.subarray(len), end === total);
      if (end === total) return;
      at = end;
    }
  } finally { await fh.close(); }
}
export async function storedEntry(name, path) {
  const k = needKey(name);
  return (await readIndex(name, k)).files.find((f) => f.path === cleanPath(path)) ?? null;
}

export function removeFile(name, path) {
  return serial(name, async () => {
    const d = await loadDisk(name);
    if (d.readOnly) throw new Error('This copy was fetched from another computer and is read only.');
    const k = needKey(name);
    const index = await readIndex(name, k);
    const entry = index.files.find((f) => f.path === cleanPath(path));
    if (!entry) throw new Error('There is no such file on the disk.');
    index.files = index.files.filter((f) => f !== entry);
    await writeIndex(name, k, index, d);
    await rm(join(dirOf(name), 'objects', `${entry.object}.sealed`), { force: true });
    return { removed: entry.path };
  });
}

export async function changeSettings(name, op) {
  return serial(name, async () => {
    await loadDisk(name);
    const next = await patchDisk(name, (d) => ({
      ...(typeof op.auto === 'boolean' ? { auto: op.auto } : {}),
      ...(Number.isSafeInteger(op.idleMinutes) && op.idleMinutes > 0 ? { idleMinutes: Math.min(op.idleMinutes, 24 * 60) } : {}),
      // The allow list only changes who may fetch new repositories; existing ones keep theirs.
      ...(Array.isArray(op.allow) ? { allow: op.allow.map((x) => toDid(String(x).trim())).filter(isDid).slice(0, 50) } : { allow: d.allow }),
    }));
    const k = held(name);
    if (k) { k.idleMinutes = next.idleMinutes; touch(name); }
    return publicDisk(next, await usedBytes(name), next.fileCount ?? 0);
  });
}

/** Removes the disk from this computer. Its repositories on Radicle stay. */
export async function deleteDisk(name) {
  await loadDisk(name);
  if (syncing.has(name)) throw new Error('Wait for the sync to finish first.');
  await lockDisk(name);
  await rm(dirOf(name), { recursive: true, force: true });
  return { deleted: name };
}

// --- Sync -----------------------------------------------------------------------------------

/** Which objects (and which bytes of them) a part's byte range covers: equal layouts mean equal bytes. */
function layoutOf(objects, start, end) {
  const h = createHash('sha256');
  let base = 0;
  for (const o of objects) {
    const oEnd = base + o.length;
    if (oEnd > start && base < end) h.update(`${o.id}:${o.length}:${Math.max(start, base) - base}:${Math.min(end, oEnd) - base};`);
    base = oEnd;
  }
  return h.update(`${start}-${end}`).digest('hex');
}

/**
 * Sends the disk to Radicle: the stored containers laid end to end are cut into parts; parts
 * whose bytes did not change since the last sync are not cut or sent again. Then the master gets
 * the encrypted manifest. Every finished step is in sync.json, so after a crash the next sync
 * continues with the first part that was not confirmed.
 */
export async function syncDisk(name, { tools, onStep } = {}) {
  const d0 = await loadDisk(name);
  if (d0.readOnly) throw new Error('This copy was fetched from another computer, so only that computer can send changes.');
  needKey(name);
  if (syncing.has(name)) return { running: true };
  syncing.set(name, { step: 'start', since: Date.now() });
  const dir = dirOf(name);
  const jpath = join(dir, 'sync.json');
  const journal = await readJson(jpath, {});
  const save = () => writeJson(jpath, journal);
  const cutDir = join(dir, 'sync', 'cut');
  try {
    // Cutting reads the stored containers, so it runs in the disk's queue: no file is removed
    // under it. Sending only reads the cut parts and runs outside the queue, so the disk stays
    // usable while parts travel.
    const snap = await serial(name, async () => {
      const d = await loadDisk(name);
      const k = needKey(name);
      const index = await readIndex(name, k);
      const ordered = [...index.files].sort((a, b) => a.seq - b.seq);
      const objects = [];
      for (const f of ordered) objects.push({ id: f.object, length: (await stat(join(dir, 'objects', `${f.object}.sealed`))).size });
      const segments = objects.map((o) => ({ path: join(dir, 'objects', `${o.id}.sealed`), length: o.length }));
      const total = objects.reduce((n, o) => n + o.length, 0);
      const ranges = partRanges(total, d.partSize);
      journal.state = 'cutting'; journal.started = Date.now(); journal.error = null;
      journal.sent ??= [];
      journal.publish ??= { parts: [], master: d.master };
      await save();
      await mkdir(cutDir, { recursive: true });
      const parts = [];
      for (const [i, [start, end]] of ranges.entries()) {
        const layout = layoutOf(objects, start, end);
        const before = journal.sent.find((p) => p.index === i);
        if (before?.layout === layout && before.sha256 && before.rid) {
          // Same bytes as last time: the part repository already holds them.
          parts.push({ index: i, size: end - start, sha256: before.sha256, file: null, layout });
          journal.publish.parts = [...journal.publish.parts.filter((p) => p.index !== i), { index: i, rid: before.rid, sha256: before.sha256, size: end - start, sent: true }];
          continue;
        }
        syncing.set(name, { step: 'cut', index: i, of: ranges.length, since: Date.now() });
        const { size, sha256 } = await writeRange(segments, start, end, join(cutDir, `part-${i + 1}.bin`));
        parts.push({ index: i, size, sha256, file: join(cutDir, `part-${i + 1}.bin`), layout });
      }
      journal.state = 'sending'; await save();
      return { d, k, index, objects, total, parts };
    });
    const { d, k, index, objects, total, parts } = snap;
    const h = createHash('sha256');
    for (const p of parts) h.update(p.sha256);
    const totalHash = h.digest('hex');
    const radicle = tools ?? radicleParts({ workRoot: join(dir, 'sync', 'repos') });
    const manifestFor = (rids) => makeManifest({ kind: 'disk', name: d.radicleName, partSize: d.partSize, total: { size: total, sha256: totalHash }, parts: parts.map((p, i) => ({ ...p, rid: rids[i] })), extra: { disk: { name: d.name, size: d.size, created: d.created, iterations: d.iterations, chunkSize: d.chunkSize, salt: d.salt }, objects, files: index.files } });
    const result = await radicle.publish({
      name: d.radicleName, description: 'Encrypted storage', visibility: d.visibility, allow: d.allow,
      parts, state: journal.publish, save,
      masterFiles: async (rids) => masterFiles(manifestFor(rids), { key: k.key, salt: Buffer.from(k.salt, 'hex'), iterations: d.iterations, prefix: await nextPrefix(name) }),
      onStep: (s) => { syncing.set(name, { ...s, since: Date.now() }); return onStep?.(s); },
    });
    journal.sent = parts.map((p, i) => ({ index: p.index, layout: p.layout, sha256: p.sha256, size: p.size, rid: result.parts[i] }));
    journal.state = 'done'; journal.finished = Date.now();
    await save();
    const started = journal.started;
    await patchDisk(name, (now) => ({ master: result.master, dirty: now.updated > started }));
    await rm(cutDir, { recursive: true, force: true });
    const sent = parts.filter((p) => p.file).length;
    return { master: result.master, parts: result.parts, sent, kept: parts.length - sent };
  } catch (e) {
    journal.error = e.message; await save().catch(() => {});
    throw e;
  } finally {
    syncing.delete(name);
    if (lockAfterSync.has(name)) await lockDisk(name);
  }
}

/** Sync status for the page: what runs, and what a crash left. */
export async function syncStatus(name) {
  const d = await loadDisk(name);
  const j = await readJson(join(dirOf(name), 'sync.json'), {});
  return { running: syncing.get(name) ?? null, state: j.state ?? null, finished: j.finished ?? null, error: j.error ?? null, master: d.master ?? null, parts: (j.sent ?? []).map(({ index, rid, size }) => ({ index, rid, size })), dirty: !!d.dirty };
}

/**
 * Fetches a disk that another computer sent, from its master repository, and opens it here as a
 * read-only copy. The password opens the manifest; every part is checked before anything is kept.
 */
export async function importDisk(op, { tools } = {}) {
  const name = String(op.name ?? '').trim().toLowerCase();
  if (!NAME.test(name)) throw new Error('Name the disk with lower-case letters, digits, dots, dashes or underscores, up to 64.');
  if (await stat(dirOf(name)).catch(() => null)) throw new Error('A disk with that name already exists.');
  if (typeof op.password !== 'string' || !op.password) throw new Error('Type the password.');
  const dir = dirOf(name);
  const work = join(STORE(), 'fetching', `${name}-${randomBytes(3).toString('hex')}`);
  const radicle = tools ?? radicleParts({ workRoot: work });
  const derived = new Map();
  const keyForFetch = async (salt, iterations) => {
    const hex = Buffer.from(salt).toString('hex');
    if (!derived.has(hex)) derived.set(hex, await deriveKey(op.password, Buffer.from(salt), iterations));
    return derived.get(hex);
  };
  try {
    const { manifest, files } = await radicle.fetchAll({ master: op.master, into: work, seeds: op.seeds, keyFor: keyForFetch });
    if (manifest.kind !== 'disk') throw new Error('That master repository is not an encrypted storage disk.');
    const objects = manifest.extra?.objects ?? [];
    const sum = objects.reduce((n, o) => n + o.length, 0);
    if (sum !== manifest.total.size || !objects.every((o) => /^[0-9]{10}-[0-9a-f]{12}$/.test(o.id))) throw new Error('The manifest does not describe the parts it lists.');
    await mkdir(join(dir, 'objects'), { recursive: true });
    const segments = [];
    for (const [i, f] of files.entries()) segments.push({ path: f, length: manifest.parts[i].size });
    let at = 0;
    for (const o of objects) { await writeRange(segments, at, at + o.length, join(dir, 'objects', `${o.id}.sealed`)); at += o.length; }
    const origin = manifest.extra.disk;
    const salt = randomBytes(16);
    const iterations = origin.iterations ?? DEFAULT_ITERATIONS;
    const key = await deriveKey(op.password, salt, iterations);
    const d = { version: 1, name, size: origin.size ?? 0, letter: '', visibility: 'private', allow: [], auto: false, idleMinutes: 30, salt: salt.toString('hex'), iterations, chunkSize: origin.chunkSize ?? DEFAULT_CHUNK, nextPrefix: 0, partSize: manifest.partSize, radicleName: manifest.name, created: Date.now(), updated: Date.now(), fileCount: manifest.extra.files.length, readOnly: true, master: op.master, originSalt: origin.salt, originIterations: iterations };
    await writeJson(join(dir, 'disk.json'), d);
    await writeFile(join(dir, 'check.sealed'), await sealBuffer(Buffer.from(CHECK_TEXT), { key, salt, iterations, prefix: await nextPrefix(name) }));
    const k = { key, salt: d.salt, others: new Map(derived), idleMinutes: 30, timer: undefined };
    keys.set(name, k);
    touch(name);
    await writeIndex(name, k, { files: manifest.extra.files, seq: Math.max(0, ...manifest.extra.files.map((f) => f.seq ?? 0)) }, d);
    await patchDisk(name, { dirty: false });
    return publicDisk(await loadDisk(name), await usedBytes(name), d.fileCount);
  } catch (e) {
    await rm(dir, { recursive: true, force: true });
    for (const v of derived.values()) v.fill(0);
    throw e;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

/** Syncs disks that are set to sync by themselves, are unlocked, changed, and idle for a minute. */
export async function syncIdleDisks({ idleMs = 60_000, busy = () => false } = {}) {
  for (const d of await listDisks()) {
    if (!d.auto || d.readOnly || d.locked || d.sync || (!d.dirty && !d.paused)) continue;
    if (Date.now() - (lastWrite.get(d.name) ?? 0) < idleMs || busy(d.name)) continue;
    await syncDisk(d.name).catch((e) => console.error(`Storage disk sync stopped: ${e.message}`));
  }
}

let timer;
/** Starts the idle sync check. */
export function startStorageSync(busy) {
  if (timer) return;
  timer = setInterval(() => { syncIdleDisks({ busy }).catch(() => {}); }, 30_000);
  timer.unref?.();
}

/** Locks every disk, for shutdown and for tests. */
export function lockAll() { for (const [name, k] of keys) { wipe(k); keys.delete(name); } lockAfterSync.clear(); }
export const isUnlocked = (name) => keys.has(name);
