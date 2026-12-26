// "Open in File Explorer" for a working copy. On this computer it opens the folder. When the
// working copy is on another host, it first brings a copy here: the host packs the working copy's
// whole history into a Git bundle, the app downloads it and clones it into
// Documents\Material Radicle\<name> (or updates that copy when it is already there), and then opens
// it. The copy keeps the host as a remote called "host" for later updates.
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/;

function git(args, cwd) {
  return new Promise((done) => {
    let err = '';
    let child;
    try { child = spawn('git', args, { cwd, windowsHide: true }); } catch (e) { done({ ok: false, error: String(e) }); return; }
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => done({ ok: false, error: e.code === 'ENOENT' ? 'Git is not installed on this computer. Set up now on the Home page installs it.' : e.message }));
    child.on('close', (code) => done(code === 0 ? { ok: true } : { ok: false, error: err.trim() || `git ended with code ${code}` }));
  });
}

export function createOpenCopy({ hosts, workspace, documents, shell, fetchImpl = fetch }) {
  const local = (name) => join(documents, 'Material Radicle', name);

  return async function openCopy(name, say = () => {}) {
    if (!NAME.test(name ?? '')) return { ok: false, error: 'That is not a working copy name.' };
    const host = hosts.activeHost();
    if (!host) {
      const dir = join(workspace, name);
      if (!existsSync(dir)) return { ok: false, error: 'That working copy is not on this computer.' };
      const r = await shell.openPath(dir);
      return r ? { ok: false, error: r } : { ok: true, path: dir };
    }
    say('Asking the host to pack the working copy');
    const packed = await hosts.run({ op: 'git-bundle', dir: name });
    let ticket;
    try { ticket = JSON.parse(packed.output); } catch { /* below */ }
    if (!packed.ok || !ticket?.url) return { ok: false, error: packed.error ?? 'The host could not pack the working copy.' };
    const bundle = join(tmpdir(), `material-radicle-${name}-${Date.now()}.bundle`);
    try {
      say('Downloading it to this computer');
      const res = await fetchImpl(`${host.url}${ticket.url}`, { redirect: 'error' });
      if (!res.ok || !res.body) return { ok: false, error: `The host answered ${res.status} for the download.` };
      await pipeline(Readable.fromWeb(res.body), createWriteStream(bundle));
      const dir = local(name);
      if (existsSync(join(dir, '.git'))) {
        say('Updating the copy on this computer');
        // The copy on this computer is never overwritten: the host's branches arrive as host/<branch>.
        const f = await git(['fetch', bundle, '+refs/heads/*:refs/remotes/host/*'], dir);
        if (!f.ok) return f;
      } else {
        say('Making the copy on this computer');
        await mkdir(join(documents, 'Material Radicle'), { recursive: true });
        const c = await git(['clone', '--origin', 'host', bundle, dir]);
        if (!c.ok) return c;
      }
      const r = await shell.openPath(dir);
      return r ? { ok: false, error: r } : { ok: true, path: dir, copied: true };
    } catch (e) {
      return { ok: false, error: `The copy could not be made: ${e.message}` };
    } finally {
      await rm(bundle, { force: true });
    }
  };
}
