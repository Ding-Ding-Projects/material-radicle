// Backups are plain folder copies, compared file by file before they count.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { cp, mkdir, readdir, rename, rm, stat, writeFile, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { refuse } from './say.mjs';

export const NAME = /^\d{8}-\d{6}-\d{3}$/;
// The server file can be downloaded again, and the lock belongs to a running server.
export const SKIP = new Set(['server.jar', 'session.lock', 'libraries', 'versions', 'logs', 'cache']);
// Left out at the top of the server folder only: a world or a data pack may use these names deeper down.
const keep = (root) => (path) => { const parts = relative(root, path).split(/[\\/]/); return !SKIP.has(parts[0]) && parts.at(-1) !== 'session.lock'; };

async function fingerprint(root) {
  const out = [];
  async function walk(dir) {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, e.name);
      if (!keep(root)(path)) continue;
      // A link is copied as a link, so what it points at would not really be in the backup.
      if (e.isSymbolicLink()) refuse(`${relative(root, path)} is a link to somewhere else, so a backup would not hold what is behind it. No backup was made.`, `${relative(root, path)} 係指去第二度嘅連結，備份唔到後面啲嘢，所以冇做備份。`);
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

export async function make(files, backups, now = new Date(), why) {
  const name = now.toISOString().replace(/[-:]/g, '').replace('T', '-').replace('.', '-').slice(0, 19);
  const at = join(backups, name);
  await mkdir(backups, { recursive: true });
  // Fails if the name is taken, so the clean-up below never removes an earlier backup.
  await mkdir(at);
  try {
    await cp(files, join(at, 'files'), { recursive: true, filter: keep(files), errorOnExist: true, force: false });
    const [from, to] = [await fingerprint(files), await fingerprint(join(at, 'files'))];
    if (JSON.stringify(from) !== JSON.stringify(to)) refuse('The copy did not match the server files, so it was thrown away.', '副本同伺服器檔案對唔上，已經掉咗。');
    const info = { name, at: now.toISOString(), why, files: to.length, bytes: to.reduce((n, f) => n + f[2], 0) };
    // The sum of every file, so a later restore can tell if any one of them changed.
    await writeFile(join(at, 'files.json'), JSON.stringify(to));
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

/** Removes all but the newest `keep` backups the schedule made. Others are never touched. */
export async function prune(backups, keep) {
  const made = (await list(backups)).filter((b) => b.why === 'schedule');
  for (const old of made.slice(keep)) if (NAME.test(old.name)) await rm(join(backups, old.name), { recursive: true, force: true });
}

/** Refuses unless every file is the one that was recorded. */
async function verify(root, recorded) {
  const now = new Map((await fingerprint(root)).map((f) => [f[0], f[1]]));
  const wrong = recorded.find(([path, sum]) => now.get(path) !== sum)?.[0] ?? (now.size === recorded.length ? undefined : [...now.keys()].find((path) => !recorded.some((f) => f[0] === path)));
  if (wrong !== undefined) refuse(`${wrong} in that backup is not as it was when the backup was made, so nothing was restored.`, `備份入面嘅 ${wrong} 同當時唔同，所以乜都冇還原。`);
}

/** Puts a backup back. The files of now are backed up first, so this can be undone. */
export async function restore(files, backups, name) {
  if (!NAME.test(name ?? '') || !(await list(backups)).some((b) => b.name === name)) refuse('There is no such backup.', '冇呢個備份。');
  const wanted = (await list(backups)).find((b) => b.name === name);
  const source = join(backups, name, 'files');
  let recorded;
  try { recorded = JSON.parse(await readFile(join(backups, name, 'files.json'), 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') refuse('The list of files in that backup cannot be read, so it was not restored.', '讀唔到備份嘅檔案清單，所以冇還原。'); }
  if (recorded) await verify(source, recorded);
  else {
    // Backups made before sums were kept can only be counted.
    const found = await fingerprint(source);
    if (found.length !== wanted.files || found.reduce((n, f) => n + f[2], 0) !== wanted.bytes) refuse('That backup no longer matches what was recorded when it was made, so it was not restored.', '呢份備份同當時記低嘅對唔上，所以冇還原。');
  }
  const before = await make(files, backups, new Date());
  const next = `${files}.next`;
  await rm(next, { recursive: true, force: true });
  await cp(source, next, { recursive: true });
  // What was copied is checked too, before it takes the place of the files of now.
  if (recorded) try { await verify(next, recorded); } catch (e) { await rm(next, { recursive: true, force: true }); throw e; }
  // What backups leave out stays as it is now, and so does the owner's answer about the licence.
  for (const kept of [...SKIP, 'eula.txt']) if (kept !== 'session.lock') await cp(join(files, kept), join(next, kept), { recursive: true }).catch((e) => { if (e.code !== 'ENOENT') throw e; });
  const old = `${files}.old`;
  await rm(old, { recursive: true, force: true });
  await rename(files, old);
  try { await rename(next, files); } catch (e) { await rename(old, files); throw e; }
  await rm(old, { recursive: true, force: true }).catch(() => {});
  return before;
}
