// Cheap LFS: large files live outside Git, as objects in a store; Git keeps a small pointer.
// This is not Git LFS. The pointer format follows desktop-material/cheap-lfs/v1, so the same
// pointer can be read by other Cheap LFS clients. Restores are verified by SHA-256 before the
// pointer is swapped for the real file, so a bad download never replaces anything.
import { createHash } from 'node:crypto';
import { readFile, writeFile, rename, mkdir, stat, lstat, copyFile, rm } from 'node:fs/promises';
import { createReadStream, constants } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, relative, sep, dirname } from 'node:path';
import { repoFile } from './git-safe.mjs';
import { run } from './git.mjs';

export const VERSION = 'desktop-material/cheap-lfs/v1';
export const MAX_BYTES = 2 * 1024 ** 3;
export const STORE = resolve(process.env.CHEAP_LFS_STORE ?? join(process.env.RAD_HOME ?? homedir(), 'cheap-lfs'));

export function formatPointer(p) {
  return [`version ${VERSION}`, `oid sha256:${p.sha256}`, `size ${p.size}`, `store ${p.store}`, `object ${p.object}`].join('\n') + '\n';
}

export function parsePointer(text) {
  if (typeof text !== 'string' || text.length > 4096 || !text.startsWith(`version ${VERSION}\n`)) return null;
  const f = Object.fromEntries(text.trim().split('\n').map((l) => { const i = l.indexOf(' '); return [l.slice(0, i), l.slice(i + 1)]; }));
  const sha = /^sha256:([0-9a-f]{64})$/.exec(f.oid ?? '')?.[1];
  const size = Number(f.size);
  if (!sha || !Number.isSafeInteger(size) || size < 0 || size > MAX_BYTES) return null;
  return { sha256: sha, size, store: f.store ?? f.release ?? 'local', object: f.object ?? f.asset ?? `${sha}.bin` };
}

async function hashFile(path) {
  const h = createHash('sha256');
  let size = 0;
  for await (const chunk of createReadStream(path)) { h.update(chunk); size += chunk.length; }
  return { sha256: h.digest('hex'), size };
}

async function inside(dir, file) {
  const rel = repoFile(dir, file);
  if (!rel) return null;
  const p = join(dir, rel);
  const s = await lstat(p).catch(() => null);
  return s?.isFile() ? p : null;
}

/** Moves a large file into the store and leaves the pointer in its place. */
export async function pin(dir, file) {
  const path = await inside(dir, file);
  if (!path) return { ok: false, output: '', error: 'That is not an ordinary file inside the working copy.' };
  const s = await stat(path);
  if (s.size > MAX_BYTES) return { ok: false, output: '', error: 'Files over 2 GiB are not supported.' };
  const { sha256, size } = await hashFile(path);
  await mkdir(STORE, { recursive: true });
  const object = `${sha256}.bin`;
  const target = join(STORE, object);
  try { await stat(target); } catch { await copyFile(path, `${target}.part`); await rename(`${target}.part`, target); }
  const check = await hashFile(target);
  if (check.sha256 !== sha256) return { ok: false, output: '', error: 'The stored copy did not match; the file was left as it was.' };
  const pointer = formatPointer({ sha256, size, store: 'local', object });
  // 'wx' refuses to follow a link someone else put at the temporary name.
  await rm(`${path}.cheap-lfs-tmp`, { force: true });
  await writeFile(`${path}.cheap-lfs-tmp`, pointer, { flag: 'wx' });
  await rename(`${path}.cheap-lfs-tmp`, path);
  return { ok: true, output: JSON.stringify({ file, sha256, size, object }) };
}

/** Restores the real bytes for a pointer, only if they match its checksum. */
export async function materialize(dir, file) {
  const path = await inside(dir, file);
  if (!path) return { ok: false, output: '', error: 'That is not an ordinary file inside the working copy.' };
  const p = parsePointer(await readFile(path, 'utf8').catch(() => ''));
  if (!p) return { ok: false, output: '', error: `${file} is not a Cheap LFS pointer.` };
  if (p.store !== 'local') return { ok: false, output: '', error: `This pointer's store "${p.store}" is not reachable from this host.` };
  const src = join(STORE, p.object);
  if (!/^[A-Za-z0-9_][A-Za-z0-9._-]*$/.test(p.object) || !resolve(src).startsWith(STORE + sep)) return { ok: false, output: '', error: 'Bad object name in the pointer.' };
  const tmp = join(dirname(path), `.${Date.now()}.cheap-lfs-restore`);
  try {
    await copyFile(src, tmp, constants.COPYFILE_EXCL);
    const got = await hashFile(tmp);
    if (got.sha256 !== p.sha256 || got.size !== p.size) { await rm(tmp, { force: true }); return { ok: false, output: '', error: 'The downloaded bytes did not match the checksum in the pointer, so the file was left as it was.' }; }
    await rename(tmp, path);
    // Keep Git seeing the pointer, not the large file.
    await run('git', ['update-index', '--assume-unchanged', '--', relative(dir, path)], dir);
    return { ok: true, output: JSON.stringify({ file, sha256: p.sha256, size: p.size }) };
  } catch (e) {
    await rm(tmp, { force: true });
    return { ok: false, output: '', error: `The object is not in the store: ${e instanceof Error ? e.message : e}` };
  }
}

export async function list(dir) {
  const r = await run('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], dir);
  if (!r.ok) return r;
  const out = [];
  for (const f of r.output.split('\0').filter(Boolean)) {
    const path = join(dir, f);
    try {
      const s = await lstat(path);
      if (!s.isFile()) continue;
      if (s.size <= 4096) {
        const p = parsePointer(await readFile(path, 'utf8'));
        if (p) { out.push({ file: f, state: 'pointer', ...p }); continue; }
      }
      const blob = await run('git', ['cat-file', '-p', `HEAD:${f}`], dir, undefined, 10_000);
      const p = blob.ok && blob.output.length <= 4096 ? parsePointer(blob.output) : null;
      if (p) out.push({ file: f, state: 'restored', ...p });
    } catch { /* deleted in the working tree */ }
  }
  return { ok: true, output: JSON.stringify(out) };
}

export async function runLfs(op, dir) {
  if (op.op === 'lfs-list') return list(dir);
  if (op.op === 'lfs-pin') return pin(dir, op.file);
  if (op.op === 'lfs-materialize') return materialize(dir, op.file);
  return { ok: false, output: '', error: 'That Cheap LFS action is not allowed.' };
}
