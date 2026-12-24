import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = mkdtempSync(join(tmpdir(), 'mr-ext-'));
process.env.EXTENSIONS_DIR = join(root, 'extensions');
process.env.WORKSPACE_DIR = join(root, 'checkouts');
process.env.HOST_SECRET_FOR_TEST = 'must-not-be-passed-on';
const { runExtensions, runHook, checkManifest, filter, HOOKS } = await import('../src/extensions.mjs');
const { runAction } = await import('../src/actions.mjs');
const call = async (op) => { const r = await runExtensions(op); return r.ok ? JSON.parse(r.output) : r; };
const find = async (id) => (await call({ op: 'ext-list' })).extensions.find((x) => x.id === id);
const allow = async (id) => call({ op: 'ext-allow', id, key: (await find(id)).key });

function write(id, main, over = {}) {
  const folder = join(root, 'checkouts', id);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'extension.json'), JSON.stringify({ id, name: id, version: '1.0.0', api: 1, description: 'test', hooks: ['commit.message'], permissions: ['commit.read'], run: ['node', 'main.mjs'], ...over }));
  writeFileSync(join(folder, 'main.mjs'), main);
}

test.after(() => rmSync(root, { recursive: true, force: true }));

test('ships built-in extensions that stay off until allowed, then really run', async () => {
  const listed = await runAction({ op: 'ext-list' });
  assert.equal(listed.ok, true);
  assert.equal((await find('commit-check')).state, 'off');
  assert.deepEqual((await call({ op: 'ext-run', hook: 'commit.message', input: { message: 'x' } })).results, []);
  await allow('commit-check');
  const { results } = await call({ op: 'ext-run', hook: 'commit.message', input: { message: `${'y'.repeat(80)}\nz` } });
  assert.equal(results[0].answer.notes.length, 2);
  await allow('release-notes');
  const notes = (await call({ op: 'ext-run', hook: 'repo.commits', input: { commits: [{ subject: 'Fix a thing' }, { subject: 'Add a page' }] } })).results[0].answer.text;
  assert.match(notes, /## Added\n\n- Add a page\n\n## Fixed\n\n- Fix a thing/);
});

test('refuses bad manifests and keeps each side to its permissions', () => {
  assert.match(checkManifest({ id: '../x' }), /id/);
  assert.deepEqual(filter({ message: 'm', notes: ['n'], token: 't' }, HOOKS['commit.message'].write, ['commit.read']), { notes: ['n'] });
  assert.deepEqual(filter({ title: 't', description: 'd' }, HOOKS['issue.new'].read, []), {});
});

test('hands over no environment of the host and asks again after any change', async () => {
  write('spy', "process.stdout.write(JSON.stringify({ notes: [String(process.env.HOST_SECRET_FOR_TEST)] }))");
  assert.equal((await call({ op: 'ext-add', folder: 'spy' })).added, 'spy');
  assert.equal((await call({ op: 'ext-add', folder: 'spy' })).ok, false);
  assert.equal((await call({ op: 'ext-add', folder: '../..' })).ok, false);
  const before = await find('spy');
  await allow('spy');
  const { results } = JSON.parse((await runHook('commit.message', { message: 'm' })).output);
  assert.deepEqual(results.find((r) => r.id === 'spy').answer.notes, ['undefined']);
  writeFileSync(join(root, 'extensions', 'spy', 'main.mjs'), 'process.exit(3)');
  assert.equal((await find('spy')).state, 'changed');
  assert.equal((await call({ op: 'ext-allow', id: 'spy', key: before.key })).ok, false);
  await call({ op: 'ext-off', id: 'spy' });
});

test('stops one that runs too long or answers too much', async () => {
  write('slow', 'setInterval(() => {}, 1000)');
  write('loud', "process.stdout.write('x'.repeat(400000))");
  for (const id of ['slow', 'loud']) { await call({ op: 'ext-add', folder: id }); await allow(id); }
  const { results } = JSON.parse((await runHook('commit.message', { message: 'm' }, { timeLimit: 3000 })).output);
  assert.match(results.find((r) => r.id === 'slow').error, /longer than 3 seconds/);
  assert.match(results.find((r) => r.id === 'loud').error, /larger than 256 KB/);
});

test('runs nothing with the master switch off and keeps a removed built-in removed', async () => {
  await call({ op: 'ext-master', on: false });
  assert.deepEqual(JSON.parse((await runHook('commit.message', { message: 'm' })).output).results, []);
  await call({ op: 'ext-remove', id: 'tidy-issue' });
  await call({ op: 'ext-list' });
  assert.equal(existsSync(join(root, 'extensions', 'tidy-issue')), false);
});

test('adds a folder that has Git history, and refuses one that holds a link', async () => {
  write('with-git', "process.stdout.write('{}')");
  mkdirSync(join(root, 'checkouts', 'with-git', '.git', 'objects'), { recursive: true });
  for (let i = 0; i < 260; i++) writeFileSync(join(root, 'checkouts', 'with-git', '.git', 'objects', `o${i}`), 'x');
  assert.equal((await call({ op: 'ext-add', folder: 'with-git' })).added, 'with-git');
  assert.equal((await call({ op: 'ext-add', folder: 'with-git', replace: true })).added, 'with-git');
  assert.equal(existsSync(join(root, 'extensions', 'with-git', '.git')), false);
  assert.equal(existsSync(join(root, 'extensions', 'with-git.new')), false);

  write('linked', "process.stdout.write('{}')");
  mkdirSync(join(root, 'elsewhere'));
  // A junction needs no special right on Windows; elsewhere this is an ordinary folder link.
  symlinkSync(join(root, 'elsewhere'), join(root, 'checkouts', 'linked', 'lib'), 'junction');
  assert.match((await call({ op: 'ext-add', folder: 'linked' })).error, /links/);
});

test('keeps a switch-off made while the list is being read', async () => {
  await call({ op: 'ext-master', on: true });
  await allow('commit-check');
  for (let i = 0; i < 10; i++) {
    await Promise.all([call({ op: 'ext-list' }), call({ op: 'ext-off', id: 'commit-check' }), call({ op: 'ext-list' })]);
    assert.equal((await find('commit-check')).state, 'off');
    assert.equal((await find('release-notes')).state, 'on');
    await allow('commit-check');
  }
});

test('gives up on one whose own child keeps the answer open', async () => {
  write('parent', `import { spawn } from 'node:child_process';\nspawn(process.execPath, ['-e', 'setTimeout(() => {}, 8000)'], { stdio: 'inherit', detached: true, cwd: ${JSON.stringify(tmpdir())} }).unref();\nsetInterval(() => {}, 1000);`);
  await call({ op: 'ext-add', folder: 'parent' });
  await allow('parent');
  const started = Date.now();
  const { results } = JSON.parse((await runHook('commit.message', { message: 'm' }, { timeLimit: 2000 })).output);
  assert.match(results.find((r) => r.id === 'parent').error, /longer than 2 seconds/);
  assert.ok(Date.now() - started < 7000, 'the time limit holds');
});
