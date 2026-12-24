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
 * Splits one repository into part repositories under the fetch limit, with a master repository.
 * `repo` is { fullName, name, private, defaultBranch, bytes }, `dir` the local Git copy.
 * Answers { handled: true, rid, parts } once the splitter exists; for now it always answers
 * { handled: false, reason } and the sync leaves the repository marked "needs split".
 */
export async function splitRepository(repo, dir) { // eslint-disable-line no-unused-vars
  return { handled: false, reason: 'Splitting big repositories is not built yet. This one waits until it is.' };
}
