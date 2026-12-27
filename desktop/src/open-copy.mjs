// "Open in File Explorer" for a working copy. On this computer it opens the folder. When the
// working copy is on another host, it first brings a copy here: the host packs the working copy's
// whole history into a Git bundle, the app downloads it and clones it into
// Documents\Material Radicle\<name> (or updates that copy when it is already there), and then opens
// it. The copy keeps the host as a remote called "host" for later updates.
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export const OLDER = 'The host runs an older version than this app and cannot send its working copy here yet. Update it now; your data is kept.';
export const REFUSED = 'The host refused to pack this working copy, although its version is new enough. Updating it will not help. Please report this problem.';
const NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/;

function git(args, cwd) {
  return new Promise((done) => {
    let err = '';
    let out = '';
    let child;
    try { child = spawn('git', args, { cwd, windowsHide: true }); } catch (e) { done({ ok: false, error: String(e) }); return; }
    child.stderr.on('data', (d) => (err += d));
    child.stdout.on('data', (d) => (out += d));
    child.on('error', (e) => done({ ok: false, error: e.code === 'ENOENT' ? 'Git is not installed on this computer. Set up now on the Home page installs it.' : e.message }));
    child.on('close', (code) => done(code === 0 ? { ok: true, output: out.trim() } : { ok: false, error: err.trim() || `git ended with code ${code}` }));
  });
}

export function createOpenCopy({ hosts, workspace, documents, shell, fetchImpl = fetch }) {
  const root = join(documents, 'Material Radicle');
  const local = (name) => join(root, name);

  /** Brings the host's working copy to this computer, or updates the copy that is here. */
  async function bring(name, host, say = () => {}) {
    say('Asking the host to pack the working copy');
    const packed = await hosts.run({ op: 'git-bundle', dir: name });
    let ticket;
    try { ticket = JSON.parse(packed.output); } catch { /* below */ }
    // Only a host that says it is older is called older: updating a current one would change nothing.
    if (/^That (Git )?action is not allowed\.$/.test(packed.error ?? '')) {
      return await hosts.outdated(host.id) ? { ok: false, older: true, error: OLDER } : { ok: false, error: REFUSED };
    }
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
      await catchUp(dir);
      return { ok: true, path: dir, copied: true };
    } catch (e) {
      return { ok: false, error: `The copy could not be made: ${e.message}` };
    } finally {
      await rm(bundle, { force: true });
    }
  }

  /** Moves the current branch forward to the host's, only when nothing here would be lost. */
  async function catchUp(dir) {
    const branch = await git(['symbolic-ref', '-q', '--short', 'HEAD'], dir);
    if (!branch.ok || !branch.output) return;
    const clean = await git(['status', '--porcelain'], dir);
    if (!clean.ok || clean.output) return; // changes here: leave them alone
    await git(['merge', '--ff-only', '-q', `host/${branch.output}`], dir);
  }

  async function openCopy(name, say = () => {}) {
    if (!NAME.test(name ?? '')) return { ok: false, error: 'That is not a working copy name.' };
    const host = hosts.activeHost();
    if (!host) {
      const dir = join(workspace, name);
      if (!existsSync(dir)) return { ok: false, error: 'That working copy is not on this computer.' };
      const r = await shell.openPath(dir);
      return r ? { ok: false, error: r } : { ok: true, path: dir };
    }
    const got = await bring(name, host, say);
    if (!got.ok) return got;
    const r = await shell.openPath(got.path);
    return r ? { ok: false, error: r } : got;
  }

  /**
   * Keeps every copy brought here in step with the host in the background: the host's branches
   * arrive as host/<branch>, and a clean branch moves forward. Nothing here is ever overwritten.
   */
  async function keepInStep() {
    const host = hosts.activeHost();
    if (!host) return [];
    let names = [];
    try { names = await readdir(join(documents, 'Material Radicle')); } catch { return []; }
    const done = [];
    for (const name of names.filter((n) => NAME.test(n))) {
      const dir = local(name);
      if (!existsSync(join(dir, '.git'))) continue;
      const remote = await git(['remote', 'get-url', 'host'], dir);
      if (!remote.ok) continue;
      const r = await bring(name, host);
      done.push({ name, ok: r.ok, error: r.error });
    }
    return done;
  }

  /** Brings the working copy a path such as "name/src/a.txt" is in, and says where that path is here. */
  openCopy.locate = async (path, say) => {
    const [name, ...rest] = String(path ?? '').split('/');
    if (!NAME.test(name)) return { ok: false, error: 'Open a working copy first. The workspace itself is on the host.' };
    const got = await bring(name, hosts.activeHost(), say);
    return got.ok ? { ok: true, root, path: [name, ...rest].join('/') } : got;
  };
  openCopy.keepInStep = keepInStep;
  return openCopy;
}
