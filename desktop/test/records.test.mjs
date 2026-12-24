import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { createUpdater, parseSums, parseReleases } from '../src/records/updates.mjs';
import { createDataFolders, refusal } from '../src/records/data-folder.mjs';
import { createProblemLog, cleanDiagnostics } from '../src/records/problem-log.mjs';
import { createHistoryGit } from '../src/records/history-git.mjs';
import { run } from '../src/records/run.mjs';

const temp = () => mkdtemp(join(tmpdir(), 'mr-records-'));

test('an update is staged only when both checksums match, and installs only on restart', { skip: process.platform !== 'win32' && 'Squirrel is Windows only' }, async () => {
  const root = await temp();
  await mkdir(join(root, 'app-0.1.0'));
  await writeFile(join(root, 'Update.exe'), '');
  const pkg = 'package bytes';
  const sha = (k) => createHash(k).update(pkg).digest('hex');
  let sum = sha('sha256');
  const base = 'https://github.com/Ding-Ding-Projects/material-radicle/releases/download/x/';
  const fetchFn = async (url) => {
    if (url.startsWith('https://api.github.com/')) return new Response(JSON.stringify({ assets: ['SHA256SUMS.txt', 'RELEASES', 'M-0.1.2-full.nupkg'].map((name) => ({ name, browser_download_url: base + name })) }));
    if (url.endsWith('SHA256SUMS.txt')) return new Response(`${sum}  M-0.1.2-full.nupkg\n`);
    if (url.endsWith('RELEASES')) return new Response(`${sha('sha1').toUpperCase()} M-0.1.2-full.nupkg ${pkg.length}\n`);
    return new Response(pkg);
  };
  const calls = [];
  const spawnFn = (file, args) => { calls.push(args[0]); return { on: (e, fn) => { if (e === 'close') queueMicrotask(() => fn(0)); }, unref() {} }; };
  const u = createUpdater({ version: '0.1.0', execPath: join(root, 'app-0.1.0', 'M.exe'), stagingDir: join(root, 'staging'), fetchFn, spawnFn, quit: () => calls.push('quit') });
  assert.equal((await u.download('nonsense')).ok, false);
  sum = '0'.repeat(64);
  assert.match((await u.download('desktop-v0.1.2-2-abc')).error, /SHA-256/);
  assert.equal((await u.restart()).ok, false);
  sum = sha('sha256');
  assert.deepEqual(await u.download('desktop-v0.1.2-2-abc'), { ok: true });
  assert.deepEqual(calls, []);
  await u.restart();
  assert.deepEqual(calls, ['--update', '--processStartAndWait', 'quit']);
  await rm(root, { recursive: true, force: true });
});

test('release files are read strictly', () => {
  assert.equal(parseSums(`${'a'.repeat(64)} *dir\\name.exe`).get('name.exe'), 'a'.repeat(64));
  assert.equal(parseReleases(`${'A'.repeat(40)} ..\\evil-full.nupkg 1`).length, 0);
});

test('a data folder is filled at the next start and the old one is kept', async () => {
  const root = await temp();
  const old = join(root, 'old'), next = join(root, 'next');
  await mkdir(old);
  await writeFile(join(old, 'a.json'), '{}');
  const make = () => createDataFolders({ pointer: join(root, 'pointer.json'), defaults: { profile: old, saves: root }, forbidden: [join(root, 'system')] });
  const first = make();
  assert.equal(first.start(), old);
  assert.match(first.check(join(old, 'inside')), /inside/);
  assert.match(refusal(join(root, 'system', 'x'), { current: old, forbidden: [join(root, 'system')] }), /system/);
  assert.equal(first.apply('profile', next, 'copy').ok, true);
  assert.equal(make().start(), next);
  assert.equal(await readFile(join(next, 'a.json'), 'utf8'), '{}');
  assert.equal(await readFile(join(old, 'a.json'), 'utf8'), '{}');
  await rm(root, { recursive: true, force: true });
});

test('the problem log sends only to a private repository, once an hour, without repeating', async () => {
  const root = await temp();
  let visibility = 'PRIVATE', stored = '', puts = 0, clock = 10_000_000;
  const gh = async (args, input) => {
    if (args[1] === 'user') return { ok: true, output: 'me\n' };
    if (args[0] === 'repo') return { ok: true, output: JSON.stringify({ visibility, viewerPermission: 'ADMIN' }) };
    if (args.includes('PUT')) { puts++; stored = JSON.parse(input).content; return { ok: true, output: '{}' }; }
    return stored ? { ok: true, output: stored } : { ok: false, output: '', error: 'Not Found' };
  };
  const log = createProblemLog({ file: join(root, 'log.json'), gh, now: () => clock });
  const item = { category: 'action', code: 'git-push', count: 1, first: '2026-12-23T00:00:00Z', last: '2026-12-23T00:00:00Z', version: '0.1.0', message: '/home/me' };
  await log.add([item]);
  assert.equal((await log.status()).queued, 0, 'off by default');
  visibility = 'PUBLIC';
  assert.match((await log.setRepo('log', false)).error, /not private/);
  visibility = 'PRIVATE';
  await log.setRepo('log', false);
  await log.setEnabled(true);
  await log.add([item]);
  assert.deepEqual(await log.send(), { ok: true });
  assert.ok(!Buffer.from(stored, 'base64').toString().includes('/home/me'));
  stored = '';
  await log.add([item]);
  assert.match((await log.send()).error, /hour/);
  clock += 3_600_001;
  visibility = 'PUBLIC';
  assert.match((await log.send()).error, /not private/);
  assert.equal(puts, 1);
  assert.equal(cleanDiagnostics([{ ...item, code: 'rm -rf' }]).length, 0);
  await rm(root, { recursive: true, force: true });
});

test('the history is committed to a repository that holds nothing else', async () => {
  const dir = await temp();
  await writeFile(join(dir, 'hosts.json'), 'session');
  const save = createHistoryGit({ dir, run });
  assert.equal((await save([{ at: 1, kind: 'git' }])).ok, true);
  const files = await run('git', ['-C', dir, 'ls-files']);
  assert.deepEqual(files.output.trim().split('\n').sort(), ['.gitignore', 'history/history.json']);
  await rm(dir, { recursive: true, force: true });
});

test('copying a profile back does not mix it with the data already there', async () => {
  const root = await temp();
  const home = join(root, 'home');
  const away = join(root, 'away');
  await mkdir(home);
  await writeFile(join(home, 'stale.log'), 'old');
  const pointer = join(root, 'pointer.json');
  await mkdir(away);
  await writeFile(join(away, 'current.txt'), 'new');
  await writeFile(pointer, JSON.stringify({ profile: away, pending: { mode: 'copy' } }));
  const folders = createDataFolders({ pointer, defaults: { profile: home, saves: root }, forbidden: [] });
  assert.equal(folders.start(), home);
  assert.equal(await readFile(join(home, 'current.txt'), 'utf8'), 'new');
  await assert.rejects(readFile(join(home, 'stale.log'), 'utf8'));
  const kept = (await readdir(root)).find((n) => n.startsWith('home.previous-'));
  assert.equal(await readFile(join(root, kept, 'stale.log'), 'utf8'), 'old');
  await rm(root, { recursive: true, force: true });
});
