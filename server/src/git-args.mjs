// The allow list: each operation turned into git arguments, with every value checked. Operations
// that need more than one git command live in git-changes.mjs.
import { join } from 'node:path';
import { isName, isOid, isRef, isRemoteUrl, isRev, isStashRef, repoFile } from './git-safe.mjs';

export const LOG_FORMAT = '%H%x1f%P%x1f%an%x1f%ae%x1f%at%x1f%D%x1f%s';
export const PLAIN_DIFF = ['--no-ext-diff', '--no-textconv', '--no-color', '--src-prefix=a/', '--dst-prefix=b/'];
const OPERATIONS = ['merge', 'rebase', 'cherry-pick', 'revert'];
const count = (v, fallback, max) => Math.min(Math.max(Math.trunc(Number(v)) || fallback, 1), max);
const words = (v, max) => typeof v === 'string' && v.trim() !== '' && v.length <= max && !v.includes('\0');

/** Every path in the list checked, or null if the list is empty, too long or has a bad entry. */
export function repoFiles(dir, list) {
  if (!Array.isArray(list) || !list.length || list.length > 2000) return null;
  const out = list.map((f) => repoFile(dir, f));
  return out.includes(null) ? null : out;
}

/** Turns an operation into git arguments, or null if it is not allowed. */
export function gitArgs(op, dir) {
  const withFiles = (head) => { const f = repoFiles(dir, op.files); return f ? [...head, '--', ...f] : null; };
  switch (op.op) {
    case 'git-status': return ['status', '--porcelain=v2', '--branch', '--untracked-files=all', '-z'];
    case 'git-stage': return withFiles(['add', '-A']);
    case 'git-unstage': return withFiles(['reset', '-q']);
    case 'git-discard': return withFiles(['restore', '--worktree']);
    case 'git-commit': return words(op.message, 20_000) ? ['commit', ...(op.amend ? ['--amend'] : []), '-F', '-'] : null;
    case 'git-log': {
      const head = ['log', '--date-order', `--max-count=${count(op.limit, 200, 2000)}`, '--decorate=short', `--format=${LOG_FORMAT}`];
      if (op.grep !== undefined) { if (!words(op.grep, 200)) return null; head.push('--regexp-ignore-case', '--fixed-strings', `--grep=${op.grep}`); }
      if (op.file !== undefined) { const f = repoFile(dir, op.file); return f ? [...head, '--follow', '--', f] : null; }
      return [...head, '--exclude=refs/stash', '--exclude=refs/notes/*', '--all', '--'];
    }
    case 'git-branches': return ['branch', '--all', '--format=%(refname:short)%1f%(objectname)%1f%(upstream:short)%1f%(upstream:track)%1f%(HEAD)%1f%(refname)%1f%(contents:subject)'];
    case 'git-branch-create': {
      if (!isRef(op.name) || (op.from !== undefined && op.from !== '' && !isRev(op.from))) return null;
      return [...(op.noSwitch ? ['branch'] : ['switch', '-c']), op.name, ...(op.from ? [op.from] : [])];
    }
    case 'git-branch-rename': return isRef(op.name) && isRef(op.to) ? ['branch', '-m', op.name, op.to] : null;
    case 'git-branch-upstream': {
      if (!isRef(op.name)) return null;
      if (!op.upstream) return ['branch', '--unset-upstream', op.name];
      return isRef(op.upstream) ? ['branch', `--set-upstream-to=${op.upstream}`, op.name] : null;
    }
    case 'git-switch': return isRef(op.name) ? ['switch', ...(op.track ? ['--track'] : []), op.name] : null;
    case 'git-switch-commit': return isOid(op.oid) ? ['switch', '--detach', op.oid] : null;
    case 'git-branch-delete': return isRef(op.name) ? ['branch', op.force ? '-D' : '-d', op.name] : null;
    case 'git-merge': return isRef(op.name) ? ['merge', '--no-edit', ...(op.noFf ? ['--no-ff'] : []), op.name] : null;
    case 'git-rebase': return isRev(op.onto) ? ['rebase', op.onto] : null;
    case 'git-abort': return OPERATIONS.includes(op.what) ? [op.what, '--abort'] : null;
    case 'git-continue': return OPERATIONS.includes(op.what) ? [op.what, '--continue'] : null;
    case 'git-skip': return OPERATIONS.includes(op.what) && op.what !== 'merge' ? [op.what, '--skip'] : null;
    case 'git-reset': return isOid(op.oid) && ['soft', 'mixed', 'hard'].includes(op.mode) ? ['reset', `--${op.mode}`, op.oid, '--'] : null;
    case 'git-fetch': return ['fetch', '--all', '--prune'];
    case 'git-pull': return ['pull', ...(op.mode === 'rebase' ? ['--rebase'] : op.mode === 'merge' ? ['--no-rebase', '--no-edit'] : ['--ff-only'])];
    case 'git-push': {
      const remote = op.remote ?? 'rad';
      // A leading + in a refspec means force, so it is not taken as part of a branch name.
      if (!isRef(remote) || (op.branch && (!isRef(op.branch) || op.branch.startsWith('+'))) || (op.tag && !isRef(op.tag))) return null;
      return ['push', ...(op.setUpstream ? ['--set-upstream'] : []), remote, ...(op.tag ? [`refs/tags/${op.tag}`] : op.branch ? [op.branch] : [])];
    }
    case 'git-push-current': return ['push', ...(op.force ? ['--force-with-lease'] : [])];
    case 'git-push-patch': return ['push', 'rad', 'HEAD:refs/patches'];
    case 'git-stash-list': return ['stash', 'list', '--format=%gd%x1f%at%x1f%s'];
    case 'git-stash-push': return ['stash', 'push', '--include-untracked', ...(words(op.message, 500) ? ['-m', op.message] : [])];
    case 'git-stash-pop': return isStashRef(op.ref ?? 'stash@{0}') ? ['stash', 'pop', op.ref ?? 'stash@{0}'] : null;
    case 'git-stash-apply': return isStashRef(op.ref) ? ['stash', 'apply', op.ref] : null;
    case 'git-stash-drop': return isStashRef(op.ref) ? ['stash', 'drop', op.ref] : null;
    case 'git-stash-show': return isStashRef(op.ref) ? ['stash', 'show', '--patch', '--include-untracked', ...PLAIN_DIFF, op.ref] : null;
    case 'git-tags': return ['tag', '--list', '--sort=-creatordate', '--format=%(refname:short)%1f%(objectname)%1f%(subject)%1f%(*objectname)%1f%(creatordate:unix)'];
    case 'git-tag-create': {
      if (!isRef(op.name) || (op.oid && !isOid(op.oid))) return null;
      return ['tag', ...(op.message ? ['-a', op.name, '-m', String(op.message).slice(0, 2000)] : [op.name]), ...(op.oid ? [op.oid] : [])];
    }
    case 'git-tag-delete': return isRef(op.name) ? ['tag', '-d', op.name] : null;
    case 'git-cherry-pick': return isOid(op.oid) ? ['cherry-pick', ...(op.mainline ? ['-m', '1'] : []), op.oid] : null;
    case 'git-revert': return isOid(op.oid) ? ['revert', '--no-edit', ...(op.mainline ? ['-m', '1'] : []), op.oid] : null;
    case 'git-blame': {
      const f = repoFile(dir, op.file);
      if (!f || (op.oid && !isOid(op.oid))) return null;
      return ['blame', '--line-porcelain', '--no-textconv', ...(op.oid ? [op.oid] : []), '--', f];
    }
    case 'git-diff': {
      const f = op.file ? repoFile(dir, op.file) : '';
      if (f === null || (op.from && !isRev(op.from)) || (op.to && !isRev(op.to))) return null;
      return ['diff', ...PLAIN_DIFF, ...(op.staged ? ['--cached'] : []), ...(op.from ? [op.from] : []), ...(op.to ? [op.to] : []), '--', ...(f ? [f] : [])];
    }
    // Header fields separated by NUL, then the patch against the first parent.
    case 'git-show': return isOid(op.oid) ? ['show', ...PLAIN_DIFF, '--format=%H%x00%P%x00%an%x00%ae%x00%at%x00%cn%x00%ct%x00%D%x00%B%x00', '--diff-merges=first-parent', '--patch', '--find-renames', op.oid, '--'] : null;
    case 'git-reflog': return ['reflog', 'show', `--max-count=${count(op.limit, 200, 1000)}`, '--format=%H%x1f%gd%x1f%gs%x1f%at', 'HEAD', '--'];
    case 'git-clean-preview': return ['ls-files', '-z', '--others', '--directory', '--no-empty-directory', ...(op.ignored ? [] : ['--exclude-standard'])];
    case 'git-clean': return withFiles(['clean', '-f', '-d', ...(op.ignored ? ['-x'] : [])]);
    case 'git-worktrees': return ['worktree', 'list', '--porcelain'];
    case 'git-worktree-add': {
      if (!isName(op.name) || !isRef(op.branch)) return null;
      return ['worktree', 'add', ...(op.create ? ['-b', op.branch, join('..', op.name)] : [join('..', op.name), op.branch])];
    }
    case 'git-worktree-remove': return isName(op.name) ? ['worktree', 'remove', ...(op.force ? ['--force'] : []), join('..', op.name)] : null;
    case 'git-submodules': return ['submodule', 'status', '--recursive'];
    case 'git-submodule-update': return ['submodule', 'update', '--init', '--recursive'];
    case 'git-submodule-sync': return ['submodule', 'sync', '--recursive'];
    case 'git-remotes': return ['remote', '-v'];
    case 'git-remote-add': return isName(op.name) && isRemoteUrl(op.url) ? ['remote', 'add', op.name, op.url] : null;
    case 'git-remote-url': return isName(op.name) && isRemoteUrl(op.url) ? ['remote', 'set-url', op.name, op.url] : null;
    case 'git-remote-rename': return isName(op.name) && isName(op.to) ? ['remote', 'rename', op.name, op.to] : null;
    case 'git-remote-remove': return isName(op.name) ? ['remote', 'remove', op.name] : null;
    default: return null;
  }
}
