// Backups are plain folder copies, compared file by file before they count.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { cp, mkdir, readdir, rename, rm, stat, writeFile, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { refuse } from './say.mjs';

export const NAME = /^\d{8}-\d{6}-\d{3}$/;
// The server file can be downloaded again, and the lock belongs to a running server.
const SKIP = new Set(['server.jar', 'session.lock', 'libraries', 'versions', 'logs', 'cache']);
const keep = (root) => (path) => !relative(root, path).split(/[\\/]/).some((part) => SKIP.has(part));

async function fingerprint(root) {
  const out = [];
  async function walk(dir) {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, e.name);
      if (!keep(root)(path)) continue;
      if (e.isDirectory()) await walk(path);
      else if (e.isFile()) {
        const hash = createHash('sha256');
        for await (const chunk of createReadStream(path)) hash.update(chunk);
        out.push([relative(root, path).replace(/\\/g, '/'), hash.digest('hex'), (await stat(path)).size]);
      }
    }
  }
  await walk(root);
  return out.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

export async function make(files, backups, now = new Date()) {
  const name = now.toISOString().replace(/[-:]/g, '').replace('T', '-').replace('.', '-').slice(0, 19);
  const at = join(backups, name);
  await mkdir(backups, { recursive: true });
  try {
    await cp(files, join(at, 'files'), { recursive: true, filter: keep(files), errorOnExist: true, force: false });
    const [from, to] = [await fingerprint(files), await fingerprint(join(at, 'files'))];
    if (JSON.stringify(from) !== JSON.stringify(to)) refuse('The copy did not match the server files, so it was thrown away.', '副本同伺服器檔案對唔上，已經掉咗。');
    const info = { name, at: now.toISOString(), files: to.length, bytes: to.reduce((n, f) => n + f[2], 0) };
    await writeFile(join(at, 'backup.json'), JSON.stringify(info));
    return info;
  } catch (e) {
    await rm(at, { recursive: true, force: true });
    throw e;
  }
}

export async function list(backups) {
  const out = [];
  for (const name of await readdir(backups).catch(() => [])) {
    if (!NAME.test(name)) continue;
    try { out.push(JSON.parse(await readFile(join(backups, name, 'backup.json'), 'utf8'))); } catch { /* a copy that never finished */ }
  }
  return out.sort((a, b) => (a.name < b.name ? 1 : -1));
}

/** Puts a backup back. The files of now are backed up first, so this can be undone. */
export async function restore(files, backups, name) {
  if (!NAME.test(name ?? '') || !(await list(backups)).some((b) => b.name === name)) refuse('There is no such backup.', '冇呢個備份。');
  const before = await make(files, backups, new Date());
  const next = `${files}.next`;
  await rm(next, { recursive: true, force: true });
  await cp(join(backups, name, 'files'), next, { recursive: true });
  for (const kept of SKIP) if (kept !== 'session.lock') await cp(join(files, kept), join(next, kept), { recursive: true }).catch(() => {});
  const old = `${files}.old`;
  await rm(old, { recursive: true, force: true });
  await rename(files, old);
  await rename(next, files);
  await rm(old, { recursive: true, force: true });
  return before;
}
