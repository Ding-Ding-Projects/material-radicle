// Git operations for working copies under one workspace folder. Every operation is allow-listed,
// every value checked, and git always runs with an argument list, never a shell. The rules for
// values, paths and hostile repository settings are in git-safe.mjs.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gitArgs } from './git-args.mjs';
import { gitEnv, isInside, isName, isRef, localConfig, safePath, WORKSPACE } from './git-safe.mjs';

export { gitArgs, safePath, WORKSPACE };

const MAX_OUTPUT = 5e6;

/** Runs a command with an argument list. With a folder, the hardened git environment is used. */
// Whether an exchange or a start did anything, read from what the tool said. The app only shows
// something travelling or coming online when this says it really happened.
const REFS = /->|\[(new|deleted)/;
const CHANGED = {
  'git-fetch': (t) => REFS.test(t), 'git-push': (t) => REFS.test(t), 'git-push-current': (t) => REFS.test(t), 'git-push-patch': (t) => REFS.test(t),
  'git-pull': (t) => /\S/.test(t) && !/already up[ -]to[ -]date|is up[ -]to[ -]date/i.test(t),
  sync: (t) => /synced with [1-9]|fetched [^\n]* from [1-9]/i.test(t) && !/nothing to announce|already in sync/i.test(t),
  'node-start': (t) => !/already running/i.test(t),
};
export const withChanged = (op, r) => (r.ok && Object.hasOwn(CHANGED, op) ? { ...r, changed: CHANGED[op](`${r.output ?? ''}\n${r.said ?? ''}`) } : r);

export async function run(cmd, args, cwd, input, timeoutMs = 120_000, encoding = 'utf8') {
  const env = cwd ? await gitEnv(cwd) : { ...process.env, GIT_TERMINAL_PROMPT: '0', NO_COLOR: '1', LC_ALL: 'C' };
  // git stash with untracked files misbehaves under literal pathspecs; it takes no paths from the app.
  if (cmd === 'git' && args[0] === 'stash') delete env.GIT_LITERAL_PATHSPECS;
  return new Promise((done) => {
    let out = '', err = '', tooBig = false;
    let child;
    try { child = spawn(cmd, args, { cwd, env }); }
    catch (e) { done({ ok: false, output: '', error: String(e) }); return; }
    const t = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.stdout.setEncoding(encoding);
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (d) => { out += d; if (out.length > MAX_OUTPUT) { tooBig = true; child.kill(); } });
    child.stderr.on('data', (d) => { err += d; });
    child.stdin.on('error', () => {});
    child.stdin.end(input, encoding);
    child.on('error', (e) => { clearTimeout(t); done({ ok: false, output: out, error: e.code === 'ENOENT' ? `${cmd} is not installed on this host.` : e.message }); });
    child.on('close', (code) => {
      clearTimeout(t);
      if (tooBig) { done({ ok: false, output: '', error: 'The answer is too large to show in the app.' }); return; }
      const answer = { ok: code === 0, output: out, error: code === 0 ? undefined : (err.trim() || out.trim().split('\n').slice(-3).join(' ') || `${cmd} exited with code ${code}`) };
      // What was said beside the answer. Read by withChanged; it is not sent to the browser.
      done(Object.defineProperty(answer, 'said', { value: err }));
    });
  });
}

/** Why a folder must not be used as a working copy, or null when it is fine. */
export async function refuseRepo(dir) {
  if (!existsSync(join(dir, '.git'))) return 'That folder is not a working copy in the workspace.';
  const r = await run('git', ['rev-parse', '--absolute-git-dir', '--git-common-dir'], dir, undefined, 10_000);
  if (!r.ok) return r.error ?? 'That folder is not a working copy.';
  const outside = 'This working copy keeps its Git data or files outside the workspace, so the app will not touch it.';
  if (r.output.trim().split('\n').some((p) => !isInside(WORKSPACE, resolve(dir, p.trim())))) return outside;
  const gitDir = resolve(dir, r.output.trim().split('\n')[0]);
  for (const [key, value] of await localConfig(dir)) if (key.toLowerCase() === 'core.worktree' && !isInside(WORKSPACE, resolve(gitDir, value))) return outside;
  return null;
}

/** The folder a remote address points at, or null when it goes over the network. */
function localPathOf(url) {
  if (/^file:\/\//i.test(url)) { try { return fileURLToPath(url); } catch { return url.slice(7); } }
  if (/^[A-Za-z]:[\\/]/.test(url)) return url;
  return /^[^/\\]*:/.test(url) ? null : url;
}

/**
 * Why a push must not run, or null. A push to a folder on this host runs that folder's hooks, which
 * the settings given to git do not reach, so a folder that came with the workspace is refused.
 */
async function refusePush(op, dir) {
  const lines = async (args) => (await run('git', args, dir, undefined, 10_000)).output.split(/\r?\n/).filter(Boolean);
  const names = await lines(['remote']);
  let targets = op.op === 'git-push' ? [op.remote ?? 'rad'] : ['rad'];
  if (op.op === 'git-push-current') {
    // git may pick the remote from any of these settings, and each may be a bare path.
    const set = await lines(['config', '--get-regexp', '^(remote\\.pushdefault|branch\\..*remote)$']);
    targets = [...names, ...set.map((l) => l.slice(l.indexOf(' ') + 1))];
  }
  for (const target of targets) {
    if (target === '.') continue;
    const named = names.includes(target);
    for (const url of named ? await lines(['remote', 'get-url', '--push', '--all', target]) : [target]) {
      const path = localPathOf(url);
      if (path === null) continue;
      const full = resolve(dir, path);
      if ((named || existsSync(full) || existsSync(`${full}.git`)) && isInside(WORKSPACE, full, true)) {
        return 'That remote is a folder inside the workspace. Pushing to it would run its hooks, so the app will not.';
      }
    }
  }
  return null;
}

export async function workingCopies() {
  await mkdir(WORKSPACE, { recursive: true });
  const out = [];
  for (const name of await readdir(WORKSPACE)) {
    const dir = safePath(name);
    if (!dir || !existsSync(join(dir, '.git')) || await refuseRepo(dir)) continue;
    const rid = await run('rad', ['.'], dir, undefined, 10_000);
    const head = await run('git', ['symbolic-ref', '-q', '--short', 'HEAD'], dir, undefined, 10_000);
    out.push({ name, rid: rid.ok ? rid.output.trim() : '', branch: head.ok ? head.output.trim() : '' });
  }
  return out;
}

/** Working copies whose current branch has commits that are not on the `rad` remote. */
export async function unpushedCopies() {
  const out = [];
  for (const w of await workingCopies()) {
    const dir = safePath(w.name);
    if (!w.rid || !(await run('git', ['rev-parse', '-q', '--verify', 'HEAD'], dir, undefined, 10_000)).ok) continue;
    const count = await run('git', ['rev-list', '--count', 'HEAD', '--not', '--remotes=rad'], dir, undefined, 10_000);
    // A count that cannot be read is not proof that everything was pushed.
    if (!count.ok || count.output.trim() !== '0') out.push(w);
  }
  return out;
}

const no = (error) => ({ ok: false, output: '', error });

/** True when a folder is empty, or holds only what an earlier try at the same repository left. */
async function startsEmpty(name, dir) {
  const entries = await readdir(dir);
  if (entries.some((e) => e !== '.git' && e !== 'README.md')) return false;
  if (entries.includes('README.md') && (await readFile(join(dir, 'README.md'), 'utf8')) !== `# ${name}\n`) return false;
  if (!entries.includes('.git')) return true;
  if (await refuseRepo(dir)) return false;
  const count = await run('git', ['rev-list', '--count', '--all'], dir);
  return count.ok && Number(count.output) <= 1;
}

/** Gives an empty repository a README and a first commit, which `rad init` needs. */
async function firstCommit(name, dir, made) {
  const refused = await refuseRepo(dir);
  if (refused) return no(refused);
  if ((await run('git', ['rev-parse', '-q', '--verify', 'HEAD'], dir)).ok) return made;
  try { await writeFile(join(dir, 'README.md'), `# ${name}\n`, { flag: 'wx' }); }
  catch (e) { if (e.code !== 'EEXIST') return no('The README could not be written.'); }
  const added = await run('git', ['add', '--', 'README.md'], dir);
  if (!added.ok) return added;
  // A computer where Git was never set up has no author; use a neutral one for this commit only.
  const known = (await run('git', ['config', 'user.name'], dir)).ok && (await run('git', ['config', 'user.email'], dir)).ok;
  return run('git', [...(known ? [] : ['-c', 'user.name=Material Radicle', '-c', 'user.email=material-radicle@localhost']), 'commit', '-m', 'Initial commit', '--', 'README.md'], dir);
}

const RID_IN = /rad:z[1-9A-HJ-NP-Za-km-z]{20,60}/;

/** The repository id of a working copy that `rad init` already made, or null. */
async function ridOf(dir) {
  const r = await run('rad', ['.'], dir, undefined, 20_000);
  return r.ok ? (r.output.match(RID_IN)?.[0] ?? null) : null;
}

/**
 * Makes the repository on this node only: `rad init` without seeding or announcing, so it never
 * waits on the network. The repository counts as made when its id exists, whatever rad init's
 * exit code was, and a second press picks up the one already made instead of making another.
 * Seeding is set next, so the node lists it; announcing is its own step (git-rad-announce).
 */
async function radInit(op, dir, desc, branch) {
  let rid = await ridOf(dir);
  const made = !rid;
  let failed = null;
  if (!rid) {
    const r = await run('rad', ['init', '--name', op.name, `--description=${desc}`, '--default-branch', branch, op.private ? '--private' : '--public', '--no-seed', '--no-confirm'], dir, undefined, 120_000);
    rid = r.output.match(RID_IN)?.[0] ?? (r.error ?? '').match(RID_IN)?.[0] ?? await ridOf(dir);
    if (!rid) return r.ok ? no('rad init finished without giving a repository id.') : r;
    if (!r.ok) failed = r.error ?? '';
  }
  const seeded = await run('rad', ['seed', rid, '--no-fetch'], dir, undefined, 60_000);
  const result = { rid, made, private: op.private === true, seeded: seeded.ok, warning: seeded.ok ? null : `The repository was made, but this node could not be set to seed it yet (${seeded.error ?? 'no answer'}). It shows in the list once the node is running; choose Try again then.` };
  if (failed && !result.warning) result.note = 'rad init reported a problem after making the repository; the repository itself is there.';
  return { ok: true, output: `Repository id: ${rid}\n${JSON.stringify(result)}` };
}

/** Tells the network about a public repository. Slow or offline networks only delay this step. */
async function radAnnounce(dir) {
  const rid = await ridOf(dir);
  if (!rid) return no('This folder is not a Radicle repository yet.');
  const r = await run('rad', ['sync', rid, '--announce', '--timeout', '30s'], dir, undefined, 60_000);
  if (r.ok) return r;
  if (/node must be running|node is not running|control socket/i.test(`${r.error} ${r.output}`)) return { ok: false, output: '', error: 'Your node is not running, so the repository is not announced yet. It is safe on this computer. Start the node on the Node page, then choose Announce again.' };
  return { ok: false, output: r.output, error: /not connected|no seeds|could not connect|timed out|Connection refused/i.test(`${r.error} ${r.output}`) ? 'No other node answered yet, so the repository is not announced. It is safe on this node, and the node announces it by itself once it is connected. Choose Try again to announce it now.' : r.error };
}

export async function runGit(op) {
  if (op.op === 'git-workspaces') return { ok: true, output: JSON.stringify(await workingCopies()) };
  if (op.op === 'git-checkout-rid') {
    if (!/^rad:z[1-9A-HJ-NP-Za-km-z]{20,60}$/.test(op.rid)) return no('Not a repository id.');
    await mkdir(WORKSPACE, { recursive: true });
    return run('rad', ['checkout', op.rid, '--no-confirm'], WORKSPACE, undefined, 300_000);
  }
  if (op.op === 'git-init') {
    if (!isName(op.name)) return no('Give the folder a name of letters, digits, dots, dashes or underscores, not starting with a dot or a dash.');
    const target = safePath(op.name);
    if (!target || target === WORKSPACE) return no('That folder is not in the workspace.');
    await mkdir(target, { recursive: true });
    // Someone's existing work must not be shared because its folder name was typed again.
    if (op.readme === true && !(await startsEmpty(op.name, target))) return no('That folder already has files. Choose another name, or start with a folder in the workspace.');
    const branch = isRef(op.branch) ? op.branch : 'main';
    const made = await run('git', ['init', '-b', branch], target);
    return made.ok && op.readme === true ? firstCommit(op.name, target, made) : made;
  }
  const dir = safePath(op.dir);
  // Working copies are the folders directly inside the workspace.
  if (!dir || dir === WORKSPACE || basename(dir) !== op.dir) return no('That folder is not a working copy in the workspace.');
  const refused = await refuseRepo(dir);
  if (refused) return no(refused);
  if (op.op.startsWith('lfs-')) return (await import('./cheap-lfs.mjs')).runLfs(op, dir);
  if (op.op === 'git-rad-init') {
    if (!isName(op.name)) return no('Give the repository a name of letters, digits, dots, dashes or underscores.');
    const desc = typeof op.description === 'string' ? op.description.slice(0, 500) : '';
    const branch = isRef(op.branch) ? op.branch : 'main';
    return radInit(op, dir, desc, branch);
  }
  if (op.op === 'git-rad-announce') return radAnnounce(dir);
  if (op.op === 'git-rad-remote-list') return run('rad', ['remote', 'list'], dir);
  if (op.op === 'git-rad-remote-add') {
    if (!/^(did:key:)?z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}$/.test(op.nid ?? '')) return no('Not a node id.');
    return run('rad', ['remote', 'add', op.nid, ...(isName(op.name) ? ['--name', op.name] : [])], dir);
  }
  if (op.op === 'git-rad-remote-rm') return isName(op.name) ? run('rad', ['remote', 'rm', op.name], dir) : no('Not a remote name.');
  const { CHANGE_OPS } = await import('./git-changes.mjs');
  if (Object.hasOwn(CHANGE_OPS, op.op)) return CHANGE_OPS[op.op](op, dir);
  const args = gitArgs(op, dir);
  if (!args) return no('That Git action is not allowed.');
  if (op.op === 'git-push' || op.op === 'git-push-current' || op.op === 'git-push-patch') {
    const reason = await refusePush(op, dir);
    if (reason) return no(reason);
  }
  const r = await run('git', args, dir, op.op === 'git-commit' ? op.message : undefined);
  // Pushing to rad can open or update patches; refresh the patch list the browser reads.
  if (r.ok && (op.op === 'git-push-patch' || op.op === 'git-push' || op.op === 'git-push-current')) await run('rad', ['patch', 'cache'], dir, undefined, 60_000);
  return withChanged(op.op, r);
}
