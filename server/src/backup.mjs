// Backup and restore of everything a host holds that cannot be made again: the Radicle key and
// identity, node settings and policies, repositories, working copies and the host's owner sign-in.
//
// A backup is one file in the app's encrypted container format (AES-256-GCM, key from a password
// with PBKDF2-SHA256), written chunk by chunk: nothing is ever written in clear, not even for a
// moment. Inside is a small archive: "MRBACKUP1\n", a 4-byte manifest length, the manifest as JSON
// and then the files one after another. Restoring decrypts chunk by chunk straight into a staging
// folder next to the Radicle home, checks everything, and only then swaps it in. The Radicle home
// that was there is kept, renamed, never deleted.
import { randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { chmod, lstat, mkdir, open, readdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { ContainerError, chunkWriter, deriveKey, HEADER_BYTES, makeHeader, openChunk, parseHeader, TAG_BYTES } from './encrypted-container.mjs';
import { passwordProblem } from './storage-disk.mjs';

const MAGIC = Buffer.from('MRBACKUP1\n', 'latin1');
export const RAD_HOME = () => resolve(process.env.RAD_HOME ?? join(homedir(), '.radicle'));
const DATA = () => resolve(process.env.DATA_DIR ?? join(RAD_HOME(), 'material-radicle'));
const WORK = () => resolve(process.env.WORKSPACE_DIR ?? join(RAD_HOME(), 'checkouts'));
/** Backups are kept in the Radicle home (in Docker, the only folder that is kept), and a restore leaves them where they are. */
export const BACKUPS = () => resolve(process.env.BACKUP_DIR ?? join(RAD_HOME(), 'material-radicle-backups'));
const PENDING = () => join(RAD_HOME(), '.material-restore-pending');
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.mrbackup$/;
/** Files that are rebuilt on their own or belong to a running process. */
const SKIP = /^(node\/control\.sock|node\/node\.log(\.\d+)?|material-radicle-backups|\.material-restore[^/]*|\.before-restore[^/]*)(\/|$)|\.lock$/;

const no = (error) => ({ ok: false, output: '', error });
const ok = (value) => ({ ok: true, output: JSON.stringify(value) });

/** The parts a backup can hold. The key and identity are always in it. */
export const PARTS = ['identity', 'repositories', 'workingCopies', 'storage', 'signIn'];

async function walk(root, under, keep, out) {
  let entries;
  try { entries = await readdir(join(root, under), { withFileTypes: true }); } catch (e) { if (e.code === 'ENOENT' && !under) return; throw e; }
  for (const e of entries) {
    const rel = under ? `${under}/${e.name}` : e.name;
    if ((root === RAD_HOME() && SKIP.test(rel)) || !keep(rel)) continue;
    if (e.isDirectory()) await walk(root, rel, keep, out);
    else if (e.isFile()) {
      const st = await lstat(join(root, rel));
      out.push({ p: rel, size: st.size, mode: st.mode & 0o777 });
    }
  }
}

/** What goes into a backup with these parts, as archive paths ("rad/…", "data/…", "work/…"). */
export async function plan(parts = PARTS) {
  const want = new Set(['identity', ...parts.filter((p) => PARTS.includes(p))]);
  const rad = RAD_HOME();
  const inside = (dir) => { const r = relative(rad, dir); return r && !r.startsWith('..') && !r.includes(':') ? r.split(sep).join('/') : null; };
  const dataRel = inside(DATA());
  const workRel = inside(WORK());
  const files = [];
  const radFiles = [];
  await walk(rad, '', (rel) => {
    const top = rel.split('/')[0];
    if (dataRel && (rel === dataRel || rel.startsWith(`${dataRel}/`))) return false; // added below as data/
    if (workRel && (rel === workRel || rel.startsWith(`${workRel}/`))) return false; // added below as work/
    if (top === 'storage') return want.has('repositories');
    if (top === 'material-storage') return want.has('storage');
    return true; // keys, config.json, node settings and policies: the identity part
  }, radFiles);
  files.push(...radFiles.map((f) => ({ ...f, p: `rad/${f.p}` })));
  if (want.has('signIn')) {
    const dataFiles = [];
    await walk(DATA(), '', () => true, dataFiles);
    files.push(...dataFiles.map((f) => ({ ...f, p: `data/${f.p}` })));
  }
  if (want.has('workingCopies')) {
    const workFiles = [];
    await walk(WORK(), '', () => true, workFiles);
    files.push(...workFiles.map((f) => ({ ...f, p: `work/${f.p}` })));
  }
  if (!files.some((f) => f.p.startsWith('rad/keys/'))) throw new Error('This host has no Radicle key yet, so there is nothing to back up.');
  return { parts: [...want], files, bytes: files.reduce((n, f) => n + f.size, 0) };
}

async function nodeId() {
  try { return (await readFile(join(RAD_HOME(), 'keys', 'radicle.pub'), 'utf8')).trim().split(/\s+/)[1] ?? null; } catch { return null; }
}

const jobs = new Map(); // name -> { state, done, total, error }

/**
 * Makes a backup file in the backups folder. Returns at once; progress is read with backup-status.
 */
export async function makeBackup({ password, parts, onProgress = () => {} } = {}) {
  const problem = passwordProblem(password);
  if (problem) return no(problem);
  let p;
  try { p = await plan(parts); } catch (e) { return no(e.message); }
  const manifest = Buffer.from(JSON.stringify({ version: 1, made: new Date().toISOString(), nodeId: await nodeId(), parts: p.parts, files: p.files }));
  const lenBuf = Buffer.alloc(4); lenBuf.writeUInt32BE(manifest.length);
  const total = MAGIC.length + 4 + manifest.length + p.bytes;
  await mkdir(BACKUPS(), { recursive: true, mode: 0o700 });
  await chmod(BACKUPS(), 0o700).catch(() => {});
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  const name = `material-radicle-${stamp}-${randomBytes(2).toString('hex')}.mrbackup`;
  const dest = join(BACKUPS(), name);
  const tmp = `${dest}.part`;
  const salt = randomBytes(16);
  const header = makeHeader({ salt });
  const key = await deriveKey(password, salt, parseHeader(header).iterations);
  const job = { state: 'running', done: 0, total, error: null, name };
  jobs.set(name, job);
  (async () => {
    const w = await chunkWriter(tmp, { key, header, size: total });
    try {
      await w.push(Buffer.concat([MAGIC, lenBuf, manifest]));
      for (const f of p.files) {
        const fh = await open(join(f.p.startsWith('rad/') ? RAD_HOME() : f.p.startsWith('data/') ? DATA() : WORK(), f.p.slice(f.p.indexOf('/') + 1)), 'r');
        try {
          let left = f.size;
          let at = 0;
          while (left > 0) {
            const buf = Buffer.alloc(Math.min(left, 1024 * 1024));
            const { bytesRead } = await fh.read(buf, 0, buf.length, at);
            if (bytesRead === 0) throw new Error(`${f.p.slice(f.p.indexOf('/') + 1)} changed while it was being backed up. Nothing was saved; choose Back up again.`);
            await w.push(buf.subarray(0, bytesRead));
            left -= bytesRead; at += bytesRead; job.done += bytesRead;
            onProgress(job);
          }
        } finally { await fh.close(); }
      }
      if (total === 0) await w.finishEmpty();
      await w.sync();
      await w.close();
      await chmod(tmp, 0o600).catch(() => {});
      await rename(tmp, dest);
      job.state = 'done'; job.done = total;
    } catch (e) {
      await w.close().catch(() => {});
      await rm(tmp, { force: true });
      job.state = 'failed'; job.error = e.message;
    }
    key.fill(0);
    onProgress(job);
  })();
  return ok({ name, total, files: p.files.length, parts: p.parts });
}

export async function listBackups() {
  let names = [];
  try { names = (await readdir(BACKUPS())).filter((n) => NAME.test(n)); } catch { /* none yet */ }
  const out = [];
  for (const n of names) { const st = await stat(join(BACKUPS(), n)); out.push({ name: n, size: st.size, made: st.mtimeMs }); }
  return out.sort((a, b) => b.made - a.made);
}

export function backupStatus(name) { return jobs.get(name) ?? null; }

/** Decrypts a backup chunk by chunk and hands the plaintext to `sink`. Every chunk is checked. */
async function decrypt(path, password, sink) {
  const fh = await open(path, 'r');
  try {
    const total = (await fh.stat()).size;
    const hb = Buffer.alloc(HEADER_BYTES);
    await fh.read(hb, 0, HEADER_BYTES, 0);
    const h = parseHeader(hb);
    const key = await deriveKey(password, h.salt, h.iterations);
    try {
      let at = HEADER_BYTES;
      for (let i = 0; ; i++) {
        const lenBuf = Buffer.alloc(4);
        if ((await fh.read(lenBuf, 0, 4, at)).bytesRead < 4) throw new ContainerError('The backup file is incomplete.');
        const len = lenBuf.readUInt32BE(0);
        if (len > h.chunkSize) throw new ContainerError('The backup file is damaged.');
        const end = at + 4 + len + TAG_BYTES;
        if (end > total) throw new ContainerError('The backup file is incomplete.');
        const body = Buffer.alloc(len + TAG_BYTES);
        await fh.read(body, 0, body.length, at + 4);
        await sink(openChunk(key, h.header, i, body.subarray(0, len), body.subarray(len), end === total));
        if (end === total) break;
        at = end;
      }
    } finally { key.fill(0); }
  } finally { await fh.close(); }
}

/** Check all chunks on inspection. Restore validates the payload while staging it. */
export async function inspectBackup(name, password, full = true) {
  if (!NAME.test(name ?? '')) return no('That is not a backup file.');
  let head = Buffer.alloc(0);
  let manifest = null;
  let bytes = 0;
  const stop = new Error('stop');
  try {
    await decrypt(join(BACKUPS(), name), password, async (plain) => {
      bytes += plain.length;
      if (manifest) return;
      head = Buffer.concat([head, plain]);
      if (head.length >= MAGIC.length + 4) {
        if (!head.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('This file is not a Material Radicle backup.');
        const len = head.readUInt32BE(MAGIC.length);
        if (head.length >= MAGIC.length + 4 + len) { manifest = JSON.parse(head.subarray(MAGIC.length + 4, MAGIC.length + 4 + len).toString()); if (!full) throw stop; }
      }
    });
  } catch (e) {
    if (e !== stop) return no(e instanceof ContainerError || /unable to authenticate|auth/i.test(e.message) ? 'Wrong password, or the backup file is damaged or incomplete.' : e.message);
  }
  if (!manifest) return no('The backup file is incomplete.');
  if (manifest.version !== 1 || !Array.isArray(manifest.parts) || !Array.isArray(manifest.files)
    || !manifest.files.every(f => safeRel(f.p) && Number.isSafeInteger(f.size) && f.size >= 0)) return no('Invalid backup manifest.');
  if (full && bytes !== MAGIC.length + 4 + head.readUInt32BE(MAGIC.length) + manifest.files.reduce((n, f) => n + f.size, 0)) return no('Incomplete backup.');
  const current = await nodeId();
  return ok({ made: manifest.made, nodeId: manifest.nodeId, parts: manifest.parts, files: manifest.files.length, bytes: manifest.files.reduce((n, f) => n + f.size, 0), replacesOtherKey: Boolean(current && manifest.nodeId && current !== manifest.nodeId), currentNodeId: current });
}

const safeRel = (p) => typeof p === 'string' && !/[\\:]/.test(p) && /^(rad|data|work)\/[^\0]+$/.test(p) && !p.split('/').some((s) => s === '..' || s === '' || s === '.');

/**
 * Restores a backup in two steps. First every file is decrypted and checked into a staging folder
 * inside the Radicle home; nothing in use is touched, and a wrong password or a damaged file
 * leaves everything as it was. The staging folder is then marked pending, and applyPendingRestore
 * swaps it in while the node is stopped: at the next start of the host (Docker restarts it), or
 * at once through `stopNode`/`startNode` where the app runs the node itself. What was there before
 * is moved to ".before-restore-<time>" in the Radicle home, never deleted. Replacing a different
 * key needs `replaceKey: true`.
 */
export async function restoreBackup({ name, password, replaceKey = false } = {}) {
  const info = await inspectBackup(name, password, false);
  if (!info.ok) return info;
  const { replacesOtherKey } = JSON.parse(info.output);
  if (replacesOtherKey && !replaceKey) return no('This backup holds a different Radicle key than the one on this host. Restoring it replaces this host\'s identity. The current one is kept as a copy next to it. Confirm to go on.');
  if (await stat(PENDING()).catch(() => null)) return no('Another restore is already pending.');
  const staging = join(RAD_HOME(), `.material-restore-${randomBytes(4).toString('hex')}`);
  await mkdir(staging, { recursive: true, mode: 0o700 });
  let buf = Buffer.alloc(0);
  let manifest = null;
  let index = 0;
  let current = null; // { fh, left }
  const startFile = async () => {
    while (manifest && index < manifest.files.length && !current) {
      const f = manifest.files[index];
      if (!safeRel(f.p)) throw new Error('The backup holds a file with an unsafe name, so nothing was restored.');
      const target = join(staging, ...f.p.split('/'));
      await mkdir(dirname(target), { recursive: true, mode: 0o700 });
      const fh = await open(target, 'wx', f.mode & 0o700 || 0o600);
      current = { fh, left: f.size };
      if (f.size === 0) { await fh.close(); current = null; index++; }
    }
  };
  try {
    await decrypt(join(BACKUPS(), name), password, async (plain) => {
      buf = buf.length ? Buffer.concat([buf, plain]) : plain;
      if (!manifest) {
        if (buf.length < MAGIC.length + 4) return;
        const len = buf.readUInt32BE(MAGIC.length);
        if (buf.length < MAGIC.length + 4 + len) return;
        manifest = JSON.parse(buf.subarray(MAGIC.length + 4, MAGIC.length + 4 + len).toString());
        buf = buf.subarray(MAGIC.length + 4 + len);
        await startFile();
      }
      while (buf.length && current) {
        const take = Math.min(buf.length, current.left);
        await current.fh.write(buf.subarray(0, take));
        buf = buf.subarray(take);
        current.left -= take;
        if (current.left === 0) { await current.fh.close(); current = null; index++; await startFile(); }
      }
    });
    if (!manifest || index !== manifest.files.length || current || buf.length) throw new Error('The backup file is incomplete, so nothing was restored.');
  } catch (e) {
    await current?.fh.close().catch(() => {});
    await rm(staging, { recursive: true, force: true });
    return no(e instanceof ContainerError ? 'Wrong password, or the backup file is damaged or incomplete. Nothing was changed.' : e.message);
  }
  const fh = await open(join(staging, 'restore.json'), 'wx', 0o600);
  await fh.writeFile(JSON.stringify({ parts: manifest.parts, nodeId: manifest.nodeId, from: name }));
  await fh.close();
  await rename(staging, PENDING());
  return ok({ staged: manifest.files.length, parts: manifest.parts });
}

async function moveChildren(from, to, skip = () => false) {
  let names = [];
  try { names = await readdir(from); } catch { return; }
  for (const n of names) {
    if (skip(n)) continue;
    await mkdir(to, { recursive: true, mode: 0o700 });
    await rename(join(from, n), join(to, n));
  }
}

/**
 * Swaps a staged restore in. Call it only while the node is not running. Returns null when no
 * restore is waiting. Each folder's contents move out to ".before-restore-<time>" first, so a
 * mount point (a Docker volume) stays where it is.
 */
export async function applyPendingRestore() {
  const pending = PENDING();
  let marker;
  try { marker = JSON.parse(await readFile(join(pending, 'restore.json'), 'utf8')); } catch { return null; }
  const rad = RAD_HOME();
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  const keep = join(rad, `.before-restore-${stamp}`);
  const own = (n) => n === 'material-radicle-backups' || n.startsWith('.material-restore') || n.startsWith('.before-restore');
  const insideRad = (dir) => { const r = relative(rad, dir); return r && !r.startsWith('..') ? r.split(sep)[0] : null; };
  const dataTop = insideRad(DATA());
  const workTop = insideRad(WORK());
  const swaps = [['data', DATA(), marker.parts.includes('signIn')], ['work', WORK(), marker.parts.includes('workingCopies')]];
  // The Radicle home itself: everything but the app's own folders, and the data and working-copy
  // folders, which move only when the backup holds them.
  // Parts the backup leaves out stay as they are: repositories without the repositories part, disks without the storage part.
  const left = (n) => (n === 'storage' && !marker.parts.includes('repositories')) || (n === 'material-storage' && !marker.parts.includes('storage'));
  await moveChildren(rad, join(keep, 'rad'), (n) => own(n) || left(n) || (n === dataTop) || (n === workTop));
  await moveChildren(join(pending, 'rad'), rad, (n) => n === dataTop || n === workTop);
  for (const [part, dest, wanted] of swaps) {
    if (!wanted) continue;
    await moveChildren(dest, join(keep, part));
    await mkdir(dest, { recursive: true, mode: 0o700 });
    await moveChildren(join(pending, part), dest);
  }
  await rm(pending, { recursive: true, force: true });
  return { kept: basename(keep), parts: marker.parts, nodeId: marker.nodeId };
}

/** A backup file for download, by name. */
export function backupPath(name) { return NAME.test(name ?? '') ? join(BACKUPS(), name) : null; }
export const backupStream = (name) => createReadStream(backupPath(name));

/** Receives a backup file in pieces (it is already encrypted), for restoring on this host. */
export async function receiveBackupPiece(name, offset, body) {
  if (!NAME.test(name ?? '')) throw new Error('Give the backup a name ending in .mrbackup.');
  await mkdir(BACKUPS(), { recursive: true, mode: 0o700 });
  const part = join(BACKUPS(), `${name}.upload`);
  await (await open(part, 'a')).close();
  const fh = await open(part, 'r+');
  try {
    const have = (await fh.stat()).size;
    if (offset !== have) return { received: have, conflict: true };
    let at = have;
    for await (const chunk of body) { await fh.write(chunk, 0, chunk.length, at); at += chunk.length; }
    return { received: at };
  } finally { await fh.close(); }
}

export async function finishBackupUpload(name) {
  if (!NAME.test(name ?? '')) return no('That is not a backup file.');
  const part = join(BACKUPS(), `${name}.upload`);
  if (!(await stat(part).catch(() => null))) return no('No upload of that backup was found.');
  await rename(part, join(BACKUPS(), name));
  return ok({ name });
}
