// Guided patch merge in the repository's working copy: refuse when it has uncommitted changes,
// fetch, check out the default branch, merge the revision, push to rad, and undo on failure.
import { lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { run, workingCopies, WORKSPACE } from './git.mjs';

const RAD = process.env.RAD_BIN ?? 'rad';
const RID = /^rad:z[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const OID = /^[0-9a-f]{7,64}$/;
const REF = /^(?!-)(?!.*\.\.)(?!.*\/\/)(?!\/)(?!.*\/$)[A-Za-z0-9._\-/]{1,200}$/;

// Git replaces ignored files without asking, so a patch that brings a file of the same name would
// destroy the local one. Returns the added paths where something untracked is in the way.
async function inTheWay(git, dir, added) {
  const found = [];
  for (const path of added) {
    const parts = path.split('/');
    for (let n = 1; n <= parts.length; n++) {
      const part = parts.slice(0, n).join('/');
      const there = await lstat(join(dir, part)).catch(() => null);
      if (!there) break;
      if (there.isDirectory() && n < parts.length) continue;
      // The host reads paths literally by default; this check needs the case-insensitive form.
      const untracked = await git('--no-literal-pathspecs', 'ls-files', '--others', '-z', '--', `:(top,literal,icase)${part}`);
      if (!untracked.ok || untracked.output) found.push(part);
      break;
    }
  }
  return found;
}

export async function mergePatch(op, deps = {}) {
  const exec = deps.run ?? run;
  const copies = deps.copies ?? workingCopies;
  const workspace = deps.workspace ?? WORKSPACE;
  if (!RID.test(op.rid ?? '') || !OID.test(op.id ?? '') || !OID.test(op.revision ?? '') || !OID.test(op.oid ?? '') || !REF.test(op.branch ?? '')) {
    return { ok: false, output: '', error: 'That action is not allowed.' };
  }
  const copy = (await copies()).find((w) => w.rid === op.rid);
  if (!copy) return { ok: false, output: '', error: 'Check this repository out on the Git page first, then merge the patch.' };
  const dir = join(workspace, copy.name);
  const log = [];
  const git = (...args) => exec('git', args, dir);
  const fail = (error) => ({ ok: false, output: log.join('\n'), error });
  const step = async (label, result) => {
    const r = await result;
    log.push(`${r.ok ? 'done  ' : 'failed'}  ${label}`);
    return r;
  };

  const status = await git('status', '--porcelain', '--untracked-files=all');
  if (!status.ok) return fail(status.error);
  if (status.output.trim()) return fail('The working copy has uncommitted changes. Commit or stash them on the Git page first.');
  for (const head of ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'REBASE_HEAD']) {
    if ((await git('rev-parse', '-q', '--verify', head)).ok) return fail('The working copy is in the middle of another operation. Finish or abort it first.');
  }
  const was = (await git('rev-parse', '--abbrev-ref', 'HEAD')).output.trim();
  const wasAt = (await git('rev-parse', 'HEAD')).output.trim();
  const goBack = () => (was === 'HEAD'
    ? step(`go back to ${wasAt.slice(0, 7)}`, git('switch', '--no-overwrite-ignore', '--detach', wasAt))
    : step(`go back to ${was}`, git('switch', '--no-overwrite-ignore', was)));

  const fetched = await step('fetch from rad', git('fetch', 'rad'));
  if (!fetched.ok) return fail(`Could not fetch: ${fetched.error}`);

  // A revision from someone else may not be in the working copy yet; rad brings it in.
  const present = async () => (await git('cat-file', '-e', `${op.oid}^{commit}`)).ok;
  if (!(await present())) {
    const got = await step('get the patch revision', exec(RAD, ['patch', 'checkout', op.id, '--revision', op.revision, '--force'], dir));
    if (!got.ok || !(await present())) {
      await goBack();
      return fail(`The patch commit is not available in the working copy. ${got.error ?? ''}`.trim());
    }
  }

  const switched = await step(`check out ${op.branch}`, git('switch', '--no-overwrite-ignore', op.branch));
  if (!switched.ok) {
    await goBack();
    return fail(`Could not check out ${op.branch}: ${switched.error}`);
  }
  const restore = async () => { if (was !== op.branch) await goBack(); };
  const stop = async (error) => { await restore(); return fail(error); };

  // Compare with rad itself, whatever the upstream is: the push goes there.
  const onRad = `refs/remotes/rad/${op.branch}`;
  if ((await git('rev-parse', '-q', '--verify', onRad)).ok) {
    const ahead = await git('rev-list', '--count', `${onRad}..HEAD`);
    if (!ahead.ok) return stop(ahead.error);
    if (ahead.output.trim() !== '0') {
      return stop(`${op.branch} has commits that are not on Radicle yet (${ahead.output.trim()}), and merging would publish them too. Push them or move them to another branch on the Git page, then merge again.`);
    }
    const updated = await step(`bring ${op.branch} up to date`, git('merge', '--ff-only', '--no-overwrite-ignore', onRad));
    if (!updated.ok) return stop(`Could not bring ${op.branch} up to date: ${updated.error}`);
  }

  const added = await git('diff', '--name-only', '-z', '--no-renames', '--diff-filter=A', 'HEAD', op.oid);
  if (!added.ok) return stop(added.error);
  const lost = await inTheWay(git, dir, added.output.split('\0').filter(Boolean));
  if (lost.length) return stop(`The patch would overwrite files that are only on this computer: ${lost.slice(0, 5).join(', ')}. Move them away, then merge again.`);

  const before = (await git('rev-parse', 'HEAD')).output.trim();

  const merged = await step('merge the patch', git('merge', '--no-edit', op.oid));
  if (!merged.ok) {
    await git('merge', '--abort');
    log.push('the merge was aborted and the working copy is unchanged');
    await restore();
    return fail(`The patch conflicts with ${op.branch}. Resolve it on a branch from the Git page and push a new revision. ${merged.error ?? ''}`.trim());
  }

  const pushed = await step(`push ${op.branch} to rad`, git('push', 'rad', op.branch));
  if (!pushed.ok) {
    // --keep never throws away uncommitted work; the only commits removed are the ones made here.
    await step('undo the merge', git('reset', '--keep', before));
    await restore();
    return fail(`The push failed, so the merge was undone: ${pushed.error}`);
  }
  await exec(RAD, ['patch', 'cache'], dir);
  await restore();
  return { ok: true, output: log.join('\n') };
}
