// Plain file operations inside one working copy, for the live folder on the user's computer:
// list a folder, read a part of a file, make a folder, delete, and move or rename. Every path goes
// through repoFile, so nothing outside the working copy and nothing in .git is touched, and a
// symlink cannot lead out. Writing goes through work-files (pieces, then moved into place).
import { lstat, mkdir, open, readdir, rename, rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { repoFile, safePath, WORKSPACE } from './git-safe.mjs';

const no = (error) => ({ ok: false, output: '', error });
const ok = (value) => ({ ok: true, output: JSON.stringify(value) });
const CHUNK = 4 * 1024 * 1024;

function copyDir(name) {
  const dir = safePath(name);
  return dir && dir !== WORKSPACE && basename(dir) === name ? dir : null;
}
const clean = (p) => String(p ?? '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
/** The folder itself ('' is the working copy's top) or a path inside it, never .git. */
function place(dir, path) {
  const p = clean(path);
  if (p === '') return '';
  return repoFile(dir, p);
}
const entry = (name, s) => ({ name, folder: s.isDirectory(), size: s.isDirectory() ? 0 : s.size, modified: s.mtimeMs });

export async function runWorkTree(op) {
  const dir = copyDir(op.dir);
  if (!dir) return no('That folder is not a working copy in the workspace.');
  const rel = place(dir, op.path);
  if (rel === null) return no('That place is not inside this working copy, or it is inside the .git folder.');
  const full = join(dir, rel);
  const s = await lstat(full).catch(() => null);
  switch (op.op) {
    case 'work-stat':
      return s && !s.isSymbolicLink() ? ok(entry(basename(full), s)) : ok(null);
    case 'work-list': {
      if (!s?.isDirectory()) return no('That folder is not there.');
      const out = [];
      for (const name of await readdir(full)) {
        if (rel === '' && name === '.git') continue;
        const c = await lstat(join(full, name)).catch(() => null);
        if (c && !c.isSymbolicLink()) out.push(entry(name, c));
      }
      return ok(out);
    }
    case 'work-read': {
      if (!s?.isFile()) return no('That file is not there.');
      const offset = Math.max(0, Number(op.offset) || 0);
      const length = Math.min(CHUNK, Math.max(0, Number(op.length) || CHUNK), Math.max(0, s.size - offset));
      const f = await open(full, 'r');
      try {
        const buf = Buffer.alloc(length);
        const { bytesRead } = await f.read(buf, 0, length, offset);
        return ok({ size: s.size, offset, data: buf.subarray(0, bytesRead).toString('base64') });
      } finally { await f.close(); }
    }
    case 'work-mkdir':
      if (rel === '') return no('That folder is already there.');
      await mkdir(full, { recursive: true });
      return ok({ path: rel });
    case 'work-delete':
      if (rel === '') return no('The working copy itself cannot be deleted from here.');
      if (!s) return ok({ gone: true });
      await rm(full, { recursive: true, force: true });
      return ok({ path: rel });
    case 'work-move': {
      if (rel === '' || !s) return no('That file is not there.');
      const to = place(dir, op.to);
      if (!to) return no('The new place is not inside this working copy, or it is inside the .git folder.');
      if (await lstat(join(dir, to)).catch(() => null)) {
        if (op.replace !== true) return no('Something with that name is already there.');
        await rm(join(dir, to), { recursive: true, force: true });
      }
      await mkdir(join(dir, to, '..'), { recursive: true });
      await rename(full, join(dir, to));
      return ok({ path: to });
    }
    default: return no('Unknown file action.');
  }
}
