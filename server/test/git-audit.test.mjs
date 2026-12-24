// Regression tests for defects found by trying to break the git actions on real repositories.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = mkdtempSync(join(tmpdir(), 'mr-audit-'));
const ws = join(root, 'ws');
mkdirSync(ws);
process.env.WORKSPACE_DIR = ws;
const { runGit } = await import('../src/git.mjs');

const git = (cwd, ...a) => execFileSync('git', a, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
const init = (dir) => {
  git(ws, 'init', '-q', '-b', 'main', dir);
  git(dir, 'config', 'user.email', 't@example.invalid');
  git(dir, 'config', 'user.name', 'Test');
  git(dir, 'config', 'core.autocrlf', 'false');
};
function makeRepo(name) {
  const dir = join(ws, name);
  init(dir);
  const bytes = (f) => readFileSync(join(dir, f)).toString('latin1');
  const write = (f, text) => writeFileSync(join(dir, f), text, 'latin1');
  const commit = () => { git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'change'); };
  const act = (op, extra = {}) => runGit({ op, dir: name, ...extra });
  const hunk = async (file, area) => {
    const lines = (await act('git-diff-file', { file, area })).output.split('\n');
    if (lines.at(-1) === '') lines.pop();
    return lines.slice(lines.findIndex((l) => l.startsWith('@@'))).join('\n');
  };
  const apply = async (action, file, lines = null) => act('git-apply-lines', { file, action, hunk: 0, lines, expect: await hunk(file, action === 'unstage' ? 'staged' : 'unstaged') });
  return { dir, bytes, write, commit, act, apply, git: (...a) => git(dir, ...a).toString('latin1') };
}
const ok = (r) => assert.ok(r.ok, r.error);
const marker = (name) => join(root, name).replaceAll('\\', '/');

function conflicted(name, base, ours, theirs) {
  const r = makeRepo(name);
  r.write('f', base); r.commit();
  r.git('switch', '-qc', 'side'); r.write('f', theirs); r.commit();
  r.git('switch', '-q', 'main'); r.write('f', ours); r.commit();
  assert.throws(() => r.git('merge', 'side'));
  return r;
}

test('resolving a file that no longer conflicts changes nothing', async () => {
  const r = makeRepo('settled');
  r.write('a.txt', 'one\n'); r.commit();
  r.write('a.txt', 'work not committed\n');
  for (const how of ['ours', 'theirs', 'remove', 'mark', 'manual']) {
    assert.equal((await r.act('git-resolve', { file: 'a.txt', how, content: 'x' })).ok, false, how);
    assert.equal(r.bytes('a.txt'), 'work not committed\n', how);
  }
});

test('line actions keep the bytes of a file that is not UTF-8', async () => {
  const r = makeRepo('latin');
  r.write('a.txt', 'caf\xe9\n'); r.commit();
  r.write('a.txt', 'plain\n');
  ok(await r.apply('discard', 'a.txt'));
  assert.equal(r.bytes('a.txt'), 'caf\xe9\n');
  r.write('a.txt', 'caf\xe9\nna\xefve\n');
  ok(await r.apply('stage', 'a.txt'));
  assert.equal(r.git('show', ':a.txt'), 'caf\xe9\nna\xefve\n');
  ok(await r.apply('unstage', 'a.txt'));
  assert.equal(r.git('show', ':a.txt'), 'caf\xe9\n');
});

test('choosing lines next to a missing final newline does not glue lines together', async () => {
  const r = makeRepo('eol');
  r.write('a', 'a'); r.commit();
  r.write('a', 'b'); r.git('add', 'a');
  ok(await r.apply('unstage', 'a', [0]));
  assert.equal(r.git('show', ':a'), 'a\nb');
  r.write('a', '@@ q'); r.commit();
  r.write('a', '@@ q\nc\n');
  ok(await r.apply('discard', 'a', [0, 3]));
  assert.equal(r.bytes('a'), '@@ q\n@@ q\n');
});

test('saving a hand edit keeps CRLF endings', async () => {
  const r = conflicted('crlf', 'a\r\nx\r\n', 'a\r\no\r\n', 'a\r\nt\r\n');
  ok(await r.act('git-resolve', { file: 'f', how: 'manual', content: 'a\no and t\n' }));
  assert.equal(r.bytes('f'), 'a\r\no and t\r\n');
});

test('a conflicted file that is not UTF-8 is not edited from the page', async () => {
  const r = conflicted('encoding', 'caf\xe9\n', 'ours \xe9\n', 'theirs \xe9\n');
  assert.equal(JSON.parse((await r.act('git-conflict-file', { file: 'f' })).output).editable, false);
  const before = r.bytes('f');
  assert.equal((await r.act('git-resolve', { file: 'f', how: 'manual', content: 'x\n' })).ok, false);
  assert.equal(r.bytes('f'), before);
});

test('a data stream name cannot write into the git folder', { skip: process.platform !== 'win32' }, async () => {
  const r = conflicted('stream', 'b\n', 'o\n', 't\n');
  assert.equal((await r.act('git-resolve', { file: '.git::$INDEX_ALLOCATION/planted', how: 'manual', content: 'x' })).ok, false);
  assert.equal(existsSync(join(r.dir, '.git', 'planted')), false);
});

test('a branch name cannot ask for a forced push, and a workspace folder is not pushed to', async () => {
  const bare = join(ws, 'target.git');
  git(ws, 'init', '-q', '--bare', '-b', 'main', bare);
  writeFileSync(join(bare, 'hooks', 'pre-receive'), `#!/bin/sh\necho ran > "${marker('received')}"\n`, { mode: 0o755 });
  const r = makeRepo('pusher');
  r.write('a', '1\n'); r.commit();
  r.git('remote', 'add', 'rad', '../target.git');
  assert.equal((await r.act('git-push', { branch: '+main' })).ok, false);
  for (const [op, extra] of [['git-push', { branch: 'main' }], ['git-push-patch', {}], ['git-push-current', {}]]) {
    assert.match((await r.act(op, extra)).error, /inside the workspace/, op);
  }
  r.git('remote', 'remove', 'rad');
  r.git('config', 'branch.main.remote', '../target.git');
  r.git('config', 'branch.main.merge', 'refs/heads/main');
  assert.match((await r.act('git-push-current')).error, /inside the workspace/);
  assert.equal(existsSync(marker('received')), false);
});

test('a submodule cannot make the app run programs from its own settings', async () => {
  const r = makeRepo('super');
  const sub = join(r.dir, 'sub');
  init(sub);
  writeFileSync(join(sub, 'f.txt'), 'one\n');
  writeFileSync(join(sub, '.gitattributes'), '*.txt filter=evil\n');
  git(sub, 'add', '-A'); git(sub, 'commit', '-qm', 'first');
  r.git('add', 'sub'); r.git('commit', '-qm', 'link');
  git(sub, 'config', 'filter.evil.clean', `echo ran > "${marker('filtered')}"; cat`);
  writeFileSync(join(sub, 'f.txt'), 'two\n');
  ok(await r.act('git-status'));
  ok(await r.act('git-diff-file', { file: 'sub', area: 'unstaged' }));
  assert.equal(existsSync(marker('filtered')), false);
});
