// The guided merge against real git repositories: a local bare repository stands in for rad.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, chmodSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mergePatch } from '../src/merge.mjs';
import { buildArgs } from '../src/bridge.mjs';
import { run } from '../src/git.mjs';

const RID = 'rad:z3gqcJUoA1n9HaHKufZs5FCSGazv5';
const ID = 'a'.repeat(40);

function setup() {
  const workspace = mkdtempSync(join(tmpdir(), 'mr-merge-'));
  const bare = join(workspace, 'rad.git');
  const dir = join(workspace, 'copy');
  mkdirSync(dir);
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  execFileSync('git', ['init', '--bare', '-b', 'main', bare], { stdio: 'ignore' });
  git('init', '-b', 'main');
  for (const [k, v] of [['user.name', 'Test'], ['user.email', 'test@example.invalid'], ['core.autocrlf', 'false'], ['commit.gpgsign', 'false']]) git('config', k, v);
  git('remote', 'add', 'rad', bare);
  const commit = (file, content, message) => { writeFileSync(join(dir, file), content); git('add', file); git('commit', '-m', message); return git('rev-parse', 'HEAD'); };
  commit('a.txt', 'one\n', 'base');
  git('push', '-u', 'rad', 'main');
  git('switch', '-c', 'work');
  const oid = commit('b.txt', 'patch\n', 'patch');
  git('switch', 'main');
  // rad is not installed for the tests, so its calls succeed without doing anything.
  const deps = { workspace, copies: async () => [{ name: 'copy', rid: RID }], run: (cmd, args, cwd) => (cmd === 'git' ? run(cmd, args, cwd) : Promise.resolve({ ok: true, output: '' })) };
  const merge = (head = oid) => mergePatch({ op: 'patch-merge', rid: RID, id: ID, revision: ID, oid: head, branch: 'main' }, deps);
  return { bare, dir, git, commit, oid, merge };
}

test('merges and pushes, then returns to the branch that was checked out', async () => {
  const s = setup();
  s.git('switch', 'work');
  const r = await s.merge();
  assert.equal(r.ok, true, r.error);
  assert.equal(s.git('rev-parse', '--abbrev-ref', 'HEAD'), 'work');
  assert.equal(execFileSync('git', ['--git-dir', s.bare, 'rev-parse', 'main'], { encoding: 'utf8' }).trim(), s.oid);
});

test('refuses a working copy with uncommitted changes and leaves them alone', async () => {
  const s = setup();
  writeFileSync(join(s.dir, 'new.txt'), 'mine\n');
  const before = s.git('rev-parse', 'main');
  const r = await s.merge();
  assert.equal(r.ok, false);
  assert.match(r.error, /uncommitted/);
  assert.equal(s.git('rev-parse', 'main'), before);
  assert.equal(s.git('status', '--porcelain'), '?? new.txt');
});

test('leaves the working copy clean after a conflict', async () => {
  const s = setup();
  const before = s.commit('b.txt', 'other\n', 'conflicting');
  s.git('push', 'rad', 'main');
  const r = await s.merge();
  assert.equal(r.ok, false);
  assert.match(r.error, /conflicts/);
  assert.equal(s.git('status', '--porcelain'), '');
  assert.equal(s.git('rev-parse', 'HEAD'), before);
});

test('undoes the merge when the push fails', async () => {
  const s = setup();
  const hook = join(s.bare, 'hooks', 'pre-receive');
  writeFileSync(hook, '#!/bin/sh\nexit 1\n');
  chmodSync(hook, 0o755);
  const before = s.git('rev-parse', 'main');
  const r = await s.merge();
  assert.equal(r.ok, false);
  assert.match(r.error, /push failed/i);
  assert.equal(s.git('rev-parse', 'main'), before);
  assert.equal(s.git('status', '--porcelain'), '');
});

test('does not publish commits that were never pushed', async () => {
  const s = setup();
  const mine = s.commit('private.txt', 'not ready\n', 'unpushed');
  s.git('switch', 'work');
  const r = await s.merge();
  assert.equal(r.ok, false);
  assert.match(r.error, /not on Radicle yet/);
  assert.equal(s.git('rev-parse', 'main'), mine);
  assert.equal(s.git('rev-parse', '--abbrev-ref', 'HEAD'), 'work');
  assert.throws(() => execFileSync('git', ['--git-dir', s.bare, 'cat-file', '-e', mine], { stdio: 'ignore' }));
});

test('returns to a detached commit', async () => {
  const s = setup();
  const base = s.git('rev-parse', 'HEAD');
  s.git('switch', '--detach', base);
  const r = await s.merge();
  assert.equal(r.ok, true, r.error);
  assert.equal(s.git('rev-parse', '--abbrev-ref', 'HEAD'), 'HEAD');
  assert.equal(s.git('rev-parse', 'HEAD'), base);
});

test('keeps an ignored local file the patch would overwrite', async () => {
  for (const [local, added] of [['secret.env', 'secret.env'], ['cache/mine.txt', 'cache'], ['data', 'data/x.txt']]) {
    const s = setup();
    s.commit('.gitignore', '/secret.env\n/cache\n/data\n', 'ignore');
    s.git('push', 'rad', 'main');
    s.git('switch', '-C', 'work', 'main');
    mkdirSync(join(s.dir, added, '..'), { recursive: true });
    writeFileSync(join(s.dir, added), 'theirs\n');
    s.git('add', '-f', added);
    s.git('commit', '-m', 'adds it');
    const oid = s.git('rev-parse', 'HEAD');
    s.git('switch', 'main');
    rmSync(join(s.dir, added.split('/')[0]), { recursive: true, force: true });
    mkdirSync(join(s.dir, local, '..'), { recursive: true });
    writeFileSync(join(s.dir, local), 'MINE\n');
    const before = s.git('rev-parse', 'main');
    const r = await s.merge(oid);
    assert.equal(r.ok, false, local);
    assert.match(r.error, /overwrite/);
    assert.equal(readFileSync(join(s.dir, local), 'utf8'), 'MINE\n');
    assert.equal(s.git('rev-parse', 'main'), before);
  }
});

test('checks every value of the merge', async () => {
  const s = setup();
  for (const bad of [{ branch: '--force' }, { oid: 'HEAD' }, { rid: 'x' }, { revision: '; rm' }]) {
    const r = await mergePatch({ op: 'patch-merge', rid: RID, id: ID, revision: ID, oid: s.oid, branch: 'main', ...bad }, {});
    assert.equal(r.error, 'That action is not allowed.');
  }
});

test('issue and patch actions build checked arguments', () => {
  const base = { rid: RID, id: ID };
  assert.deepEqual(buildArgs({ op: 'issue-state', ...base, state: 'closed', reason: 'solved' }).at(-1), '--solved');
  assert.deepEqual(buildArgs({ op: 'patch-comment', ...base, revision: 'b'.repeat(40), body: '- item' }), ['patch', 'comment', 'b'.repeat(40), '--repo', RID, '--message=- item']);
  assert.equal(buildArgs({ op: 'patch-comment', ...base, body: 'x', replyTo: '--evil' }), null);
  assert.deepEqual(buildArgs({ op: 'patch-comment-react', ...base, revision: ID, comment: ID, emoji: '🎉', undo: true }).slice(-5), ['--react', ID, '--emoji', '🎉', '--undo']);
  assert.equal(buildArgs({ op: 'patch-comment-redact', ...base, revision: ID, comment: 'nope' }), null);
  assert.deepEqual(buildArgs({ op: 'patch-review', ...base, revision: ID, verdict: 'reject', summary: '' }).slice(-4), ['--revision', ID, '--reject', '--no-message']);
  assert.deepEqual(buildArgs({ op: 'patch-label', ...base, remove: ['old'] }).slice(-2), ['--delete', 'old']);
  assert.equal(buildArgs({ op: 'issue-label', ...base, add: ['--repo'] }), null);
});
