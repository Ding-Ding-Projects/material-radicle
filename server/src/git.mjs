// Git operations for working copies under one workspace folder. Every operation is allow-listed,
// every value checked, and git always runs with an argument list, never a shell.
import { spawn } from 'node:child_process';
import { readdir, stat, readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve, relative, sep } from 'node:path';

export const WORKSPACE = resolve(process.env.WORKSPACE_DIR ?? join(process.env.RAD_HOME ?? homedir(), 'checkouts'));
const REF = /^(?!.*\.\.)(?!.*\/\/)(?!\/)(?!.*\/$)[A-Za-z0-9._\-/]{1,200}$/;
const OID = /^[0-9a-f]{4,64}$/;
const NAME = /^[A-Za-z0-9._-]{1,100}$/;

export function safePath(rel) {
  if (typeof rel !== 'string' || rel.includes('\0')) return null;
  const p = resolve(WORKSPACE, rel);
  if (p !== WORKSPACE && !p.startsWith(WORKSPACE + sep)) return null;
  return p;
}

function inRepo(dir, file) {
  if (typeof file !== 'string' || !file || file.includes('\0') || file.startsWith('-')) return null;
  const p = resolve(dir, file);
  if (!p.startsWith(dir + sep)) return null;
  return relative(dir, p);
}

export function run(cmd, args, cwd, input, timeoutMs = 120_000) {
  return new Promise((done) => {
    let out = '', err = '';
    let child;
    try { child = spawn(cmd, args, { cwd, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', NO_COLOR: '1', LC_ALL: 'C' } }); }
    catch (e) { done({ ok: false, output: '', error: String(e) }); return; }
    const t = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.stdout.on('data', (d) => { out += d; if (out.length > 5e6) child.kill(); });
    child.stderr.on('data', (d) => { err += d; });
    if (input !== undefined) child.stdin.end(input); else child.stdin.end();
    child.on('error', (e) => { clearTimeout(t); done({ ok: false, output: out, error: e.code === 'ENOENT' ? `${cmd} is not installed on this host.` : e.message }); });
    child.on('close', (code) => { clearTimeout(t); done({ ok: code === 0, output: out, error: code === 0 ? undefined : (err.trim() || out.trim().split('\n').slice(-3).join(' ') || `${cmd} exited with code ${code}`) }); });
  });
}

/** Turns an operation into git arguments, or null if it is not allowed. */
export function gitArgs(op, dir) {
  const files = (list) => (Array.isArray(list) && list.length && list.length <= 2000 ? list.map((f) => inRepo(dir, f)) : null);
  switch (op.op) {
    case 'git-status': return ['status', '--porcelain=v2', '--branch', '--untracked-files=all'];
    case 'git-stage': { const f = files(op.files); return f && !f.includes(null) ? ['add', '--', ...f] : null; }
    case 'git-unstage': { const f = files(op.files); return f && !f.includes(null) ? ['restore', '--staged', '--', ...f] : null; }
    case 'git-discard': { const f = files(op.files); return f && !f.includes(null) ? ['restore', '--worktree', '--', ...f] : null; }
    case 'git-commit': return typeof op.message === 'string' && op.message.trim() && op.message.length < 20_000 ? ['commit', ...(op.amend ? ['--amend'] : []), '-F', '-'] : null;
    case 'git-log': return ['log', '--all', '--date-order', `--max-count=${Math.min(Number(op.limit) || 200, 2000)}`, '--format=%H%x1f%P%x1f%an%x1f%ae%x1f%at%x1f%D%x1f%s'];
    case 'git-branches': return ['branch', '--all', '--format=%(refname:short)%1f%(objectname)%1f%(upstream:short)%1f%(upstream:track)%1f%(HEAD)'];
    case 'git-branch-create': return REF.test(op.name) ? ['switch', '-c', op.name, ...(op.from && REF.test(op.from) ? [op.from] : [])] : null;
    case 'git-switch': return REF.test(op.name) ? ['switch', op.name] : null;
    case 'git-branch-delete': return REF.test(op.name) ? ['branch', op.force ? '-D' : '-d', op.name] : null;
    case 'git-merge': return REF.test(op.name) ? ['merge', '--no-edit', op.name] : null;
    case 'git-rebase': return REF.test(op.onto) ? ['rebase', op.onto] : null;
    case 'git-abort': return ['merge', 'rebase', 'cherry-pick', 'revert'].includes(op.what) ? [op.what, '--abort'] : null;
    case 'git-fetch': return ['fetch', '--all', '--prune'];
    case 'git-pull': return ['pull', '--ff-only'];
    case 'git-push': return ['push', REF.test(op.remote ?? 'rad') ? (op.remote ?? 'rad') : 'rad', ...(op.branch && REF.test(op.branch) ? [op.branch] : [])];
    case 'git-push-current': return ['push', ...(op.force ? ['--force-with-lease'] : [])];
    case 'git-push-patch': return ['push', 'rad', 'HEAD:refs/patches'];
    case 'git-stash-list': return ['stash', 'list', '--format=%gd%x1f%at%x1f%s'];
    case 'git-stash-push': return ['stash', 'push', '--include-untracked', ...(typeof op.message === 'string' && op.message.length < 500 ? ['-m', op.message] : [])];
    case 'git-stash-pop': return /^stash@\{\d{1,4}\}$/.test(op.ref ?? 'stash@{0}') ? ['stash', 'pop', op.ref ?? 'stash@{0}'] : null;
    case 'git-stash-drop': return /^stash@\{\d{1,4}\}$/.test(op.ref) ? ['stash', 'drop', op.ref] : null;
    case 'git-tags': return ['tag', '--list', '--format=%(refname:short)%1f%(objectname)%1f%(subject)%1f%(*objectname)'];
    case 'git-tag-create': return REF.test(op.name) ? ['tag', ...(op.message ? ['-a', op.name, '-m', String(op.message).slice(0, 2000)] : [op.name]), ...(op.oid && OID.test(op.oid) ? [op.oid] : [])] : null;
    case 'git-tag-delete': return REF.test(op.name) ? ['tag', '-d', op.name] : null;
    case 'git-cherry-pick': return OID.test(op.oid) ? ['cherry-pick', op.oid] : null;
    case 'git-revert': return OID.test(op.oid) ? ['revert', '--no-edit', op.oid] : null;
    case 'git-blame': { const f = inRepo(dir, op.file); return f ? ['blame', '--line-porcelain', '--', f] : null; }
    case 'git-diff': { const f = op.file ? inRepo(dir, op.file) : ''; if (f === null) return null; return ['diff', ...(op.staged ? ['--cached'] : []), ...(op.from && OID.test(op.from) ? [op.from] : []), ...(op.to && OID.test(op.to) ? [op.to] : []), ...(f ? ['--', f] : [])]; }
    case 'git-show': return OID.test(op.oid) ? ['show', '--stat', '--patch', op.oid] : null;
    case 'git-worktrees': return ['worktree', 'list', '--porcelain'];
    case 'git-worktree-add': return NAME.test(op.name) && REF.test(op.branch) ? ['worktree', 'add', join('..', `${op.name}`), op.branch] : null;
    case 'git-submodules': return ['submodule', 'status', '--recursive'];
    case 'git-submodule-update': return ['submodule', 'update', '--init', '--recursive'];
    case 'git-remotes': return ['remote', '-v'];
    default: return null;
  }
}

export async function workingCopies() {
  await mkdir(WORKSPACE, { recursive: true });
  const out = [];
  for (const name of await readdir(WORKSPACE)) {
    const dir = join(WORKSPACE, name);
    try {
      if (!(await stat(join(dir, '.git'))).isDirectory() && !(await stat(join(dir, '.git'))).isFile()) continue;
    } catch { continue; }
    const rid = await run('rad', ['.'], dir, undefined, 10_000);
    const head = await run('git', ['rev-parse', '--abbrev-ref', 'HEAD'], dir, undefined, 10_000);
    out.push({ name, rid: rid.ok ? rid.output.trim() : '', branch: head.ok ? head.output.trim() : '' });
  }
  return out;
}

export async function runGit(op) {
  if (op.op === 'git-workspaces') return { ok: true, output: JSON.stringify(await workingCopies()) };
  if (op.op === 'git-checkout-rid') {
    if (!/^rad:z[1-9A-HJ-NP-Za-km-z]{20,60}$/.test(op.rid)) return { ok: false, output: '', error: 'Not a repository id.' };
    await mkdir(WORKSPACE, { recursive: true });
    return run('rad', ['checkout', op.rid], WORKSPACE, undefined, 300_000);
  }
  if (op.op === 'git-init') {
    if (typeof op.name !== 'string' || !NAME.test(op.name)) return { ok: false, output: '', error: 'Give the folder a name of letters, digits, dots, dashes or underscores.' };
    const target = safePath(op.name);
    if (!target || target === WORKSPACE) return { ok: false, output: '', error: 'That folder is not in the workspace.' };
    await mkdir(target, { recursive: true });
    const branch = typeof op.branch === 'string' && REF.test(op.branch) ? op.branch : 'main';
    return run('git', ['init', '-b', branch], target);
  }
  const dir = safePath(op.dir);
  if (!dir || dir === WORKSPACE) return { ok: false, output: '', error: 'That folder is not a working copy in the workspace.' };
  if (op.op.startsWith('lfs-')) return (await import('./cheap-lfs.mjs')).runLfs(op, dir);
  if (op.op === 'git-rad-init') {
    if (typeof op.name !== 'string' || !/^[A-Za-z0-9._-]{1,100}$/.test(op.name)) return { ok: false, output: '', error: 'Give the repository a name of letters, digits, dots, dashes or underscores.' };
    const desc = typeof op.description === 'string' ? op.description.slice(0, 500) : '';
    const branch = typeof op.branch === 'string' && REF.test(op.branch) ? op.branch : 'main';
    return run('rad', ['init', '--name', op.name, '--description', desc, '--default-branch', branch, op.private ? '--private' : '--public', '--no-confirm'], dir, undefined, 300_000);
  }
  if (op.op === 'git-rad-remote-list') return run('rad', ['remote', 'list'], dir);
  if (op.op === 'git-rad-remote-add') {
    if (!/^(did:key:)?z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}$/.test(op.nid ?? '')) return { ok: false, output: '', error: 'Not a node id.' };
    return run('rad', ['remote', 'add', op.nid, ...(typeof op.name === 'string' && NAME.test(op.name) ? ['--name', op.name] : [])], dir);
  }
  if (op.op === 'git-rad-remote-rm') return NAME.test(op.name ?? '') ? run('rad', ['remote', 'rm', op.name], dir) : { ok: false, output: '', error: 'Not a remote name.' };
  const args = gitArgs(op, dir);
  if (!args) return { ok: false, output: '', error: 'That Git action is not allowed.' };
  const r = await run('git', args, dir, op.op === 'git-commit' ? op.message : undefined);
  // Pushing to rad can open or update patches; refresh the patch list the browser reads.
  if (r.ok && (op.op === 'git-push-patch' || op.op === 'git-push' || op.op === 'git-push-current')) await run('rad', ['patch', 'cache'], dir, undefined, 60_000);
  return r;
}
