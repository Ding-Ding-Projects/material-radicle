// Adding files from the user's own computer into a working copy, wherever the working copy lives.
// A file arrives in pieces (resumable), is kept under the working copy's .git folder while it is
// incomplete, so a half-sent file never shows as a change, and moves into place only when every
// byte is there. Paths are checked with repoFile: nothing is written outside the working copy or
// into .git, and a symlink cannot lead out.
import { randomBytes } from 'node:crypto';
import { mkdir, open, rename, rm, stat } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { repoFile, safePath, WORKSPACE } from './git-safe.mjs';

const no = (error) => ({ ok: false, output: '', error });
const ok = (value) => ({ ok: true, output: JSON.stringify(value) });
const jobs = new Map(); // id -> { dir, rel, size, conflict, part }
const ID = /^[0-9a-f]{24}$/;
const MAX = 64 * 1024 * 1024 * 1024; // 64 GiB, far above what a working copy should hold

function workingCopy(name) {
  const dir = safePath(name);
  return dir && dir !== WORKSPACE && basename(dir) === name ? dir : null;
}

async function exists(p) { return Boolean(await stat(p).catch(() => null)); }

/** A free name next to `rel`: "file (2).ext", "file (3).ext", … */
async function freeName(dir, rel) {
  const ext = extname(rel);
  const stem = rel.slice(0, rel.length - ext.length);
  for (let i = 2; i < 1000; i++) {
    const next = `${stem} (${i})${ext}`;
    if (!(await exists(join(dir, next)))) return next;
  }
  return null;
}

export async function startWorkFile(op) {
  const dir = workingCopy(op.dir);
  if (!dir) return no('That folder is not a working copy in the workspace.');
  const rel = repoFile(dir, String(op.path ?? '').replace(/\\/g, '/').replace(/^\/+/, ''));
  if (!rel) return no('That place is not inside this working copy, or it is inside the .git folder. Choose a folder in the repository.');
  const size = Number(op.size);
  if (!Number.isSafeInteger(size) || size < 0 || size > MAX) return no('That file size cannot be right.');
  const conflict = ['replace', 'keep', 'skip'].includes(op.conflict) ? op.conflict : 'ask';
  if (await exists(join(dir, rel)) && conflict === 'ask') return ok({ exists: true, path: rel });
  if (await exists(join(dir, rel)) && conflict === 'skip') return ok({ skipped: true, path: rel });
  const id = randomBytes(12).toString('hex');
  const incoming = join(dir, '.git', 'mr-incoming');
  await mkdir(incoming, { recursive: true });
  const part = join(incoming, `${id}.part`);
  await (await open(part, 'wx')).close();
  jobs.set(id, { dir, rel, size, conflict, part });
  if (size === 0) return finish(id);
  return ok({ id, path: rel, received: 0 });
}

async function finish(id) {
  const j = jobs.get(id);
  let rel = j.rel;
  if (await exists(join(j.dir, rel)) && j.conflict === 'keep') {
    rel = await freeName(j.dir, rel);
    if (!rel) return no('No free name was found next to that file.');
  }
  // Checked again: the folders may have changed while the file was arriving.
  if (!repoFile(j.dir, rel)) { await rm(j.part, { force: true }); jobs.delete(id); return no('That place is no longer inside this working copy, so the file was not added.'); }
  await mkdir(dirname(join(j.dir, rel)), { recursive: true });
  await rename(j.part, join(j.dir, rel));
  jobs.delete(id);
  return ok({ done: true, path: rel, size: j.size });
}

/** One piece, at `offset`; `body` is an async iterable of byte chunks. */
export async function workFilePiece(id, offset, body) {
  if (!ID.test(id ?? '')) return no('That upload is not known.');
  const j = jobs.get(id);
  if (!j) return no('That upload is not known here any more. Add the file again.');
  const fh = await open(j.part, 'r+');
  let at;
  try {
    const have = (await fh.stat()).size;
    if (offset !== have) return { ok: false, conflict: true, output: JSON.stringify({ received: have }), error: `The host has ${have} bytes of this file; send from there.` };
    at = have;
    for await (const chunk of body) {
      if (at + chunk.length > j.size) return no('More data arrived than the file size.');
      await fh.write(chunk, 0, chunk.length, at);
      at += chunk.length;
    }
    if (at === j.size) await fh.sync();
  } finally { await fh.close(); }
  if (at === j.size) return finish(id);
  return ok({ id, received: at });
}

export async function cancelWorkFile(id) {
  const j = jobs.get(id);
  if (j) { await rm(j.part, { force: true }); jobs.delete(id); }
  return ok({ cancelled: true });
}

// A working copy's whole history as one Git bundle, for the desktop app to make a copy on the
// user's own computer. Fetched once by a ticket that runs out after a minute.
const bundles = new Map(); // token -> { path, name, until }
export async function bundleWorkingCopy(op) {
  const dir = workingCopy(op.dir);
  if (!dir || !(await exists(dir))) return no('That folder is not a working copy in the workspace.');
  const { run } = await import('./git.mjs');
  const { tmpdir } = await import('node:os');
  const path = join(tmpdir(), `mr-${randomBytes(8).toString('hex')}.bundle`);
  const r = await run('git', ['bundle', 'create', path, '--all'], dir, undefined, 600_000);
  if (!r.ok) return no(/empty bundle/i.test(r.error ?? '') ? 'This working copy has no commits yet, so there is nothing to copy. Commit something first.' : r.error);
  const token = randomBytes(24).toString('base64url');
  bundles.set(token, { path, name: `${op.dir}.bundle`, until: Date.now() + 60_000 });
  setTimeout(() => { const b = bundles.get(token); if (b) { bundles.delete(token); rm(b.path, { force: true }); } }, 120_000).unref();
  return ok({ url: `/bridge/bundle/${token}`, name: `${op.dir}.bundle` });
}
export function takeBundle(token) {
  const b = bundles.get(token);
  bundles.delete(token);
  return b && b.until >= Date.now() ? b : null;
}
