import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, symlink, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createManager } from '../src/minecraft/manager.mjs';
import { runAction } from '../src/actions.mjs';
import * as backup from '../src/minecraft/backup.mjs';
import { parse, change } from '../src/minecraft/settings.mjs';

const JAR = Buffer.from('not really a jar');
const sha1 = (b) => createHash('sha1').update(b).digest('hex');
function publisher({ file = JAR, host = 'piston-data.mojang.com' } = {}) {
  const version = Buffer.from(JSON.stringify({ javaVersion: { majorVersion: 21 }, downloads: { server: { url: `https://${host}/server.jar`, sha1: sha1(JAR), size: JAR.length } } }));
  const manifest = JSON.stringify({ versions: [{ id: '1.21.4', type: 'release', url: 'https://piston-meta.mojang.com/v.json', sha1: sha1(version) }] });
  return async (url) => new Response(url.endsWith('manifest_v2.json') ? manifest : url.endsWith('v.json') ? version : file);
}
const fake = { command: process.execPath, prefix: [fileURLToPath(new URL('./fixtures/fake-java.mjs', import.meta.url))] };

async function setup(options = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'mc-'));
  const m = createManager({ dir, fetcher: publisher(options), java: options.java ?? fake, forceAfter: 2000 });
  const ask = async (op, more = {}) => { const r = await m.action({ op, ...more }); return r.ok ? JSON.parse(r.output) : r; };
  return { dir, m, ask };
}
const until = async (fn) => { for (let i = 0; i < 200; i++) { if (await fn()) return; await new Promise((d) => setTimeout(d, 25)); } assert.fail('timed out'); };

test('the server manager is reachable through the host actions', async () => {
  assert.equal((await runAction({ op: 'mc-nothing' })).error, 'That action is not allowed.');
});

test('a file that fails the publisher checksum is not kept, and no other address is asked', async () => {
  for (const options of [{ file: Buffer.from('something else entirely') }, { host: 'example.com' }]) {
    const { dir, ask } = await setup(options);
    const s = await ask('mc-create', { name: 'Bad', version: '1.21.4' });
    assert.equal((await ask('mc-download', { id: s.id })).ok, false);
    assert.equal((await ask('mc-list'))[0].downloaded, false);
    await rm(dir, { recursive: true, force: true });
  }
});

test('create, download, accept, run, players, backup, stop and restore', async () => {
  const { dir, m, ask } = await setup();
  try {
    const { id } = await ask('mc-create', { name: 'Garden', version: '1.21.4' });
    await ask('mc-download', { id });
    assert.match((await ask('mc-start', { id })).error, /licence/);
    await ask('mc-accept', { id, accept: true });
    await ask('mc-settings-set', { id, values: { motd: 'Hello', difficulty: 'hard' } });
    assert.equal((await ask('mc-settings-set', { id, values: { difficulty: 'brutal' } })).ok, false);
    await ask('mc-start', { id });
    await until(async () => (await ask('mc-view', { id })).state === 'running');
    assert.match((await ask('mc-start', { id })).error, /already/);
    assert.match((await ask('mc-settings-set', { id, values: { motd: 'x' } })).error, /Stop/);
    assert.equal((await ask('mc-command', { id, command: 'say a\nstop' })).ok, false);
    await ask('mc-command', { id, command: 'join' });
    await ask('mc-command', { id, command: 'fake' });
    await until(async () => (await ask('mc-players', { id })).online.length === 1);
    assert.equal((await ask('mc-player', { id, action: 'allow', name: 'a b' })).ok, false);
    await ask('mc-player', { id, action: 'allow', name: 'Robin' });
    await until(async () => (await ask('mc-players', { id })).allowed.includes('Robin'));
    // Both lines above that imitate the server from chat have been read by now.
    assert.deepEqual((await ask('mc-players', { id })).online, ['Robin']);
    const copy = await ask('mc-backup', { id });
    assert.ok(copy.files >= 3);
    assert.match((await ask('mc-stop', { id, force: true })).error, /first/);
    assert.match((await ask('mc-restore', { id, backup: copy.name })).error, /Stop/);
    await ask('mc-stop', { id });
    await until(async () => (await ask('mc-view', { id })).state === 'stopped');
    assert.equal((await ask('mc-view', { id })).crashed, false);
    const file = join(dir, id, 'files', 'server.properties');
    await writeFile(file, `${await readFile(file, 'utf8')}# mine\nmade-up=1\n`);
    await ask('mc-settings-set', { id, values: { motd: 'Changed' } });
    assert.match(await readFile(file, 'utf8'), /# mine\nmade-up=1/);
    await ask('mc-restore', { id, backup: copy.name });
    assert.equal((await ask('mc-settings', { id })).values.motd, 'Hello');
    assert.equal((await ask('mc-backups', { id })).length, 2);
  } finally { await m.shutdown(); await rm(dir, { recursive: true, force: true }); }
});

test('a missing Java and a copy that may still run are said, not guessed', async () => {
  const { dir, ask } = await setup({ java: { command: 'no-such-java-here', prefix: [] } });
  const { id } = await ask('mc-create', { name: 'No Java', version: '1.21.4' });
  await ask('mc-download', { id });
  await ask('mc-accept', { id, accept: true });
  assert.match((await ask('mc-start', { id })).error, /Java was not found/);
  await writeFile(join(dir, id, 'server.pid'), String(process.pid));
  assert.equal((await ask('mc-view', { id })).state, 'unknown');
  assert.match((await ask('mc-start', { id })).error, /may still be running/);
  await rm(dir, { recursive: true, force: true });
});

test('a world cannot be moved out of reach of the backups', async () => {
  for (const name of ['..', '../other', 'a/b', 'a\\b', 'C:world', 'logs', 'Cache', 'versions.']) assert.throws(() => change('', { 'level-name': name }), name);
  assert.equal(parse(change('', { 'level-name': 'My world' }))['level-name'], 'My world');
  const { dir, ask } = await setup();
  const { id } = await ask('mc-create', { name: 'Moved', version: '1.21.4' });
  await writeFile(join(dir, id, 'files', 'server.properties'), 'level-name=../elsewhere\n');
  assert.match((await ask('mc-backup', { id })).error, /no backup/);
  await rm(dir, { recursive: true, force: true });
});

test('backups hold deeper folders, refuse links, and leave the licence answer alone', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc-'));
  const [files, backups] = [join(dir, 'files'), join(dir, 'backups')];
  await mkdir(join(files, 'world', 'logs'), { recursive: true });
  await writeFile(join(files, 'world', 'logs', 'kept'), 'x');
  const first = await backup.make(files, backups);
  assert.equal(first.files, 1);
  await writeFile(join(files, 'eula.txt'), 'eula=true\n');
  await backup.restore(files, backups, first.name);
  assert.equal(await readFile(join(files, 'eula.txt'), 'utf8'), 'eula=true\n');
  await writeFile(join(backups, first.name, 'files', 'world', 'logs', 'kept'), 'damaged');
  await assert.rejects(backup.restore(files, backups, first.name), /no longer matches/);
  await mkdir(join(dir, 'outside'));
  await symlink(join(dir, 'outside'), join(files, 'linked'), 'junction');
  await assert.rejects(backup.make(files, backups, new Date(0)), /link/);
  await rm(dir, { recursive: true, force: true });
});

test('Java escapes are read once and written once', () => {
  const text = 'motd=A\\:B \\u00e9 c\\\\d\n';
  assert.equal(parse(text).motd, 'A:B é c\\d');
  assert.equal(change(text, { motd: parse(text).motd }), text);
  assert.equal(parse(change(text, { motd: 'e\\f' })).motd, 'e\\f');
});
