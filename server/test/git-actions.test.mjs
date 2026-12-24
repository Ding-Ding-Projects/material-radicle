// Tests the git actions against real temporary repositories.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = mkdtempSync(join(tmpdir(), 'mr-act-'));
const ws = join(root, 'ws');
mkdirSync(ws);
process.env.WORKSPACE_DIR = ws;
process.env.CHEAP_LFS_STORE = join(root, 'store');
const { runGit, gitArgs } = await import('../src/git.mjs');
const { isRef, isRemoteUrl, repoFile, neutralise } = await import('../src/git-safe.mjs');
const { buildPatch, parseDiff } = await import('../src/git-patch.mjs');

function makeRepo(name, autocrlf = 'false') {
  const dir = join(ws, name);
  mkdirSync(dir);
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 't@example.invalid');
  git('config', 'user.name', 'Test');
  git('config', 'core.autocrlf', autocrlf);
  const write = (f, text) => writeFileSync(join(dir, f), text);
  const read = (f) => readFileSync(join(dir, f), 'utf8');
  const commit = (message) => { git('add', '-A'); git('commit', '-qm', message); return git('rev-parse', 'HEAD').trim(); };
  const act = (op, extra = {}) => runGit({ op, dir: name, ...extra });
  return { dir, git, write, read, commit, act };
}
const ok = (r) => { assert.ok(r.ok, r.error); return r; };
const hunkText = (diff, i) => { const h = parseDiff(diff).hunks[i]; return [h.header, ...h.lines].join('\n'); };
const numbered = (n) => Array.from({ length: n }, (_, i) => `line ${i + 1}`).join('\n') + '\n';

test('names, addresses and paths that could cause harm are refused', () => {
  for (const bad of ['-f', '--force', 'a..b', 'a b', 'x.lock', '.hidden', 'a@{1}', 'a:b', 'a/']) assert.equal(isRef(bad), false, bad);
  for (const good of ['main', 'feature/x-1', 'rad/main', 'v1.0.0']) assert.equal(isRef(good), true, good);
  for (const bad of ['ext::sh -c id', 'file:///etc', '/srv/repo', '-oProxyCommand=x', 'ssh://-oProxyCommand=x/a', 'fd::3']) assert.equal(isRemoteUrl(bad), false, bad);
  for (const good of ['https://example.com/a.git', 'git@example.com:a/b.git', 'ssh://git@example.com/a', 'rad://z3abc']) assert.equal(isRemoteUrl(good), true, good);
  const r = makeRepo('paths');
  for (const bad of ['../x', '.git/config', 'sub/.GIT/hooks/x', '-rf', '/etc/passwd', 'git~1/config']) assert.equal(repoFile(r.dir, bad), null, bad);
  assert.equal(repoFile(r.dir, 'src/a.txt'), 'src/a.txt');
  assert.equal(gitArgs({ op: 'git-worktree-add', name: '..', branch: 'main' }, r.dir), null);
  assert.equal(gitArgs({ op: 'git-reset', oid: 'abcd', mode: 'keep' }, r.dir), null);
  assert.equal(gitArgs({ op: 'git-remote-add', name: 'x', url: 'ext::sh -c id' }, r.dir), null);
});

test('a link that leads out of the working copy is not followed', async (t) => {
  const r = makeRepo('links');
  const outside = join(root, 'outside');
  mkdirSync(outside, { recursive: true });
  writeFileSync(join(outside, 'secret.txt'), 'private\n');
  try { symlinkSync(outside, join(r.dir, 'out'), 'junction'); } catch { t.skip('links cannot be made here'); return; }
  assert.equal(repoFile(r.dir, 'out/secret.txt'), null);
  assert.equal((await r.act('lfs-pin', { file: 'out/secret.txt' })).ok, false);
  assert.equal(readFileSync(join(outside, 'secret.txt'), 'utf8'), 'private\n');
  const away = join(root, 'away');
  mkdirSync(away);
  execFileSync('git', ['init', '-q'], { cwd: away });
  symlinkSync(away, join(ws, 'linked'), 'junction');
  assert.equal((await runGit({ op: 'git-status', dir: 'linked' })).ok, false);
  assert.equal((await runGit({ op: 'git-status', dir: 'links/..' })).ok, false);
});

test('a repository cannot make the app run programs from its own settings', async () => {
  const r = makeRepo('hostile');
  r.write('a.txt', 'one\n');
  r.write('.gitattributes', '*.txt filter=evil diff=evil merge=evil\n');
  r.commit('first');
  const marker = join(root, 'ran').replaceAll('\\', '/');
  const touch = (n) => `echo ran > "${marker}-${n}"`;
  r.git('config', 'filter.evil.clean', `${touch('clean')}; cat`);
  r.git('config', 'filter.evil.smudge', `${touch('smudge')}; cat`);
  r.git('config', 'filter.evil.required', 'true');
  r.git('config', 'diff.evil.textconv', touch('textconv'));
  r.git('config', 'diff.external', touch('external'));
  r.git('config', 'core.fsmonitor', touch('fsmonitor'));
  r.git('config', 'gpg.program', touch('gpg'));
  r.git('config', 'commit.gpgsign', 'true');
  writeFileSync(join(r.dir, '.git', 'hooks', 'pre-commit'), `#!/bin/sh\n${touch('hook')}\n`, { mode: 0o755 });
  r.write('a.txt', 'two\n');
  ok(await r.act('git-status'));
  ok(await r.act('git-diff-file', { file: 'a.txt', area: 'unstaged' }));
  ok(await r.act('git-stage', { files: ['a.txt'] }));
  ok(await r.act('git-commit', { message: 'second' }));
  const head = r.git('rev-parse', 'HEAD').trim();
  ok(await r.act('git-show', { oid: head }));
  ok(await r.act('git-discard', { files: ['a.txt'] }));
  for (const n of ['clean', 'smudge', 'textconv', 'external', 'fsmonitor', 'gpg', 'hook']) assert.equal(existsSync(`${marker}-${n}`), false, `${n} ran`);
  assert.equal(neutralise('core.sshCommand'), 'ssh');
  assert.equal(neutralise('remote.o.uploadpack'), 'git-upload-pack');
  assert.equal(neutralise('submodule.x.update'), 'checkout');
  assert.equal(neutralise('user.name'), null);
});

test('one hunk, then single lines, can be staged, unstaged and discarded', async () => {
  const r = makeRepo('hunks');
  r.write('f.txt', numbered(20));
  r.commit('first');
  r.write('f.txt', numbered(20).replace('line 2\n', 'line two\nextra\n').replace('line 18\n', 'line eighteen\n'));
  const diff = ok(await r.act('git-diff-file', { file: 'f.txt', area: 'unstaged' })).output;
  assert.equal(parseDiff(diff).hunks.length, 2);
  ok(await r.act('git-apply-lines', { file: 'f.txt', action: 'stage', hunk: 1, lines: null, expect: hunkText(diff, 1) }));
  assert.match(r.git('show', ':f.txt'), /line eighteen/);
  assert.doesNotMatch(r.git('show', ':f.txt'), /extra/);
  // Stage only the added line "extra": the old line 2 stays, "line two" is left out.
  const next = ok(await r.act('git-diff-file', { file: 'f.txt', area: 'unstaged' })).output;
  const extra = parseDiff(next).hunks[0].lines.indexOf('+extra');
  ok(await r.act('git-apply-lines', { file: 'f.txt', action: 'stage', hunk: 0, lines: [extra], expect: hunkText(next, 0) }));
  assert.match(r.git('show', ':f.txt'), /line 1\nline 2\nextra\nline 3\n/);
  // Unstage that line again.
  const staged = ok(await r.act('git-diff-file', { file: 'f.txt', area: 'staged' })).output;
  const at = parseDiff(staged).hunks[0].lines.indexOf('+extra');
  ok(await r.act('git-apply-lines', { file: 'f.txt', action: 'unstage', hunk: 0, lines: [at], expect: hunkText(staged, 0) }));
  assert.doesNotMatch(r.git('show', ':f.txt'), /extra/);
  // Discard only the replacement of line 2; line eighteen stays.
  const work = ok(await r.act('git-diff-file', { file: 'f.txt', area: 'unstaged' })).output;
  ok(await r.act('git-apply-lines', { file: 'f.txt', action: 'discard', hunk: 0, lines: null, expect: hunkText(work, 0) }));
  assert.equal(r.read('f.txt'), numbered(20).replace('line 18\n', 'line eighteen\n'));
  // A stale selection is refused and changes nothing.
  const stale = await r.act('git-apply-lines', { file: 'f.txt', action: 'unstage', hunk: 0, lines: null, expect: 'something else' });
  assert.equal(stale.ok, false);
  assert.match(stale.error, /changed since/);
});

test('files without a final newline and with Windows line endings stage correctly', async () => {
  const r = makeRepo('eol');
  r.write('n.txt', 'a\nb');
  r.write('w.txt', 'a\r\nb\r\n');
  r.commit('first');
  r.write('n.txt', 'a\nb\nc');
  const d = ok(await r.act('git-diff-file', { file: 'n.txt', area: 'unstaged' })).output;
  const c = parseDiff(d).hunks[0].lines.indexOf('+c');
  ok(await r.act('git-apply-lines', { file: 'n.txt', action: 'stage', hunk: 0, lines: [c], expect: hunkText(d, 0) }));
  assert.equal(r.git('show', ':n.txt'), 'a\nb\nc');
  r.write('w.txt', 'a\r\nB\r\n');
  const w = ok(await r.act('git-diff-file', { file: 'w.txt', area: 'unstaged' })).output;
  ok(await r.act('git-apply-lines', { file: 'w.txt', action: 'stage', hunk: 0, lines: null, expect: hunkText(w, 0) }));
  assert.equal(r.git('show', ':w.txt'), 'a\r\nB\r\n');

  const auto = makeRepo('autocrlf', 'true');
  auto.write('w.txt', 'a\r\nb\r\n');
  auto.commit('first');
  auto.write('w.txt', 'a\r\nB\r\n');
  const x = ok(await auto.act('git-diff-file', { file: 'w.txt', area: 'unstaged' })).output;
  ok(await auto.act('git-apply-lines', { file: 'w.txt', action: 'discard', hunk: 0, lines: null, expect: hunkText(x, 0) }));
  assert.equal(auto.read('w.txt'), 'a\r\nb\r\n');
});

test('a patch with no chosen change is not built', () => {
  const diff = parseDiff('diff --git a/f b/f\n--- a/f\n+++ b/f\n@@ -1 +1 @@\n-a\n+b\n');
  assert.equal(buildPatch(diff, 0, [99], false), null);
  assert.equal(buildPatch(diff, 3, null, false), null);
});

test('a merge conflict can be read, resolved and finished, or aborted', async () => {
  const r = makeRepo('conflict');
  r.write('f.txt', 'base\n');
  r.commit('first');
  ok(await r.act('git-branch-create', { name: 'side' }));
  r.write('f.txt', 'theirs\n');
  r.commit('side change');
  ok(await r.act('git-switch', { name: 'main' }));
  r.write('f.txt', 'ours\n');
  r.commit('main change');
  assert.equal((await r.act('git-merge', { name: 'side' })).ok, false);
  let state = JSON.parse(ok(await r.act('git-state')).output);
  assert.equal(state.operation, 'merge');
  assert.deepEqual(state.conflicts, ['f.txt']);
  const c = JSON.parse(ok(await r.act('git-conflict-file', { file: 'f.txt' })).output);
  assert.deepEqual([c.base, c.ours, c.theirs, c.editable], ['base\n', 'ours\n', 'theirs\n', true]);
  assert.match(c.working, /<<<<<<< /);
  ok(await r.act('git-abort', { what: 'merge' }));
  assert.equal(r.read('f.txt'), 'ours\n');
  assert.equal((await r.act('git-merge', { name: 'side' })).ok, false);
  ok(await r.act('git-resolve', { file: 'f.txt', how: 'manual', content: 'both\n' }));
  ok(await r.act('git-continue', { what: 'merge' }));
  state = JSON.parse(ok(await r.act('git-state')).output);
  assert.equal(state.operation, null);
  assert.equal(r.read('f.txt'), 'both\n');
});

test('rebase and cherry-pick conflicts continue with one side', async () => {
  const r = makeRepo('replay');
  r.write('f.txt', 'base\n');
  r.commit('first');
  r.git('switch', '-q', '-c', 'side');
  r.write('f.txt', 'side\n');
  const side = r.commit('side change');
  r.git('switch', '-q', 'main');
  r.write('f.txt', 'main\n');
  r.commit('main change');
  assert.equal((await r.act('git-cherry-pick', { oid: side })).ok, false);
  assert.equal(JSON.parse(ok(await r.act('git-state')).output).operation, 'cherry-pick');
  ok(await r.act('git-resolve', { file: 'f.txt', how: 'theirs' }));
  ok(await r.act('git-continue', { what: 'cherry-pick' }));
  assert.equal(r.read('f.txt'), 'side\n');
  r.write('f.txt', 'main again\n');
  r.commit('main again');
  r.git('switch', '-q', 'side');
  r.write('f.txt', 'side again\n');
  r.commit('side again');
  assert.equal((await r.act('git-rebase', { onto: 'main' })).ok, false);
  assert.equal(JSON.parse(ok(await r.act('git-state')).output).operation, 'rebase');
  ok(await r.act('git-abort', { what: 'rebase' }));
  assert.equal(r.read('f.txt'), 'side again\n');
});

test('history actions: show, reset, reflog, tags, stash, clean, rename and worktrees', async () => {
  const r = makeRepo('history');
  r.write('a.txt', 'one\n');
  const first = r.commit('first');
  r.write('a.txt', 'two\n');
  const second = r.commit('second\n\nwith a body');
  const show = ok(await r.act('git-show', { oid: second })).output.split('\0');
  assert.equal(show[0], second);
  assert.equal(show[1], first);
  assert.match(show[8], /with a body/);
  assert.match(show[9], /\+two/);
  ok(await r.act('git-reset', { oid: first, mode: 'soft' }));
  assert.equal(r.read('a.txt'), 'two\n');
  ok(await r.act('git-reset', { oid: first, mode: 'hard' }));
  assert.equal(r.read('a.txt'), 'one\n');
  const reflog = ok(await r.act('git-reflog')).output;
  assert.match(reflog, new RegExp(`${second}\x1fHEAD@\\{`));
  ok(await r.act('git-branch-create', { name: 'rescued', from: second, noSwitch: true }));
  ok(await r.act('git-branch-rename', { name: 'rescued', to: 'kept' }));
  assert.match(ok(await r.act('git-branches')).output, /^kept\x1f/m);
  ok(await r.act('git-tag-create', { name: 'v1', message: '-starts with a dash', oid: first }));
  assert.equal(ok(await r.act('git-tags')).output.split('\x1f')[3], first);
  r.write('a.txt', 'stashed\n');
  r.write('new.txt', 'new\n');
  ok(await r.act('git-stash-push', { message: 'work' }));
  assert.equal(existsSync(join(r.dir, 'new.txt')), false);
  assert.match(ok(await r.act('git-stash-show', { ref: 'stash@{0}' })).output, /\+stashed/);
  ok(await r.act('git-stash-apply', { ref: 'stash@{0}' }));
  assert.equal(r.read('new.txt'), 'new\n');
  assert.deepEqual(ok(await r.act('git-clean-preview')).output.split('\0').filter(Boolean), ['new.txt']);
  ok(await r.act('git-clean', { files: ['new.txt'] }));
  assert.equal(existsSync(join(r.dir, 'new.txt')), false);
  assert.equal(r.read('a.txt'), 'stashed\n');
  ok(await r.act('git-unstage', { files: ['a.txt'] }));
  ok(await r.act('git-worktree-add', { name: 'history-wt', branch: 'kept' }));
  assert.match(ok(await r.act('git-worktrees')).output, /history-wt/);
  ok(await runGit({ op: 'git-status', dir: 'history-wt' }));
  ok(await r.act('git-worktree-remove', { name: 'history-wt' }));
  assert.match(ok(await r.act('git-log', { file: 'a.txt' })).output, /first/);
  assert.doesNotMatch(ok(await r.act('git-log', { grep: 'second' })).output, /first/);
});

test('unstaging works before the first commit, and new files show as a diff', async () => {
  ok(await runGit({ op: 'git-init', name: 'fresh' }));
  writeFileSync(join(ws, 'fresh', 'a file.txt'), 'hi\n');
  ok(await runGit({ op: 'git-stage', dir: 'fresh', files: ['a file.txt'] }));
  ok(await runGit({ op: 'git-unstage', dir: 'fresh', files: ['a file.txt'] }));
  assert.match(ok(await runGit({ op: 'git-diff-file', dir: 'fresh', file: 'a file.txt', area: 'untracked' })).output, /\+hi/);
});

test('a new repository can start with a README and a first commit', async () => {
  const start = (name) => runGit({ op: 'git-init', name, readme: true });
  ok(await start('with-readme'));
  assert.equal(readFileSync(join(ws, 'with-readme', 'README.md'), 'utf8'), '# with-readme\n');
  assert.match(ok(await runGit({ op: 'git-log', dir: 'with-readme' })).output, /Initial commit/);
  // A second try after a failed share changes nothing.
  ok(await start('with-readme'));
  assert.equal(ok(await runGit({ op: 'git-log', dir: 'with-readme' })).output.trim().split('\n').length, 1);
  // A folder with someone's work in it is refused and left alone.
  mkdirSync(join(ws, 'own-readme'));
  writeFileSync(join(ws, 'own-readme', 'README.md'), 'mine\n');
  assert.match((await start('own-readme')).error, /already has files/);
  assert.equal(existsSync(join(ws, 'own-readme', '.git')), false);
  assert.equal(readFileSync(join(ws, 'own-readme', 'README.md'), 'utf8'), 'mine\n');
});

test('the first commit works on a computer where Git has no author', async () => {
  const before = { ...process.env };
  Object.assign(process.env, { GIT_CONFIG_GLOBAL: join(root, 'no-config'), GIT_CONFIG_NOSYSTEM: '1' });
  try {
    ok(await runGit({ op: 'git-init', name: 'no-author', readme: true }));
    assert.match(ok(await runGit({ op: 'git-log', dir: 'no-author' })).output, /Material Radicle/);
  } finally {
    for (const k of ['GIT_CONFIG_GLOBAL', 'GIT_CONFIG_NOSYSTEM']) { if (before[k] === undefined) delete process.env[k]; else process.env[k] = before[k]; }
  }
});
