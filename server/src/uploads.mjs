// Uploads that can be interrupted and continued, and the background work that follows them.
//
// An upload is announced first (name, size, where it goes), then sent in pieces of up to 16 MiB,
// each at the offset the host says it has reached. The host writes every piece to disk as it
// arrives and never holds a whole file in memory. If the page closes or the host restarts, the
// next piece is sent from where the host's own file ends.
//
// Two places an upload can go:
//  - kind "split": a big file published to Radicle. When it is complete, the host cuts it into
//    parts under the fetch limit, makes the part repositories and the master, and tells the
//    network, in the background. Each step is in the upload's journal, so after a restart the
//    work continues at the step that did not finish; parts already sent are not sent again.
//  - kind "disk": a file put into an encrypted storage disk. It is encrypted chunk by chunk as it
//    arrives (see storage-disk.mjs), so it is never on disk in clear. It needs the disk unlocked.
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, open, statfs } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fetchLimit, partSizeFor, splitToParts, hashSegments, makeManifest, masterFiles, rejoin, GiB } from './split-parts.mjs';
import { radicleParts, isDid, toDid } from './split-radicle.mjs';
import { beginEncryptedUpload, encryptedUploadWriter, finishEncryptedUpload, isUnlocked } from './storage-disk.mjs';

export const UPLOADS = () => resolve(process.env.UPLOAD_DIR ?? join(process.env.RAD_HOME ?? join(homedir(), '.radicle'), 'material-uploads'));
export const MAX_PIECE = 16 * 1024 * 1024;
const maxUpload = () => Number(process.env.UPLOAD_MAX) > 0 ? Number(process.env.UPLOAD_MAX) : 50 * GiB;
const ID = /^[0-9a-f]{24}$/;
const NAME = /^[A-Za-z0-9._-]{1,100}$/;

const dirOf = (id) => join(UPLOADS(), id);
const writers = new Map(); // disk uploads: id -> chunk writer, kept open between pieces
const diskOf = new Map(); // id -> disk name, for the writers above
const busy = new Map(); // id -> promise of the piece being written, so pieces never overlap

async function writeJson(path, value) {
  const tmp = `${path}.tmp-${randomBytes(4).toString('hex')}`;
  const fh = await open(tmp, 'wx');
  try { await fh.writeFile(JSON.stringify(value, null, 2)); await fh.sync(); } finally { await fh.close(); }
  await rename(tmp, path);
}
async function journal(id) {
  if (!ID.test(id ?? '')) throw new Error('That is not an upload.');
  try { return JSON.parse(await readFile(join(dirOf(id), 'journal.json'), 'utf8')); } catch { throw new Error('There is no such upload.'); }
}
const save = (j) => { j.updated = Date.now(); return writeJson(join(dirOf(j.id), 'journal.json'), j); };

/** How much the host has of an upload, read from its own files, not from what it last said. */
async function received(j) {
  if (j.target.kind === 'split') return (await stat(join(dirOf(j.id), 'data.bin')).catch(() => ({ size: 0 }))).size;
  const w = writers.get(j.id);
  if (w) return w.received;
  if (!isUnlocked(j.target.disk)) return j.committed ?? 0;
  const opened = await encryptedUploadWriter(j.target, j.size);
  writers.set(j.id, opened); diskOf.set(j.id, j.target.disk);
  return opened.received;
}

const view = async (j) => ({ id: j.id, name: j.name, size: j.size, kind: j.target.kind, target: j.target.kind === 'split' ? { name: j.target.name, visibility: j.target.visibility } : { disk: j.target.disk, path: j.target.path }, state: j.state, received: j.state === 'receiving' ? await received(j).catch(() => j.committed ?? 0) : j.size, progress: j.progress ?? null, master: j.master ?? null, parts: (j.publish?.parts ?? []).map(({ index, rid, size }) => ({ index, rid, size })), error: j.error ?? null, resumed: j.resumed ?? 0, created: j.created, updated: j.updated, lastModified: j.lastModified ?? null });

export async function limits() {
  const limit = await fetchLimit();
  let free = null;
  try { const s = await statfs(await mkdir(UPLOADS(), { recursive: true }).then(() => UPLOADS())); free = s.bavail * s.bsize; } catch { /* not known */ }
  return { fetchLimit: limit, partSize: partSizeFor(limit), maxUpload: maxUpload(), maxPiece: MAX_PIECE, free };
}

/**
 * Announces an upload. The same file announced again (same name, size and date, same target)
 * gets the unfinished upload back, so the page continues it instead of starting over.
 */
export async function startUpload(op) {
  const size = op.size;
  if (!Number.isSafeInteger(size) || size < 0) throw new Error('Say how big the file is.');
  if (size > maxUpload()) throw new Error(`This host takes uploads of up to ${maxUpload()} bytes.`);
  const name = String(op.name ?? '').slice(0, 255);
  if (!name || /[\u0000-\u001f/\\]/.test(name)) throw new Error('That file name is not allowed.');
  const lastModified = Number.isSafeInteger(op.lastModified) ? op.lastModified : null;
  let target;
  if (op.target?.kind === 'disk') {
    target = { kind: 'disk', disk: String(op.target.disk ?? ''), path: String(op.target.path ?? name) };
  } else {
    const repo = String(op.target?.name ?? '');
    if (!NAME.test(repo)) throw new Error('Name the repository with letters, digits, dots, dashes or underscores.');
    target = { kind: 'split', name: repo, visibility: op.target?.visibility === 'private' ? 'private' : 'public', allow: (Array.isArray(op.target?.allow) ? op.target.allow : []).map((x) => toDid(String(x).trim())).filter(isDid).slice(0, 50), description: String(op.target?.description ?? '').slice(0, 200) };
  }
  for (const j of await allJournals()) {
    const same = j.state === 'receiving' && j.name === name && j.size === size && j.lastModified === lastModified && j.target.kind === target.kind && (target.kind === 'split' ? j.target.name === target.name : j.target.disk === target.disk && j.target.path === target.path);
    if (same) return view(j);
  }
  if (target.kind === 'split') {
    const { free } = await limits();
    // The file, its parts in Git and Radicle's own copy are on disk at once for a while.
    if (free !== null && free < size * 3 + GiB) throw new Error(`This host has ${free} bytes free; splitting this file needs about ${size * 3 + GiB}.`);
  }
  const id = randomBytes(12).toString('hex');
  await mkdir(dirOf(id), { recursive: true });
  if (target.kind === 'disk') target = { kind: 'disk', ...(await beginEncryptedUpload(target.disk, target.path, size)) };
  // A smaller part size may be asked for (the live check uses one); it is checked against the limit.
  const partSize = Number.isSafeInteger(op.partSize) ? partSizeFor(await fetchLimit(), op.partSize) : undefined;
  const j = { id, name, size, lastModified, target, state: 'receiving', created: Date.now(), updated: Date.now(), ...(partSize ? { partSize } : {}) };
  if (target.kind === 'split') await (await open(join(dirOf(id), 'data.bin'), 'a')).close();
  await save(j);
  if (size === 0) await receivePiece(id, 0, (async function* () {})());
  return view(await journal(id));
}

/**
 * Takes one piece at `offset` from an async iterable of buffers (the request body). The offset
 * has to be exactly where the host's file ends; otherwise the answer says where to continue.
 */
export async function receivePiece(id, offset, body) {
  if (busy.has(id)) return { ok: false, conflict: true, received: null, error: 'Another piece of this upload is still arriving.' };
  const work = (async () => {
    const j = await journal(id);
    if (j.state !== 'receiving') return { ok: true, received: j.size, state: j.state };
    const have = await received(j);
    if (offset !== have) return { ok: false, conflict: true, received: have, error: `The host has ${have} bytes of this upload; send from there.` };
    let got = 0;
    if (j.target.kind === 'split') {
      const fh = await open(join(dirOf(id), 'data.bin'), 'r+');
      try {
        for await (const chunk of body) {
          got += chunk.length;
          if (got > MAX_PIECE || have + got > j.size) throw new Error('This piece is bigger than allowed.');
          await fh.write(chunk, 0, chunk.length, have + got - chunk.length);
        }
        await fh.sync();
      } finally { await fh.close(); }
    } else {
      const w = writers.get(id) ?? await encryptedUploadWriter(j.target, j.size);
      writers.set(id, w); diskOf.set(id, j.target.disk);
      for await (const chunk of body) {
        got += chunk.length;
        if (got > MAX_PIECE) throw new Error('This piece is bigger than allowed.');
        await w.push(Buffer.from(chunk));
      }
      if (j.size === 0) await w.finishEmpty();
      await w.sync();
      j.committed = w.committed;
    }
    const now = await received(j);
    if (now === j.size && (j.target.kind === 'split' || writers.get(id)?.complete)) {
      j.state = 'received';
      await writers.get(id)?.close(); writers.delete(id); diskOf.delete(id);
      await save(j);
      queue(id);
    } else await save(j);
    return { ok: true, received: now, state: j.state };
  })();
  busy.set(id, work);
  try { return await work; } finally { busy.delete(id); }
}

async function allJournals() {
  const out = [];
  for (const id of await readdir(UPLOADS()).catch(() => [])) if (ID.test(id)) { try { out.push(await journal(id)); } catch { /* half made */ } }
  return out.sort((a, b) => b.created - a.created);
}
export async function listUploads() { return Promise.all((await allJournals()).map(view)); }
export async function uploadStatus(id) { return view(await journal(id)); }

/** Stops an upload and removes what it left on this computer. Repositories already made stay. */
export async function cancelUpload(id) {
  const j = await journal(id);
  if (running === id) throw new Error('The upload is being split right now; wait for that step to finish.');
  await writers.get(id)?.close(); writers.delete(id); diskOf.delete(id);
  if (j.target.kind === 'disk' && j.target.file) await rm(j.target.file, { force: true });
  await rm(dirOf(id), { recursive: true, force: true });
  return { cancelled: id };
}

// --- background work ---------------------------------------------------------------------

const waiting = [];
let running = null;
let toolsFor = (j) => radicleParts({ workRoot: join(dirOf(j.id), 'repos') });
/** Tests swap in a stand-in for rad. */
export function setUploadTools(fn) { toolsFor = fn; }

function queue(id) { if (!waiting.includes(id) && running !== id) waiting.push(id); void drain(); }
let draining = null;
function drain() {
  if (draining) return draining;
  draining = (async () => {
    while (waiting.length) {
      const id = waiting.shift();
      running = id;
      try { await work(id); } catch (e) { console.error(`Upload ${id} stopped: ${e.message}`); } finally { running = null; }
    }
  })().finally(() => { draining = null; });
  return draining;
}
/** Resolves when the background work has nothing left (for tests and the live check). */
export const idle = () => draining ?? Promise.resolve();

async function work(id) {
  let j = await journal(id);
  if (j.target.kind === 'disk') {
    if (!isUnlocked(j.target.disk)) { j.state = 'received'; j.error = 'The disk is locked. Unlock it and the file is added.'; await save(j); return; }
    await finishEncryptedUpload(j.target, j.size);
    j.state = 'done'; j.error = null; await save(j);
    await rm(dirOf(id), { recursive: true, force: true });
    return;
  }
  const data = join(dirOf(id), 'data.bin');
  const step = async (s) => { j.progress = s; await save(j); };
  try {
    j.error = null;
    const limit = await fetchLimit();
    j.partSize ??= partSizeFor(limit);
    if (j.state === 'received' || j.state === 'cutting') {
      j.state = 'cutting'; await save(j);
      j.total ??= await hashSegments([{ path: data, length: j.size }]);
      const { parts } = await splitToParts([{ path: data, length: j.size }], join(dirOf(id), 'cut'), {
        partSize: j.partSize, done: j.cut ?? [],
        onPart: async (p) => { j.cut = [...(j.cut ?? []).filter((x) => x.index !== p.index), { index: p.index, size: p.size, sha256: p.sha256 }]; await step({ step: 'cut', index: p.index, of: Math.max(1, Math.ceil(j.size / j.partSize)) }); },
      });
      j.cut = parts.map(({ index, size, sha256 }) => ({ index, size, sha256 }));
      j.state = 'sending'; await save(j);
    }
    if (j.state === 'sending') {
      const cutDir = join(dirOf(id), 'cut');
      // Parts already sent were moved into their repositories; the rest are still in cut/.
      const parts = j.cut.map((p) => ({ ...p, file: join(cutDir, `part-${String(p.index + 1).padStart(5, '0')}.bin`) }));
      for (const p of parts) {
        const sent = j.publish?.parts?.find((x) => x.index === p.index && x.sha256 === p.sha256 && x.sent);
        if (sent) p.file = null;
        else if (!(await stat(p.file).catch(() => null))) {
          // Cut again from the upload if a crash came between cutting and sending.
          const again = await splitToParts([{ path: data, length: j.size }], cutDir, { partSize: j.partSize, done: j.cut });
          p.file = again.parts[p.index].file;
        }
      }
      j.publish ??= { parts: [] };
      const manifestFor = (rids) => makeManifest({ kind: 'file', name: j.name, partSize: j.partSize, total: j.total, parts: parts.map((p, i) => ({ ...p, rid: rids[i] })) });
      const result = await toolsFor(j).publish({
        name: j.target.name, description: j.target.description || `${j.name}, split into ${parts.length} parts`, visibility: j.target.visibility, allow: j.target.allow,
        parts, state: j.publish, save: () => save(j),
        masterFiles: async (rids) => masterFiles(manifestFor(rids)),
        onStep: (s) => step(s),
      });
      j.master = result.master;
      j.state = 'done'; j.progress = null;
      await save(j);
      // The parts now live in Radicle's storage; the copies made on the way are removed.
      await rm(data, { force: true });
      await rm(join(dirOf(id), 'cut'), { recursive: true, force: true });
      await rm(join(dirOf(id), 'repos'), { recursive: true, force: true });
    }
  } catch (e) {
    j = { ...(await journal(id).catch(() => j)), error: e.message };
    await save(j);
    throw e;
  }
}

/** For tests: forget what only lived in memory, as a restart does. */
export async function _forgetOpenUploads() {
  for (const w of writers.values()) await w.close().catch(() => {});
  writers.clear(); diskOf.clear();
}

/** Run when the host starts: picks up every upload whose background work had not finished. */
export async function resumeUploads() {
  for (const j of await allJournals()) {
    if (['received', 'cutting', 'sending'].includes(j.state) && !(j.target.kind === 'disk' && !isUnlocked(j.target.disk))) {
      j.resumed = (j.resumed ?? 0) + 1;
      await save(j);
      queue(j.id);
    }
  }
}
/** A disk was unlocked: uploads that waited for it can finish. */
export async function diskUnlocked(name) {
  for (const j of await allJournals()) if (j.target.kind === 'disk' && j.target.disk === name && j.state === 'received') queue(j.id);
}
/** Whether an upload into this disk is in progress, so idle sync waits. */
export const uploadingInto = (name) => [...diskOf.values()].includes(name);

/**
 * Fetches a split file from Radicle by its master repository, checks every part and joins it into
 * the host's folder of joined files. Returns where it is and its SHA-256.
 */
export async function joinSplit(op) {
  const work = join(UPLOADS(), 'joining', randomBytes(6).toString('hex'));
  try {
    const got = await radicleParts({ workRoot: work, run: toolsRun }).fetchAll({ master: op.master, into: work, seeds: Array.isArray(op.seeds) ? op.seeds : [] });
    if (got.manifest.kind === 'git-history') return await joinHistory(got, work);
    if (got.manifest.kind !== 'file') throw new Error('That master repository holds an encrypted disk, not one file. Open it on the Encrypted storage page.');
    const safe = String(got.manifest.name).replace(/[^A-Za-z0-9._ -]/g, '_').replace(/^\.+/, '') || 'joined.bin';
    const outDir = join(UPLOADS(), 'joined');
    await mkdir(outDir, { recursive: true });
    const dest = join(outDir, `${Date.now().toString(36)}-${safe}`);
    const r = await rejoin(got.manifest, got.files, dest);
    return { path: dest, name: got.manifest.name, size: r.size, sha256: r.sha256, parts: got.manifest.parts.length };
  } finally { await rm(work, { recursive: true, force: true }); }
}
/** Git history split into parts: joined into a bare repository, then a working copy in the workspace. */
async function joinHistory(got, work) {
  const { joinGitHistory } = await import('./split-git.mjs');
  const { safePath, WORKSPACE } = await import('./git-safe.mjs');
  const { run } = await import('./git.mjs');
  const bare = join(work, 'bare.git');
  await joinGitHistory(got.manifest, got.files, bare);
  const base = String(got.manifest.name).replace(/[^A-Za-z0-9._-]/g, '-').replace(/^[.-]+/, '') || 'joined';
  let name = base;
  for (let i = 2; safePath(name) && (await stat(join(WORKSPACE, name)).catch(() => null)); i++) name = `${base}-${i}`;
  await mkdir(WORKSPACE, { recursive: true });
  const c = await run('git', ['clone', '-q', bare, join(WORKSPACE, name)], WORKSPACE, undefined, 30 * 60_000);
  if (!c.ok) throw new Error(`The joined history could not be checked out: ${c.error}`);
  const head = await run('git', ['rev-parse', 'HEAD'], join(WORKSPACE, name));
  return { kind: 'git', name, parts: got.manifest.parts.length, head: head.output.trim() };
}

let toolsRun;
/** Tests give joinSplit the stand-in rad. */
export function setJoinRun(run) { toolsRun = run; }

/** Bridge actions for uploads that need no streamed body. */
export async function runUploads(op) {
  const ok = (v) => ({ ok: true, output: JSON.stringify(v) });
  try {
    if (op.op === 'upload-limits') return ok(await limits());
    if (op.op === 'upload-list') return ok(await listUploads());
    if (op.op === 'upload-start') return ok(await startUpload(op));
    if (op.op === 'upload-status') return ok(await uploadStatus(op.id));
    if (op.op === 'upload-cancel') return ok(await cancelUpload(op.id));
    if (op.op === 'upload-join') return ok(await joinSplit(op));
    if (op.op === 'upload-retry') { const j = await journal(op.id); if (['received', 'cutting', 'sending'].includes(j.state)) queue(j.id); return ok(await view(j)); }
    // The desktop app sends pieces through the same bridge, as bytes.
    if (op.op === 'upload-piece') {
      const data = op.data instanceof Uint8Array ? op.data : null;
      if (!data || data.length > MAX_PIECE) return { ok: false, output: '', error: 'That piece is not usable.' };
      const r = await receivePiece(op.id, op.offset, [Buffer.from(data.buffer, data.byteOffset, data.length)]);
      return r.ok ? ok(r) : { ok: false, output: JSON.stringify(r), error: r.error };
    }
  } catch (e) { return { ok: false, output: '', error: e.message }; }
  return { ok: false, output: '', error: 'That action is not allowed.' };
}
