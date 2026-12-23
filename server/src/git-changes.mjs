// Actions that take more than one git command: diffs of single files, staging by hunk or line,
// the state of a half-finished merge or rebase, and resolving conflicts.
import { isUtf8 } from 'node:buffer';
import { lstat, readFile, readlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PLAIN_DIFF } from './git-args.mjs';
import { buildPatch, parseDiff } from './git-patch.mjs';
import { repoFile } from './git-safe.mjs';
import { run } from './git.mjs';

const MAX_EDIT = 100_000;
const no = (error) => ({ ok: false, output: '', error });
const json = (value) => ({ ok: true, output: JSON.stringify(value) });
const AREAS = ['unstaged', 'staged', 'untracked'];

/** The diff of one file in one area, as text. */
async function fileDiff(dir, file, area, encoding) {
  if (area === 'untracked') {
    // git exits with 1 when the files differ, which here is the normal case.
    const r = await run('git', ['diff', '--no-index', ...PLAIN_DIFF, '--', '/dev/null', file], dir);
    return r.output ? { ok: true, output: r.output } : r;
  }
  return run('git', ['diff', ...PLAIN_DIFF, '-U3', '--no-renames', ...(area === 'staged' ? ['--cached'] : []), '--', file], dir, undefined, undefined, encoding);
}

async function diffFile(op, dir) {
  const file = repoFile(dir, op.file);
  if (!file || !AREAS.includes(op.area)) return no('That file is not in the working copy.');
  if (op.area === 'untracked') {
    const s = await lstat(join(dir, file)).catch(() => null);
    if (!s) return no('That file is no longer there.');
    if (s.isSymbolicLink()) return { ok: true, output: `Symbolic link to ${await readlink(join(dir, file))}\n` };
  }
  return fileDiff(dir, file, op.area);
}

/** Stage, unstage or discard one hunk, or chosen lines of it. */
async function applyLines(op, dir) {
  const file = repoFile(dir, op.file);
  if (!file) return no('That file is not in the working copy.');
  if (!['stage', 'unstage', 'discard'].includes(op.action)) return no('That Git action is not allowed.');
  const lines = op.lines === undefined || op.lines === null ? null : op.lines;
  if (lines !== null && !(Array.isArray(lines) && lines.length && lines.length <= 100_000 && lines.every(Number.isInteger))) return no('Choose at least one changed line.');
  if (!Number.isInteger(op.hunk) || op.hunk < 0) return no('That part of the file was not found.');
  // Read and applied as latin1, which keeps every byte of a file that is not UTF-8.
  const d = await fileDiff(dir, file, op.action === 'unstage' ? 'staged' : 'unstaged', 'latin1');
  if (!d.ok) return d;
  const diff = parseDiff(d.output);
  const hunk = diff.hunks[op.hunk];
  // Refuse if the file changed since the page showed it, so the wrong lines are never touched.
  if (!hunk || Buffer.from([hunk.header, ...hunk.lines].join('\n'), 'latin1').toString('utf8') !== op.expect) return no('The file changed since this page was drawn. Reload the diff and choose again.');
  const patch = buildPatch(diff, op.hunk, lines, op.action !== 'stage');
  if (!patch) return no('Choose at least one changed line.');
  const args = ['apply', '--whitespace=nowarn', ...(op.action === 'discard' ? [] : ['--cached']), ...(op.action === 'stage' ? [] : ['-R']), '-'];
  return run('git', args, dir, patch, undefined, 'latin1');
}

async function gitDirOf(dir) {
  const r = await run('git', ['rev-parse', '--absolute-git-dir'], dir);
  return r.ok ? r.output.trim() : null;
}

async function exists(path) {
  return lstat(path).then(() => true, () => false);
}

/** What is half done in this working copy, and which files still conflict. */
async function state(dir) {
  const gitDir = await gitDirOf(dir);
  if (!gitDir) return no('This folder is not a Git working copy.');
  let operation = null;
  if (await exists(join(gitDir, 'rebase-merge')) || await exists(join(gitDir, 'rebase-apply'))) operation = 'rebase';
  else if (await exists(join(gitDir, 'MERGE_HEAD'))) operation = 'merge';
  else if (await exists(join(gitDir, 'CHERRY_PICK_HEAD'))) operation = 'cherry-pick';
  else if (await exists(join(gitDir, 'REVERT_HEAD'))) operation = 'revert';
  const conflicts = await run('git', ['diff', '--name-only', '--diff-filter=U', '-z'], dir);
  if (!conflicts.ok) return conflicts;
  const last = await run('git', ['log', '-1', '--format=%B'], dir);
  const head = await run('git', ['symbolic-ref', '-q', '--short', 'HEAD'], dir);
  const prepared = await readFile(join(gitDir, 'MERGE_MSG'), 'utf8').catch(() => '');
  return json({
    operation,
    conflicts: conflicts.output.split('\0').filter(Boolean),
    detached: !head.ok,
    branch: head.ok ? head.output.trim() : '',
    lastMessage: last.ok ? last.output.trim() : '',
    preparedMessage: prepared.split('\n').filter((l) => !l.startsWith('#')).join('\n').trim(),
  });
}

/** The three sides of a conflicted file and what is on disk now. A missing side is null. */
async function conflictFile(op, dir) {
  const file = repoFile(dir, op.file);
  if (!file) return no('That file is not in the working copy.');
  const side = async (stage) => {
    const r = await run('git', ['cat-file', 'blob', `:${stage}:${file}`], dir);
    return r.ok ? r.output : null;
  };
  const [base, ours, theirs] = await Promise.all([side(1), side(2), side(3)]);
  const s = await lstat(join(dir, file)).catch(() => null);
  const link = !!s?.isSymbolicLink();
  const bytes = s?.isFile() && s.size <= 2_000_000 ? await readFile(join(dir, file)) : null;
  const working = bytes?.toString('utf8') ?? null;
  const binary = [base, ours, theirs, working].some((t) => t !== null && t.includes('\0'));
  // The page can only hand back UTF-8, so other encodings are not edited here.
  const editable = !link && !binary && (!bytes || isUtf8(bytes)) && (working !== null || !s) && (working?.length ?? 0) <= MAX_EDIT;
  return json({ file, base, ours, theirs, working, binary, link, editable });
}

async function resolveConflict(op, dir) {
  const file = repoFile(dir, op.file);
  if (!file) return no('That file is not in the working copy.');
  // Without this, a second click after the conflict is settled would delete or overwrite the file.
  const unmerged = await run('git', ['ls-files', '-u', '-z', '--', file], dir);
  if (!unmerged.ok) return unmerged;
  if (!unmerged.output.split('\0').some((l) => l.slice(l.indexOf('\t') + 1) === file)) return no('That file has no conflict any more. Reload the page.');
  if (op.how === 'ours' || op.how === 'theirs') {
    const has = await run('git', ['cat-file', '-e', `:${op.how === 'ours' ? 2 : 3}:${file}`], dir);
    // The chosen side deleted the file, so resolving with it means removing it.
    if (!has.ok) return run('git', ['rm', '-f', '-q', '--', file], dir);
    const out = await run('git', ['checkout', `--${op.how}`, '--', file], dir);
    return out.ok ? run('git', ['add', '--', file], dir) : out;
  }
  if (op.how === 'manual') {
    if (typeof op.content !== 'string' || op.content.length > MAX_EDIT) return no('The edited file is too large to save from the page.');
    const s = await lstat(join(dir, file)).catch(() => null);
    if (s && !s.isFile()) return no('That path is a link or a folder, so it cannot be edited here.');
    let content = op.content;
    if (s) {
      const bytes = await readFile(join(dir, file));
      if (!isUtf8(bytes)) return no('This file is not UTF-8 text, so saving it from the page would damage it. Edit it on the host.');
      // A text box hands back LF only; keep the CRLF endings the file has.
      const text = bytes.toString('utf8');
      const crlf = text.split('\r\n').length - 1;
      if (!content.includes('\r') && crlf > text.split('\n').length - 1 - crlf) content = content.replace(/\n/g, '\r\n');
    }
    await writeFile(join(dir, file), content);
    return run('git', ['add', '--', file], dir);
  }
  if (op.how === 'mark') return run('git', ['add', '-A', '--', file], dir);
  if (op.how === 'remove') return run('git', ['rm', '-f', '-q', '--', file], dir);
  return no('That Git action is not allowed.');
}

export const CHANGE_OPS = {
  'git-diff-file': diffFile,
  'git-apply-lines': applyLines,
  'git-state': (_op, dir) => state(dir),
  'git-conflict-file': conflictFile,
  'git-resolve': resolveConflict,
};
