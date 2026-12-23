import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const ws = mkdtempSync(join(tmpdir(), 'mr-ws-'));
process.env.WORKSPACE_DIR = ws;
process.env.CHEAP_LFS_STORE = join(ws, '.store');
const { runGit, gitArgs, safePath } = await import('../src/git.mjs');
const lfs = await import('../src/cheap-lfs.mjs');

const repo = join(ws, 'demo');
mkdirSync(repo);
const git = (...a) => execFileSync('git', a, { cwd: repo, encoding: 'utf8' });
git('init', '-q', '-b', 'main');
git('config', 'user.email', 't@example.invalid');
git('config', 'user.name', 'Test');
writeFileSync(join(repo, 'a.txt'), 'hello\n');
git('add', '.');
git('commit', '-qm', 'first');

test('refuses paths and values outside the rules', () => {
  assert.equal(safePath('../../etc'), null);
  assert.equal(gitArgs({ op: 'git-stage', files: ['../x'] }, repo), null);
  assert.equal(gitArgs({ op: 'git-switch', name: '--upload-pack=evil' }, repo), null);
  assert.equal(gitArgs({ op: 'git-shell' }, repo), null);
});

test('status, stage, commit, branch and log work', async () => {
  writeFileSync(join(repo, 'b.txt'), 'two\n');
  const st = await runGit({ op: 'git-status', dir: 'demo' });
  assert.ok(st.ok);
  assert.match(st.output, /\? b\.txt/);
  assert.ok((await runGit({ op: 'git-stage', dir: 'demo', files: ['b.txt'] })).ok);
  assert.ok((await runGit({ op: 'git-commit', dir: 'demo', message: 'second $(not a shell)' })).ok);
  assert.ok((await runGit({ op: 'git-branch-create', dir: 'demo', name: 'feature/x' })).ok);
  const log = await runGit({ op: 'git-log', dir: 'demo' });
  assert.match(log.output, /second \$\(not a shell\)/);
  const br = await runGit({ op: 'git-branches', dir: 'demo' });
  assert.match(br.output, /feature\/x/);
  // Fields are split by the unit separator, which the app's parser relies on.
  const row = br.output.split('\n').find((l) => l.startsWith('feature/x'));
  assert.equal(row.split('\x1f')[0], 'feature/x');
  assert.match(row.split('\x1f')[1], /^[0-9a-f]{40}$/);
  await runGit({ op: 'git-tag-create', dir: 'demo', name: 'v1' });
  const tags = await runGit({ op: 'git-tags', dir: 'demo' });
  assert.equal(tags.output.split('\n')[0].split('\x1f')[0], 'v1');
});

test('cheap lfs pins a file, lists it and restores it only when the bytes match', async () => {
  const big = Buffer.alloc(300_000, 7);
  writeFileSync(join(repo, 'big.bin'), big);
  const p = await runGit({ op: 'lfs-pin', dir: 'demo', file: 'big.bin' });
  assert.ok(p.ok, p.error);
  const ptr = readFileSync(join(repo, 'big.bin'), 'utf8');
  assert.ok(lfs.parsePointer(ptr));
  git('add', 'big.bin'); git('commit', '-qm', 'pointer');
  const l = JSON.parse((await runGit({ op: 'lfs-list', dir: 'demo' })).output);
  assert.equal(l[0].file, 'big.bin');
  const info = lfs.parsePointer(ptr);
  writeFileSync(join(process.env.CHEAP_LFS_STORE, info.object), Buffer.alloc(300_000, 9));
  const bad = await runGit({ op: 'lfs-materialize', dir: 'demo', file: 'big.bin' });
  assert.equal(bad.ok, false);
  assert.equal(readFileSync(join(repo, 'big.bin'), 'utf8'), ptr);
  writeFileSync(join(process.env.CHEAP_LFS_STORE, info.object), big);
  const good = await runGit({ op: 'lfs-materialize', dir: 'demo', file: 'big.bin' });
  assert.ok(good.ok, good.error);
  assert.equal(readFileSync(join(repo, 'big.bin')).length, 300_000);
});
