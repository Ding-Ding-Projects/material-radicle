// Splitting a Git repository whose history is too big for one Radicle fetch.
//
// Method: history ranges carried as Git bundles. The first-parent history of the branch is cut
// into ranges; each range becomes one bundle file (`git bundle create`), which holds only the
// objects that range adds and names the commit before it as a prerequisite. Every bundle is kept
// under the part size, and each goes into its own part repository as an ordinary file. Joining
// fetches the parts, checks them against the manifest and unbundles them in order into a new
// repository, which then has the full history, every branch and every tag.
//
// Limits, honestly:
//  - Sizes are estimated with `git rev-list --disk-usage` and then measured on the real bundle;
//    a range whose bundle comes out too big is cut smaller.
//  - One commit cannot be cut. If a single first-parent step (a commit, or a merge with its side
//    branch) adds more than one part of data, for example one huge file, the split is refused and
//    names that commit. Move such files out first, for example with Cheap LFS.
//  - Branches and tags not reachable from the main branch all go into the last bundle; if they
//    are big together, that bundle can be too big and the split is refused.
//  - The joined repository is a normal Git repository; it is not the part repositories' history.
//    People fetch the master and the parts, then join, rather than `rad clone` the original.
import { mkdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { run as defaultRun } from './git.mjs';
import { partName, hashFile, makeManifest, checkParts } from './split-parts.mjs';
import { createHash } from 'node:crypto';

const git = (run, dir, args, timeout = 900_000) => run('git', args, dir, undefined, timeout);

async function out(run, dir, args, what) {
  const r = await git(run, dir, args);
  if (!r.ok) throw new Error(`${what}: ${r.error}`);
  return r.output;
}

/**
 * Plans and writes the bundles for `dir` (a working copy or bare repository) into `outDir`.
 * Returns parts ({ index, file, size, sha256, from, to }) ready for split-radicle's publish.
 */
export async function splitGitHistory(dir, outDir, { partSize, ref = 'HEAD', run = defaultRun } = {}) {
  await mkdir(outDir, { recursive: true });
  const tip = (await out(run, dir, ['rev-parse', '--verify', `${ref}^{commit}`], 'The branch to split was not found')).trim();
  const line = (await out(run, dir, ['rev-list', '--first-parent', '--reverse', tip], 'Could not list the history')).split('\n').filter(Boolean);
  const usage = async (to, from) => Number((await out(run, dir, ['rev-list', '--objects', '--disk-usage', to, ...(from ? ['--not', from] : [])], 'Could not measure the history')).trim()) || 0;
  const parts = [];
  let from = null;
  let start = 0;
  // Leave room in each part for what a bundle adds around the objects (its ref list and pack header).
  const budget = Math.floor(partSize * 0.9);
  while (start < line.length) {
    // The furthest commit whose range from `from` is estimated to fit.
    let lo = start, hi = line.length - 1, best = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if ((await usage(line[mid], from)) <= budget) { best = mid; lo = mid + 1; } else hi = mid - 1;
    }
    if (best < 0) throw new Error(`Commit ${line[start].slice(0, 12)} alone adds more than one part can hold (${partSize} bytes). Move its large files out first, for example with Cheap LFS, then split again.`);
    for (let to = best; ; ) {
      const index = parts.length;
      const file = join(outDir, partName(index));
      await rm(file, { force: true });
      const refName = `refs/material-radicle-split/${index + 1}`;
      await out(run, dir, ['update-ref', refName, line[to]], 'Could not mark the range');
      // The last bundle carries every branch and tag; earlier ones carry one marker ref.
      const what = to === line.length - 1 ? ['--branches', '--tags', refName] : [refName];
      const made = await git(run, dir, ['bundle', 'create', file, ...what, ...(from ? [`^${from}`] : [])]);
      await git(run, dir, ['update-ref', '-d', refName]);
      if (!made.ok) throw new Error(`Could not write a bundle: ${made.error}`);
      const { size, sha256 } = await hashFile(file);
      if (size <= partSize) { parts.push({ index, file, size, sha256, from, to: line[to] }); break; }
      await rm(file, { force: true });
      if (to === start) throw new Error(`Commit ${line[start].slice(0, 12)} alone makes a bundle bigger than one part. Move its large files out first, then split again.`);
      to = start + Math.floor((to - start) / 2);
    }
    from = parts[parts.length - 1].to;
    start = line.indexOf(from) + 1;
  }
  return parts;
}

/** The manifest for a split history. */
export function gitManifest(name, partSize, parts) {
  const h = createHash('sha256');
  for (const p of parts) h.update(p.sha256);
  // For history the "total" is over the part hashes: there is no single joined file.
  return makeManifest({ kind: 'git-history', name, partSize, total: { size: parts.reduce((n, p) => n + p.size, 0), sha256: h.digest('hex') }, parts, extra: { method: 'bundles', ranges: parts.map((p) => ({ from: p.from, to: p.to })) } });
}

/** Joins bundles back into a new bare repository at `dest`, after checking every part. */
export async function joinGitHistory(manifest, files, dest, { run = defaultRun } = {}) {
  const problems = await checkParts(manifest, files);
  if (problems.length) { const e = new Error(problems.join(' ')); e.problems = problems; throw e; }
  if (await stat(dest).catch(() => null)) throw new Error('The folder to join into already exists.');
  await mkdir(dest, { recursive: true });
  await out(run, dest, ['init', '-q', '--bare'], 'Could not start the repository');
  for (const [i, f] of files.entries()) {
    await out(run, dest, ['bundle', 'verify', '-q', f], `Part ${i + 1} is not a usable bundle, or an earlier part is missing`);
    await out(run, dest, ['fetch', '-q', f, '+refs/heads/*:refs/heads/*', '+refs/tags/*:refs/tags/*', '+refs/material-radicle-split/*:refs/material-radicle-split/*'], `Could not take in part ${i + 1}`);
  }
  for (const r of (await out(run, dest, ['for-each-ref', '--format=%(refname)', 'refs/material-radicle-split/'], 'Could not list refs')).split('\n').filter(Boolean)) await git(run, dest, ['update-ref', '-d', r]);
  // HEAD points at the branch the history came from, so a clone checks it out.
  const heads = (await out(run, dest, ['for-each-ref', '--format=%(refname)', 'refs/heads/'], 'Could not list branches')).split('\n').filter(Boolean);
  const head = [manifest.branch && `refs/heads/${manifest.branch}`, 'refs/heads/main', 'refs/heads/master'].find((h) => h && heads.includes(h)) ?? heads[0];
  if (head) await git(run, dest, ['symbolic-ref', 'HEAD', head]);
  return dest;
}

/**
 * For the GitHub sync: what to do with a repository. Below the limit it fits as is; above it,
 * the history is split into bundles. `publish` is split-radicle's publish, already set up.
 */
export async function splitRepositoryForRadicle({ dir, name, limit, partSize, workDir, run = defaultRun }) {
  const size = Number((await out(run, dir, ['rev-list', '--objects', '--all', '--disk-usage'], 'Could not measure the repository')).trim()) || 0;
  if (size <= partSize && size <= limit) return { split: false, size };
  const parts = await splitGitHistory(dir, workDir, { partSize, run });
  return { split: true, size, parts, manifest: gitManifest(name, partSize, parts) };
}

/**
 * Everything the GitHub sync needs for a repository over the limit, in one call: measures it,
 * splits its history into bundles under the part size, publishes the part repositories and the
 * master (clear manifest; repository names and sizes are visible anyway), and says where they are.
 * `state` and `save` are the caller's journal entry, so a crash resumes at the part that did not
 * finish. Answers { split: false } when the repository fits in one fetch as it is.
 */
export async function publishGitSplit({ dir, name, visibility = 'public', allow = [], workRoot, state, save, limit, partSize, run = defaultRun, onStep }) {
  const { fetchLimit, partSizeFor, masterFiles } = await import('./split-parts.mjs');
  const { radicleParts } = await import('./split-radicle.mjs');
  limit ??= await fetchLimit();
  partSize = partSizeFor(limit, partSize);
  const plan = await splitRepositoryForRadicle({ dir, name, limit, partSize, workDir: join(workRoot, 'bundles'), run });
  if (!plan.split) return plan;
  state.parts ??= [];
  const result = await radicleParts({ workRoot: join(workRoot, 'repos'), run }).publish({
    name, description: `Git history of ${name}, in ${plan.parts.length} parts`, visibility, allow, parts: plan.parts, state, save, onStep,
    masterFiles: (rids) => masterFiles(gitManifest(name, partSize, plan.parts.map((p, i) => ({ ...p, rid: rids[i] })))),
  });
  return { split: true, size: plan.size, master: result.master, parts: result.parts };
}
