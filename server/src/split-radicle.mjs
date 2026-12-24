// Puts split parts into Radicle repositories, with one master repository that lists them, and
// fetches them back. Each part repository holds one commit with one part file; when a part
// changes, its repository gets a new single commit (the old one is replaced, so a fresh fetch
// never has to carry old versions and stays under the fetch limit).
//
// Every command runs with an argument list, never a shell. `run` is git.mjs's runner; tests give a
// stand-in for rad.
import { mkdir, rename, rm, writeFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { run as defaultRun } from './git.mjs';
import { partName, checkParts, readMaster } from './split-parts.mjs';

const RAD = () => process.env.RAD_BIN ?? 'rad';
const RID = /^rad:z[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const DID = /^did:key:z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const NID = /^z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const NAME = /^[A-Za-z0-9._-]{1,100}$/;
// Commits are made by the app, not by a person, so they carry a fixed author.
const AUTHOR = ['-c', 'user.name=Material Radicle', '-c', 'user.email=storage@material-radicle.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.bigFileThreshold=1m'];

export const isDid = (s) => DID.test(s ?? '');
export const toDid = (s) => (NID.test(s ?? '') ? `did:key:${s}` : s);

function failed(what, r) {
  const e = new Error(`${what}: ${r.error ?? 'failed'}`);
  e.result = r;
  return e;
}

/**
 * Makes the tools for one work folder. `workRoot` keeps a small Git repository per part between
 * syncs; `run(cmd, args, cwd, input, timeoutMs)` runs a command.
 */
export function radicleParts({ workRoot, run = defaultRun, timeoutMs = 600_000 } = {}) {
  const git = async (dir, args, what) => {
    const r = await run('git', [...AUTHOR, ...args], dir, undefined, timeoutMs);
    if (!r.ok) throw failed(what, r);
    return r.output;
  };
  const rad = async (dir, args, what, timeout = timeoutMs) => {
    const r = await run(RAD(), args, dir, undefined, timeout);
    if (!r.ok) throw failed(what, r);
    return r.output;
  };

  /** Replaces the repository's only commit with one holding exactly `files`. */
  async function commitOnly(dir, files, message) {
    await mkdir(dir, { recursive: true });
    if (!(await stat(join(dir, '.git')).catch(() => null))) await git(dir, ['init', '-q', '-b', 'main'], 'Could not start a Git repository');
    for (const name of await readdir(dir)) if (name !== '.git') await rm(join(dir, name), { recursive: true, force: true });
    for (const [name, content] of Object.entries(files)) {
      if (!NAME.test(name)) throw new Error('A part file name is not allowed.');
      if (typeof content === 'string') await rename(content, join(dir, name));
      else await writeFile(join(dir, name), content);
    }
    await git(dir, ['read-tree', '--empty'], 'Could not clear the index');
    await git(dir, ['add', '-A'], 'Could not add the part');
    const tree = (await git(dir, ['write-tree'], 'Could not write the tree')).trim();
    const commit = (await run('git', [...AUTHOR, 'commit-tree', tree, '-m', message], dir, undefined, timeoutMs));
    if (!commit.ok) throw failed('Could not make the commit', commit);
    await git(dir, ['update-ref', 'refs/heads/main', commit.output.trim()], 'Could not move main');
    await git(dir, ['symbolic-ref', 'HEAD', 'refs/heads/main'], 'Could not point HEAD at main');
    return commit.output.trim();
  }

  /** Drops old commits' data from the local copy; Radicle's own storage keeps what it needs. */
  async function tidy(dir) {
    await run('git', ['reflog', 'expire', '--expire=now', '--all'], dir, undefined, timeoutMs);
    await run('git', ['gc', '--prune=now', '-q'], dir, undefined, timeoutMs);
  }

  /**
   * Creates or updates one repository. `rid` given: the content is replaced and pushed. Without:
   * a new repository is made with rad init, private or public, and the allow list is applied.
   */
  async function putRepo({ dir, rid, name, description, visibility, allow = [], files, message }) {
    if (!NAME.test(name ?? '')) throw new Error('Give the repository a name of letters, digits, dots, dashes or underscores.');
    await commitOnly(dir, files, message);
    // A crash can come after rad init and before the id was written down: use that repository.
    if (!rid) {
      const known = await run(RAD(), ['.'], dir, undefined, 30_000);
      if (known.ok && RID.test(known.output.trim())) rid = known.output.trim();
    }
    if (rid) {
      await git(dir, ['push', '--force', 'rad', 'main'], 'Could not send the new version to Radicle');
    } else {
      const desc = String(description ?? '').slice(0, 250);
      await rad(dir, ['init', '--name', name, `--description=${desc}`, '--default-branch', 'main', visibility === 'private' ? '--private' : '--public', '--no-confirm'], 'rad init failed');
      rid = (await rad(dir, ['.'], 'Could not read the new repository id', 30_000)).trim();
      if (!RID.test(rid)) throw new Error('rad init did not give a repository id.');
      if (visibility === 'private') for (const did of allow.map(toDid).filter(isDid)) await rad(dir, ['id', 'update', '--repo', rid, '--allow', did, '--title', 'Allow a reader', '--no-confirm', '-q'], 'Could not allow a reader');
    }
    // The part now lives in Radicle's storage and in .git here; the working copy of it can go.
    for (const name of await readdir(dir)) if (name !== '.git') await rm(join(dir, name), { recursive: true, force: true });
    await tidy(dir);
    return rid;
  }

  /** Tells the network about a public repository. A node with nobody connected says no; that is not an error. */
  async function announce(rid) {
    if (!RID.test(rid)) return { ok: false };
    const r = await run(RAD(), ['sync', rid, '--announce', '--timeout', '30s'], undefined, undefined, 60_000);
    return { ok: r.ok, said: r.ok ? r.output : r.error };
  }

  /**
   * Publishes parts and then the master. `state` is the journal entry kept by the caller: it holds
   * { parts: [{ index, rid, sha256 }], master } and is saved through `save` after every step, so a
   * crash resumes at the step that did not finish and a part already sent is not sent again.
   * `masterFiles(rids)` returns the files for the master repository once all part ids are known.
   */
  async function publish({ name, description, visibility, allow, parts, state, save, masterFiles, onStep }) {
    state.parts ??= [];
    for (const p of parts) {
      const had = state.parts.find((x) => x.index === p.index);
      if (had?.rid && had.sha256 === p.sha256 && had.sent) { if (p.file) await rm(p.file, { force: true }); continue; }
      if (!p.file) throw new Error(`Part ${p.index + 1} has to be sent again, but its data was not prepared.`);
      await onStep?.({ step: 'part', index: p.index, of: parts.length });
      const rid = await putRepo({ dir: join(workRoot, `part-${p.index + 1}`), rid: had?.rid, name: `${name}.part-${p.index + 1}`, description: `Part ${p.index + 1} of ${name}`, visibility, allow, files: { [partName(p.index)]: p.file }, message: `Part ${p.index + 1}` });
      const entry = { index: p.index, rid, sha256: p.sha256, size: p.size, sent: true };
      state.parts = [...state.parts.filter((x) => x.index !== p.index), entry].sort((a, b) => a.index - b.index);
      await save();
    }
    const rids = parts.map((p) => state.parts.find((x) => x.index === p.index).rid);
    await onStep?.({ step: 'master' });
    const files = await masterFiles(rids);
    state.master = await putRepo({ dir: join(workRoot, 'master'), rid: state.master, name, description: String(description ?? `Master of ${parts.length} parts`), visibility, allow, files, message: 'Manifest' });
    await save();
    if (visibility !== 'private') {
      await onStep?.({ step: 'announce' });
      for (const rid of [...rids, state.master]) await announce(rid);
    }
    state.announced = visibility !== 'private';
    await save();
    return { master: state.master, parts: rids };
  }

  /** Fetches a repository into `dir` (rad clone, which also keeps a copy on this node). */
  async function fetchRepo(rid, dir, seeds = []) {
    if (!RID.test(rid)) throw new Error('Not a repository id.');
    await rm(dir, { recursive: true, force: true });
    const parent = join(dir, '..');
    await mkdir(parent, { recursive: true });
    const name = dir.slice(parent.length + 1);
    const seedArgs = seeds.filter((n) => NID.test(n)).slice(0, 10).flatMap((n) => ['--seed', n]);
    await rad(parent, ['clone', rid, name, '--scope', 'all', ...seedArgs, '--timeout', '120s'], `Could not fetch ${rid}`, 900_000);
    return dir;
  }

  /**
   * Fetches a master and all its parts into `into`, checks them, and returns the manifest and the
   * part files in order. Encrypted manifests need `password` or `keyFor`.
   */
  async function fetchAll({ master, into, seeds, password, keyFor, onStep }) {
    const masterDir = await fetchRepo(master, join(into, 'master'), seeds);
    const head = await readMaster(masterDir, { password, keyFor });
    if (!head.manifest) throw new Error('This master repository is encrypted. Type its password.');
    const files = [];
    for (const [i, rid] of head.parts.entries()) {
      await onStep?.({ step: 'part', index: i, of: head.parts.length });
      const dir = await fetchRepo(rid, join(into, `part-${i + 1}`), seeds);
      files.push(join(dir, partName(i)));
    }
    const problems = await checkParts(head.manifest, files);
    if (problems.length) { const e = new Error(problems.join(' ')); e.problems = problems; throw e; }
    return { manifest: head.manifest, files, masterDir };
  }

  return { putRepo, publish, announce, fetchRepo, fetchAll, commitOnly };
}
