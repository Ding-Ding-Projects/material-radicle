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
import * as zip from '../src/minecraft/zip.mjs';
import { existsSync } from 'node:fs';
import { crc32 } from 'node:zlib';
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
  await assert.rejects(backup.restore(files, backups, first.name), /not as it was/);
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

test('worlds are listed, copied out, brought back in, renamed and switched, each change after a backup', async () => {
  const { dir, m, ask } = await setup();
  try {
    const { id } = await ask('mc-create', { name: 'Worlds', version: '1.21.4' });
    const files = join(dir, id, 'files');
    await mkdir(join(files, 'world', 'region'), { recursive: true });
    await writeFile(join(files, 'world', 'level.dat'), 'level');
    await writeFile(join(files, 'world', 'region', 'r.0.0.mca'), 'x'.repeat(5000));
    await mkdir(join(files, 'world_nether'));
    await writeFile(join(files, 'world_nether', 'level.dat'), 'nether');
    assert.deepEqual((await ask('mc-worlds', { id })).map((w) => [w.name, w.active]), [['world', true]]);
    const out = await ask('mc-world-export', { id, name: 'world' });
    const ticket = m.takeDownload(out.url.split('/').at(-1));
    assert.equal(ticket.name, 'world.zip');
    assert.equal(m.takeDownload(out.url.split('/').at(-1)), null);
    const bytes = await readFile(ticket.path);
    await ask('mc-world-piece', { id, offset: 0, data: bytes.subarray(0, 100) });
    assert.match((await ask('mc-world-piece', { id, offset: 7, data: bytes })).error, /place/);
    await ask('mc-world-piece', { id, offset: 100, data: bytes.subarray(100) });
    assert.match((await ask('mc-world-add', { id, name: 'World' })).error, /already/);
    await ask('mc-world-piece', { id, offset: 0, data: bytes });
    const added = await ask('mc-world-add', { id, name: 'spare' });
    assert.ok(added.backup);
    assert.equal(await readFile(join(files, 'spare', 'region', 'r.0.0.mca'), 'utf8'), 'x'.repeat(5000));
    assert.equal(await readFile(join(files, 'spare_nether', 'level.dat'), 'utf8'), 'nether');
    await ask('mc-world-use', { id, name: 'spare' });
    await ask('mc-world-rename', { id, from: 'spare', to: 'home' });
    assert.equal((await ask('mc-settings', { id })).values['level-name'], 'home');
    assert.deepEqual((await ask('mc-worlds', { id })).map((w) => [w.name, w.active]), [['home', true], ['world', false]]);
    assert.ok(existsSync(join(files, 'home_nether')));
    assert.equal((await ask('mc-world-rename', { id, from: 'home', to: '../up' })).ok, false);
    assert.equal((await ask('mc-world-use', { id, name: '..' })).ok, false);
    assert.equal((await ask('mc-backups', { id })).length, 3);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

/** A ZIP with one stored entry, written by hand so that it can say things a real tool would not. */
function hostile(name, { mode = 0o100644, size } = {}) {
  const data = Buffer.from('boom');
  const label = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt32LE(crc32(data), 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(size ?? data.length, 22); local.writeUInt16LE(label.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0); local.copy(central, 16, 14, 26); central.writeUInt16LE(label.length, 28); central.writeUInt32LE((mode << 16) >>> 0, 38);
  const at = local.length + label.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(central.length + label.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([local, label, data, central, label, end]);
}

test('a ZIP cannot write outside its folder, make a link, or lie about its size', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc-zip-'));
  const file = join(dir, 'a.zip');
  for (const bad of [hostile('../out'), hostile('/etc/passwd'), hostile('a/..\\b'), hostile('c:/x'), hostile('l', { mode: 0o120777 })]) {
    await writeFile(file, bad);
    await assert.rejects(zip.entries(file));
  }
  await writeFile(file, hostile('level.dat', { size: 2 }));
  await assert.rejects(zip.unpack(file, await zip.entries(file), join(dir, 'to')), /damaged/);
  await rm(dir, { recursive: true, force: true });
});

/** PaperMC and FabricMC as they answered on the day, cut down to what is read. */
function others({ tamper = '' } = {}) {
  const sha256 = (b) => createHash('sha256').update(b).digest('hex');
  const mojang = publisher();
  const file = (name) => Buffer.from(`bytes of ${name}`);
  return async (url) => {
    const bytes = (name) => new Response(name === tamper ? 'other bytes' : file(name));
    const say = (value) => new Response(JSON.stringify(value));
    if (url === 'https://fill.papermc.io/v3/projects/paper') return say({ versions: { '1.21': ['1.21.4', '1.21.4-rc1'] } });
    if (url.endsWith('/versions/1.21.4')) return say({ version: { java: { version: { minimum: 21 } } } });
    if (url.endsWith('/versions/1.21.4/builds')) return say([
      { id: 3, channel: 'ALPHA', downloads: {} },
      { id: 2, channel: 'STABLE', downloads: { 'server:default': { url: 'https://fill-data.papermc.io/paper.jar', size: file('paper').length, checksums: { sha256: sha256(file('paper')) } } } },
    ]);
    if (url.endsWith('paper.jar')) return bytes('paper');
    if (url.endsWith('/versions/loader')) return say([{ version: '9.9.9', stable: false }, { version: '0.17.0', stable: true }]);
    if (url.endsWith('/server/json')) return say({ mainClass: 'net.fabricmc.loader.impl.launch.knot.KnotServer', libraries: [{ name: 'org.ow2.asm:asm:9.8', sha256: sha256(file('asm-9.8.jar')) }, { name: 'net.fabricmc:fabric-loader:0.17.0' }] });
    if (url.endsWith('.jar.sha256')) return new Response(sha256(file('fabric-loader-0.17.0.jar')));
    if (url.startsWith('https://maven.fabricmc.net/')) return bytes(url.split('/').at(-1));
    return mojang(url);
  };
}

test('Paper and Fabric come from their publishers with checksums, and Fabric starts from its libraries', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc-'));
  const asking = (fetcher) => {
    const m = createManager({ dir, fetcher, java: fake });
    return async (op, more = {}) => { const r = await m.action({ op, ...more }); return r.ok ? JSON.parse(r.output) : r; };
  };
  try {
    const ask = asking(others());
    assert.deepEqual(await ask('mc-versions', { kind: 'paper' }), [{ id: '1.21.4', type: 'release' }, { id: '1.21.4-rc1', type: 'snapshot' }]);
    assert.equal((await ask('mc-create', { name: 'x', version: '1.21.4', kind: 'forge' })).ok, false);
    const paper = await ask('mc-create', { name: 'Paper', version: '1.21.4', kind: 'paper' });
    assert.equal((await ask('mc-download', { id: paper.id })).build, 2);
    assert.equal(await readFile(join(dir, paper.id, 'files', 'server.jar'), 'utf8'), 'bytes of paper');

    const bad = await ask('mc-create', { name: 'Bad', version: '1.21.4', kind: 'fabric' });
    assert.match((await asking(others({ tamper: 'fabric-loader-0.17.0.jar' }))('mc-download', { id: bad.id })).error, /checksum/);
    assert.equal(existsSync(join(dir, bad.id, 'files', 'libraries', 'fabric')), false);

    const { id } = await ask('mc-create', { name: 'Fabric', version: '1.21.4', kind: 'fabric' });
    assert.equal((await ask('mc-download', { id })).loader, '0.17.0');
    await ask('mc-accept', { id, accept: true });
    await ask('mc-start', { id });
    await until(async () => (await ask('mc-view', { id })).state === 'running');
    const args = JSON.parse(await readFile(join(dir, id, 'files', 'started-with.json'), 'utf8'));
    assert.ok(args.includes('-Dfabric.gameJarPath=server.jar'));
    const classpath = args[args.indexOf('-cp') + 1];
    assert.match(classpath, /asm-9\.8\.jar.+fabric-loader-0\.17\.0\.jar/);
    await ask('mc-stop', { id });
    await until(async () => (await ask('mc-view', { id })).state === 'stopped');
  } finally { await rm(dir, { recursive: true, force: true }); }
});

function modrinth({ tamper = false } = {}) {
  const paper = others();
  const jar = (name) => Buffer.from(`jar ${name}`);
  const sha512 = (b) => createHash('sha512').update(b).digest('hex');
  return async (url) => {
    const say = (value) => new Response(JSON.stringify(value));
    if (url.includes('api.modrinth.com/v2/search')) return say({ hits: [{ project_id: 'AAAA', title: 'Homes', description: 'Set a home', downloads: 5 }] });
    const version = /\/project\/(\w+)\/version\?/.exec(url)?.[1];
    if (version) return say([{ version_number: '2.0', version_type: 'release', game_versions: ['1.21.4'], loaders: ['paper'], dependencies: version === 'AAAA' ? [{ project_id: 'BBBB', dependency_type: 'required' }] : [], files: [{ primary: true, filename: `${version}.jar`, url: `https://cdn.modrinth.com/${version}.jar`, size: jar(version).length, hashes: { sha512: sha512(jar(version)) } }] }]);
    const project = /\/project\/(\w+)$/.exec(url)?.[1];
    if (project) return say({ id: project, title: project === 'AAAA' ? 'Homes' : 'Library' });
    const file = /cdn\.modrinth\.com\/(\w+)\.jar/.exec(url)?.[1];
    if (file) return new Response(tamper && file === 'BBBB' ? 'something else' : jar(file));
    return paper(url);
  };
}

test('add-ons are installed with what they require, checked, turned off and removed, each after a backup', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc-'));
  const asking = (fetcher) => {
    const m = createManager({ dir, fetcher, java: fake });
    return async (op, more = {}) => { const r = await m.action({ op, ...more }); return r.ok ? JSON.parse(r.output) : r; };
  };
  try {
    const ask = asking(modrinth());
    const plain_ = await ask('mc-create', { name: 'Plain', version: '1.21.4' });
    assert.match((await ask('mc-addon-search', { id: plain_.id, query: 'homes' })).error, /Vanilla/);
    const { id } = await ask('mc-create', { name: 'P', version: '1.21.4', kind: 'paper' });
    assert.equal((await ask('mc-addon-search', { id, query: 'homes' }))[0].project, 'AAAA');
    const plugins = join(dir, id, 'files', 'plugins');
    assert.match((await asking(modrinth({ tamper: true }))('mc-addon-install', { id, project: 'AAAA' })).error, /checksum/);
    assert.deepEqual(await ask('mc-addons', { id }), []);
    assert.deepEqual((await ask('mc-addon-install', { id, project: 'AAAA' })).changed, ['Homes', 'Library']);
    assert.deepEqual((await ask('mc-addons', { id })).map((a) => [a.title, a.version, a.on]), [['Homes', '2.0', true], ['Library', '2.0', true]]);
    await ask('mc-addon-turn', { id, file: 'AAAA.jar', on: false });
    assert.ok(existsSync(join(plugins, 'AAAA.jar.disabled')));
    await ask('mc-addon-remove', { id, file: 'AAAA.jar' });
    assert.equal(existsSync(join(plugins, 'AAAA.jar.disabled')), false);
    assert.equal((await ask('mc-addon-remove', { id, file: '../server.jar' })).ok, false);
    assert.equal((await ask('mc-backups', { id })).length, 4);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('the schedule backs up and restarts once a day and keeps only as many of its own backups as asked', async () => {
  const { dir, m, ask } = await setup();
  try {
    const { id } = await ask('mc-create', { name: 'Clock', version: '1.21.4' });
    await ask('mc-download', { id });
    await ask('mc-accept', { id, accept: true });
    const byHand = await ask('mc-backup', { id });
    assert.equal((await ask('mc-schedule-set', { id, restartAt: '25:00', backupAt: '', keep: 2 })).ok, false);
    assert.equal((await ask('mc-schedule-set', { id, restartAt: '', backupAt: '04:00', keep: 0 })).ok, false);
    await ask('mc-schedule-set', { id, restartAt: '04:00', backupAt: '04:00', keep: 2 });
    const year = new Date().getFullYear() + 1;
    await m.tick(new Date(year, 0, 1, 3, 59));
    assert.equal((await ask('mc-backups', { id })).length, 1);
    for (let d = 1; d <= 3; d++) {
      await m.tick(new Date(year, 0, d, 4, 0));
      await m.tick(new Date(year, 0, d, 4, 1));
      await new Promise((r) => setTimeout(r, 5));
    }
    const kept = await ask('mc-backups', { id });
    assert.deepEqual(kept.map((b) => b.why), ['schedule', 'schedule', undefined]);
    assert.equal(kept.at(-1).name, byHand.name);
    const { last } = await ask('mc-schedule', { id });
    assert.equal(last.backup.ok, true);
    assert.equal(last.restart.skipped, true);
    assert.equal((await ask('mc-view', { id })).state, 'stopped');
    await ask('mc-start', { id });
    await until(async () => (await ask('mc-view', { id })).state === 'running');
    const { since } = await ask('mc-view', { id });
    await m.tick(new Date(year, 0, 9, 4, 0));
    await until(async () => (await ask('mc-view', { id })).state === 'running');
    assert.notEqual((await ask('mc-view', { id })).since, since);
    assert.equal((await ask('mc-schedule', { id })).last.restart.skipped, undefined);
    await ask('mc-stop', { id });
    await until(async () => (await ask('mc-view', { id })).state === 'stopped');
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('a restore checks every file, so a change that keeps the count and size is still refused', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc-sum-'));
  const [files, backups] = [join(dir, 'files'), join(dir, 'backups')];
  await mkdir(join(files, 'world'), { recursive: true });
  await writeFile(join(files, 'world', 'level.dat'), 'good');
  const made = await backup.make(files, backups, new Date(0));
  await writeFile(join(files, 'world', 'level.dat'), 'now!');
  await writeFile(join(backups, made.name, 'files', 'world', 'level.dat'), 'evil');
  await assert.rejects(backup.restore(files, backups, made.name), /level\.dat/);
  assert.equal(await readFile(join(files, 'world', 'level.dat'), 'utf8'), 'now!');
  await writeFile(join(backups, made.name, 'files', 'world', 'level.dat'), 'good');
  await backup.restore(files, backups, made.name);
  assert.equal(await readFile(join(files, 'world', 'level.dat'), 'utf8'), 'good');
  await rm(dir, { recursive: true, force: true });
});
