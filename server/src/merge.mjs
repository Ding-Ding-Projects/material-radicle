// Guided patch merge in the repository's working copy: refuse when it has uncommitted changes,
// fetch, check out the default branch, merge the revision, push to rad, and undo on failure.
import { join } from 'node:path';
import { run, workingCopies, WORKSPACE } from './git.mjs';

const RAD = process.env.RAD_BIN ?? 'rad';
const RID = /^rad:z[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const OID = /^[0-9a-f]{7,64}$/;
const REF = /^(?!-)(?!.*\.\.)(?!.*\/\/)(?!\/)(?!.*\/$)[A-Za-z0-9._\-/]{1,200}$/;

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

  const fetched = await step('fetch from rad', git('fetch', 'rad'));
  if (!fetched.ok) return fail(`Could not fetch: ${fetched.error}`);

  // A revision from someone else may not be in the working copy yet; rad brings it in.
  const present = async () => (await git('cat-file', '-e', `${op.oid}^{commit}`)).ok;
  if (!(await present())) {
    const got = await step('get the patch revision', exec(RAD, ['patch', 'checkout', op.id, '--revision', op.revision, '--force'], dir));
    if (!got.ok || !(await present())) {
      if (was && was !== 'HEAD') await git('switch', was);
      return fail(`The patch commit is not available in the working copy. ${got.error ?? ''}`.trim());
    }
  }

  const switched = await step(`check out ${op.branch}`, git('switch', op.branch));
  if (!switched.ok) return fail(`Could not check out ${op.branch}: ${switched.error}`);
  const restore = async () => { if (was && was !== 'HEAD' && was !== op.branch) await step(`go back to ${was}`, git('switch', was)); };

  if ((await git('rev-parse', '--abbrev-ref', '@{upstream}')).ok) {
    const updated = await step(`bring ${op.branch} up to date`, git('merge', '--ff-only', '@{upstream}'));
    if (!updated.ok) {
      await restore();
      return fail(`${op.branch} and Radicle have both moved on. Sort that out on the Git page, then merge again.`);
    }
  }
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
