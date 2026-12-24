// Repositories too big for one Radicle fetch. A Radicle node accepts at most 500 MiB in one fetch
// (node config limits.fetchPackReceive, 500 MiB by default), so a bigger repository cannot be
// cloned from the network in one piece. The shared splitting module, with its master repository
// that lists the parts, will fill in splitRepository. Until then the GitHub sync marks such a
// repository "needs split" and leaves it alone.

/** The most one fetch takes, in bytes. SYNC_FETCH_LIMIT_MIB changes it for a node set up otherwise. */
export const FETCH_LIMIT = (() => {
  const mib = Number(process.env.SYNC_FETCH_LIMIT_MIB);
  return (Number.isFinite(mib) && mib > 0 ? mib : 500) * 1024 * 1024;
})();

/** Whether a repository of this many bytes is over the limit of one fetch. */
export const needsSplit = (bytes, limit = FETCH_LIMIT) => Number.isFinite(bytes) && bytes > limit;

/**
 * Splits one repository into part repositories under the fetch limit, with a master repository
 * that lists them (publishGitSplit in split-git.mjs). `repo` is { fullName, name, private,
 * defaultBranch, bytes }, `dir` the local Git copy. `ctx.state` is the queue entry's own record and
 * `ctx.save` writes the queue, so a crash part way resumes at the part that did not finish.
 * Private repositories make private parts and a private master, shared only with `ctx.allow`.
 * Answers { handled: true, rid, parts } or { handled: false, reason }.
 */
export async function splitRepository(repo, dir, ctx = {}) {
  if (!dir) return { handled: false, reason: 'The repository has to be fetched before it can be split.' };
  const { publishGitSplit } = await import('./split-git.mjs');
  const { join } = await import('node:path');
  const state = ctx.state ?? {};
  try {
    const r = await publishGitSplit({ dir, name: repo.name, visibility: repo.private ? 'private' : 'public', allow: ctx.allow ?? [], workRoot: join(dir, '..', `${repo.name}.split`), state, save: ctx.save ?? (async () => {}), limit: ctx.limit });
    if (!r.split) return { handled: false, fits: true, reason: 'It fits in one fetch after all.' };
    return { handled: true, rid: r.master, parts: r.parts.length };
  } catch (e) {
    return { handled: false, reason: `Splitting stopped: ${String(e.message ?? e).slice(0, 300)}` };
  }
}
