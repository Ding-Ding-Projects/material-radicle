import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createManager } from '../src/minecraft/manager.mjs';
import { runAction } from '../src/actions.mjs';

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
