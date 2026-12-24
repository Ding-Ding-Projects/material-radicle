import { describe, it, expect } from 'vitest';
import { diffLines, keepBoth, lanes, parseBranches, parseDiff, parseLog, parseRemotes, parseShow, parseStatus, parseWorktrees, splitRows } from '../src/views/git/parse';
import { suggestMessage } from '../src/views/git/changes';
import { matches } from '../src/views/git/log';
import { blocked, steps, NewRepo } from '../src/views/git/new';
import { tabKey } from '../src/tabs';

const patch = 'diff --git a/a b.txt b/a b.txt\n--- a/a b.txt\t\n+++ b/a b.txt\t\n@@ -1,3 +1,3 @@\n keep\n-old\r\n+new\r\n+more\ndiff --git a/x.png b/x.png\nnew file mode 100644\nBinary files /dev/null and b/x.png differ\n';

describe('git page readers', () => {
  it('reads NUL separated status with renames, conflicts and awkward names', () => {
    const s = parseStatus(['# branch.head main', '2 R. N... 1 2 3 a b R100 new name.txt', 'old name.txt', 'u UU N... 1 2 3 4 a b c both.txt', '? x\ny', ''].join('\0'));
    expect(s.files).toEqual([
      expect.objectContaining({ path: 'new name.txt', from: 'old name.txt', index: 'R' }),
      expect.objectContaining({ path: 'both.txt', conflict: true }),
      expect.objectContaining({ path: 'x\ny', untracked: true }),
    ]);
  });
  it('splits a patch into files, keeping line text exactly', () => {
    const [a, b] = parseDiff(patch);
    expect(a.path).toBe('a b.txt');
    expect(a.hunks[0].lines).toEqual([' keep', '-old\r', '+new\r', '+more']);
    expect(b).toMatchObject({ path: 'x.png', added: true, binary: true });
    const lines = diffLines(a.hunks[0]);
    expect(lines.map((l) => [l.oldNo, l.newNo])).toEqual([[1, 1], [2, undefined], [undefined, 2], [undefined, 3]]);
    const rows = splitRows(lines);
    expect(rows).toHaveLength(3);
    expect(rows[1][0]?.text).toBe('old\r');
    expect(rows[2][0]).toBeUndefined();
  });
  it('joins merged lanes back into one', () => {
    const log = parseLog(['m\x1fa b', 'b\x1fc', 'a\x1fc', 'c\x1f', 'z\x1f'].join('\n'));
    const rows = lanes(log);
    expect(rows[3].edges.filter((e) => e.y2 === 1)).toHaveLength(2);
    expect(rows[4].lanes).toBe(1);
    expect(rows[4].edges).toEqual([]);
  });
  it('reads commit details, branches, remotes and worktrees', () => {
    const c = parseShow(['abc', 'p1 p2', 'A', 'a@x', '5', 'B', '6', 'main', 'Title\n\nBody\n', '\ndiff --git a/f b/f\n'].join('\0'));
    expect(c).toMatchObject({ parents: ['p1', 'p2'], message: 'Title\n\nBody', patch: 'diff --git a/f b/f\n' });
    const br = parseBranches(['main\x1f1\x1frad/main\x1f[ahead 2, behind 1]\x1f*\x1frefs/heads/main\x1fs', 'rad/HEAD\x1f1\x1f\x1f\x1f \x1frefs/remotes/rad/HEAD', '(HEAD detached at 1)\x1f1'].join('\n'));
    expect(br).toHaveLength(1);
    expect(br[0]).toMatchObject({ ahead: 2, behind: 1, current: true, remote: false });
    expect(parseRemotes('rad\trad://a (fetch)\nrad\trad://b (push)\n')).toEqual([{ name: 'rad', fetch: 'rad://a', push: 'rad://b' }]);
    expect(parseWorktrees('worktree /w/one\nHEAD abc\nbranch refs/heads/main\n\n')[0]).toMatchObject({ name: 'one', branch: 'main' });
  });
  it('keeps both sides of each conflict, without the base text', () => {
    expect(keepBoth('a\n<<<<<<< HEAD\nx\n||||||| base\nold\n=======\ny\n>>>>>>> other\nz')).toBe('a\nx\ny\nz');
    expect(keepBoth('<<<<<<< HEAD\nx\n=======\ny\n')).toBeNull();
    expect(keepBoth('Title\n=======\n')).toBeNull();
  });
  it('suggests a message and searches commits', () => {
    expect(suggestMessage([{ path: 'src/a.rs', index: 'A' }])).toBe('Add a.rs');
    expect(suggestMessage([{ path: 'a', index: 'M' }, { path: 'b', index: 'D' }])).toBe('Update a and b');
    expect(suggestMessage([])).toBe('');
    const c = parseLog('abcdef\x1f\x1fAnn\x1fann@x\x1f1\x1fmain\x1fFix the thing')[0];
    expect([matches(c, 'ann'), matches(c, 'abcd'), matches(c, 'THING'), matches(c, 'zzz')]).toEqual([true, true, true, false]);
  });
});

describe('new repository', () => {
  const form: NewRepo = { from: 'empty', name: 'garden', folder: '', description: 'd', private: true };
  it('makes the folder first, then shares it', () => {
    expect(steps(form)).toEqual([{ op: 'git-init', name: 'garden', readme: true }, { op: 'git-rad-init', dir: 'garden', name: 'garden', description: 'd', private: true }]);
    expect(steps({ ...form, from: 'folder', folder: 'old' }).map((s) => [s.op, s.dir])).toEqual([['git-rad-init', 'old']]);
  });
  it('says what is missing', () => {
    expect(blocked(form, true)).toBe('');
    expect(blocked({ ...form, name: 'my garden' }, true)).toMatch(/without spaces/);
    expect(blocked({ ...form, from: 'folder' }, true)).toMatch(/folder/);
    expect(blocked(form, false)).not.toBe('');
    expect(blocked(form, true, true)).toMatch(/update/);
    expect(blocked({ ...form, from: 'folder', folder: 'old' }, true, true)).toBe('');
  });
  it('stays in the Git tab, unlike a working copy called new', () => {
    expect(tabKey({ name: 'git', params: ['new'] })).toBe('git');
    expect(tabKey({ name: 'git', params: ['new', 'changes'] })).toBe('git/new');
  });
});
