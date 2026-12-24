// Encrypted storage disks and resumable uploads, end to end against the stand-in rad with a
// lowered fetch limit. The real 500 MiB default is checked in storage-split.test.mjs.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, readdir, stat } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fakeRad } from './fake-rad.mjs';

const root = await mkdtemp(join(tmpdir(), 'mr-disk-'));
process.env.STORAGE_DIR = join(root, 'pc1');
process.env.UPLOAD_DIR = join(root, 'uploads');
process.env.SPLIT_FETCH_LIMIT = '256 KiB';
process.env.STORAGE_TEST_ITERATIONS = '1000';
process.env.RAD_HOME = join(root, 'radhome');

const disk = await import('../src/storage-disk.mjs');
const up = await import('../src/uploads.mjs');
const { runStorage } = await import('../src/storage-actions.mjs');
const { radicleParts } = await import('../src/split-radicle.mjs');
const sp = await import('../src/split-parts.mjs');
const { createServer } = await import('../src/server.mjs');

const PW = 'Tr0ub4dor & horse battery';
const limit = 256 * 1024;
const net = fakeRad(join(root, 'net'), { limit });
const tools = (work) => radicleParts({ workRoot: work, run: net.run });
const write = async (name, bytes) => { const p = join(root, name); await writeFile(p, bytes); return p; };
const pieces = async function* (buf, step = 50_000) { for (let i = 0; i < buf.length; i += step) yield buf.subarray(i, i + step); };

after(() => disk.lockAll());

describe('a storage disk on this computer', () => {
  test('needs a real password, and only that password opens it', async () => {
    await assert.rejects(disk.createDisk({ name: 'weak', password: 'short' }), /at least 8/);
    await assert.rejects(disk.createDisk({ name: 'weak', password: 'aaaaaaaaaaaa' }), /more than one kind/);
    const d = await disk.createDisk({ name: 'family-photos', password: PW, visibility: 'private', allow: ['z6MkdemoBoVtJ3H5S2x9a8aMhYQK1n2dE7bE7Q6pGx3Ddemo'], letter: 'r', size: 10 * 1024 * 1024 });
    assert.equal(d.locked, false);
    assert.equal(d.letter, 'R:');
    assert.equal(d.mounted, false, 'nothing claims a mounted drive');
    assert.deepEqual(d.allow, ['did:key:z6MkdemoBoVtJ3H5S2x9a8aMhYQK1n2dE7bE7Q6pGx3Ddemo']);
    const src = await write('holiday.jpg', randomBytes(120_000));
    await disk.addFileFromPath('family-photos', src, '2025 holiday/holiday.jpg');
    assert.deepEqual((await disk.listFiles('family-photos')).map((f) => f.path), ['2025 holiday/holiday.jpg']);
    await disk.lockDisk('family-photos');
    await assert.rejects(disk.listFiles('family-photos'), /locked/);
    await assert.rejects(disk.unlockDisk('family-photos', 'not the password'), /does not open/);
    await disk.unlockDisk('family-photos', PW);
    await disk.exportFile('family-photos', '2025 holiday/holiday.jpg', join(root, 'back.jpg'));
    assert.deepEqual(await readFile(join(root, 'back.jpg')), await readFile(src));
  });

  test('keeps no password and no file name in clear on disk', async () => {
    const dir = join(process.env.STORAGE_DIR, 'disks', 'family-photos');
    const all = [];
    const walk = async (d) => { for (const e of await readdir(d, { withFileTypes: true })) { if (e.isDirectory()) await walk(join(d, e.name)); else all.push(await readFile(join(d, e.name))); } };
    await walk(dir);
    for (const b of all) {
      assert.equal(b.includes(Buffer.from(PW)), false);
      assert.equal(b.includes(Buffer.from('holiday')), false);
    }
    const listed = JSON.stringify(await disk.listDisks());
    assert.equal(listed.includes(PW), false);
    const r = await runStorage({ op: 'storage-unlock', name: 'family-photos', password: 'wrong password!' });
    assert.equal(r.ok, false);
    assert.equal(`${r.error}${r.output}`.includes('wrong password!'), false, 'a password never comes back in an answer');
  });

  test('refuses more than its size', async () => {
    const big = await write('too-big.bin', randomBytes(11 * 1024 * 1024));
    await assert.rejects(disk.addFileFromPath('family-photos', big, 'too-big.bin'), /room/);
  });
});

describe('syncing a disk to Radicle in parts', () => {
  let master;
  test('cuts the disk into parts under the limit, with an encrypted manifest', async () => {
    for (let i = 0; i < 4; i++) await disk.addFileFromPath('family-photos', await write(`p${i}.bin`, randomBytes(150_000)), `Wedding/p${i}.bin`);
    const r = await disk.syncDisk('family-photos', { tools: tools(join(root, 'w1')) });
    master = r.master;
    assert.ok(r.parts.length >= 3, `${r.parts.length} parts`);
    for (const rid of [...r.parts, master]) assert.ok(net.packSize(join(net.storage, rid.slice(4))) <= limit, 'every repository fits in one fetch');
    // The master shows only the format and the part ids: no file names, no sizes.
    const shown = spawnSync('git', ['show', 'HEAD:master.json'], { cwd: join(net.storage, master.slice(4)) }).stdout.toString();
    assert.deepEqual(Object.keys(JSON.parse(shown)), ['format', 'encrypted', 'parts']);
    assert.ok(!/Wedding|holiday|p0\.bin/.test(shown));
    assert.ok(net.calls.some((a) => a[0] === 'init' && a.includes('--private')));
    assert.ok(!net.calls.some((a) => a[0] === 'sync'), 'a private disk is never announced');
    assert.ok(!net.calls.some((a) => a.some((x) => String(x).includes('family-photos'))), 'the disk name stays off Radicle');
  });

  test('a second sync sends only the parts that changed', async () => {
    const before = net.calls.length;
    await disk.addFileFromPath('family-photos', await write('new.bin', randomBytes(20_000)), 'new.bin');
    const r = await disk.syncDisk('family-photos', { tools: tools(join(root, 'w1')) });
    assert.ok(r.kept >= 2, `kept ${r.kept}`);
    assert.ok(r.sent <= 2, `sent ${r.sent}`);
    assert.equal(r.master, master, 'the same master repository is updated');
    assert.ok(net.calls.slice(before).filter((a) => a[0] === 'init').length <= 1, 'at most one new part repository');
  });

  test('another computer fetches it, checks every part and opens it with the password', async () => {
    process.env.STORAGE_DIR = join(root, 'pc2');
    try {
      await assert.rejects(disk.importDisk({ name: 'copy', master, password: 'wrong password' }, { tools: tools(join(root, 'w2')) }));
      assert.equal(await stat(join(root, 'pc2', 'disks', 'copy')).catch(() => null), null, 'nothing is kept after a refusal');
      const d = await disk.importDisk({ name: 'copy', master, password: PW }, { tools: tools(join(root, 'w3')) });
      assert.equal(d.readOnly, true);
      const files = (await disk.listFiles('copy')).map((f) => f.path).sort();
      assert.deepEqual(files, ['2025 holiday/holiday.jpg', 'Wedding/p0.bin', 'Wedding/p1.bin', 'Wedding/p2.bin', 'Wedding/p3.bin', 'new.bin']);
      await disk.exportFile('copy', 'Wedding/p2.bin', join(root, 'p2-back.bin'));
      assert.deepEqual(await readFile(join(root, 'p2-back.bin')), await readFile(join(root, 'p2.bin')));
      await disk.lockDisk('copy');
      await assert.rejects(disk.unlockDisk('copy', 'wrong password'));
      await disk.unlockDisk('copy', PW);
      assert.ok((await disk.listFiles('copy')).length === 6);
      await assert.rejects(disk.syncDisk('copy'), /only that computer/);
    } finally { process.env.STORAGE_DIR = join(root, 'pc1'); }
  });

  test('a tampered part is refused when fetched', async () => {
    const head = spawnSync('git', ['show', 'HEAD:master.json'], { cwd: join(net.storage, master.slice(4)) }).stdout.toString();
    const second = JSON.parse(head).parts[1];
    const bare = join(net.storage, second.slice(4));
    const work = join(root, 'tamper');
    spawnSync('git', ['clone', '-q', bare, work]);
    const file = (await readdir(work)).find((f) => f.endsWith('.bin'));
    const bytes = await readFile(join(work, file)); bytes[5] ^= 1; await writeFile(join(work, file), bytes);
    spawnSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@x', 'commit', '-qam', 'tamper'], { cwd: work });
    spawnSync('git', ['push', '-q', 'origin', 'HEAD:main'], { cwd: work });
    process.env.STORAGE_DIR = join(root, 'pc3');
    try { await assert.rejects(disk.importDisk({ name: 'copy', master, password: PW }, { tools: tools(join(root, 'w4')) }), /SHA-256/); }
    finally { process.env.STORAGE_DIR = join(root, 'pc1'); }
  });

  test('a sync cut off part way continues with the next part', async () => {
    await disk.createDisk({ name: 'resume', password: PW, visibility: 'public' });
    for (let i = 0; i < 3; i++) await disk.addFileFromPath('resume', await write(`r${i}.bin`, randomBytes(200_000)), `r${i}.bin`);
    let inits = 0;
    const flaky = fakeRad(join(root, 'net'), { limit, failOn: (args) => args[0] === 'init' && ++inits === 2 });
    await assert.rejects(disk.syncDisk('resume', { tools: radicleParts({ workRoot: join(root, 'w5'), run: flaky.run }) }), /not answering/);
    assert.equal((await disk.syncStatus('resume')).state, 'sending');
    const before = flaky.calls.filter((a) => a[0] === 'init').length;
    const r = await disk.syncDisk('resume', { tools: radicleParts({ workRoot: join(root, 'w5'), run: flaky.run }) });
    const made = flaky.calls.filter((a) => a[0] === 'init').length - before;
    assert.equal(made, r.parts.length - 1 + 1, 'the part already sent is not made again; the rest and the master are');
    assert.ok(flaky.calls.some((a) => a[0] === 'sync' && a.includes('--announce')), 'a public disk is announced');
  });
});

describe('uploads', () => {
  before(() => up.setUploadTools((j) => tools(join(root, 'uw', j.id))));

  test('a big upload is split in the background, also after an interrupted piece and a restart', async () => {
    const data = randomBytes(700_000);
    const u = await up.startUpload({ name: 'launch-video-4k.mp4', size: data.length, lastModified: 1, target: { kind: 'split', name: 'demo-garden.big' } });
    assert.equal(u.received, 0);
    await up.receivePiece(u.id, 0, pieces(data.subarray(0, 200_000)));
    // A piece that breaks off part way: what arrived is kept, and the host says where to go on.
    const broken = async function* () { yield data.subarray(200_000, 260_000); throw new Error('connection reset'); };
    await assert.rejects(up.receivePiece(u.id, 200_000, broken()));
    const again = await up.startUpload({ name: 'launch-video-4k.mp4', size: data.length, lastModified: 1, target: { kind: 'split', name: 'demo-garden.big' } });
    assert.equal(again.id, u.id, 'the same file continues the same upload');
    assert.equal(again.received, 260_000);
    const wrong = await up.receivePiece(u.id, 0, pieces(data.subarray(0, 10)));
    assert.equal(wrong.conflict, true);
    assert.equal(wrong.received, 260_000);
    await up.receivePiece(u.id, 260_000, pieces(data.subarray(260_000)));
    await up.idle();
    const done = await up.uploadStatus(u.id);
    assert.equal(done.state, 'done', done.error ?? '');
    assert.ok(done.parts.length >= 3);
    const got = await tools(join(root, 'uf')).fetchAll({ master: done.master, into: join(root, 'uf', 'in') });
    await sp.rejoin(got.manifest, got.files, join(root, 'joined.mp4'));
    assert.deepEqual(await readFile(join(root, 'joined.mp4')), data);
    assert.equal(await stat(join(process.env.UPLOAD_DIR, u.id, 'data.bin')).catch(() => null), null, 'the uploaded copy is removed after publishing');
    up.setJoinRun(net.run);
    const joined = await up.joinSplit({ master: done.master });
    assert.equal(joined.size, data.length);
    assert.deepEqual(await readFile(joined.path), data);
  });

  test('a host restart during splitting resumes from the journal without sending a part twice', async () => {
    let inits = 0, fail = true;
    const flaky = fakeRad(join(root, 'net'), { limit, failOn: (args) => fail && args[0] === 'init' && ++inits === 3 });
    up.setUploadTools((j) => radicleParts({ workRoot: join(root, 'uw2', j.id), run: flaky.run }));
    const data = randomBytes(800_000);
    const u = await up.startUpload({ name: 'big.iso', size: data.length, target: { kind: 'split', name: 'big-iso' } });
    await up.receivePiece(u.id, 0, pieces(data));
    await up.idle();
    const stopped = await up.uploadStatus(u.id);
    assert.equal(stopped.state, 'sending');
    assert.match(stopped.error, /not answering/);
    fail = false;
    const before = flaky.calls.filter((a) => a[0] === 'init').length;
    await up.resumeUploads(); // what the host does when it starts again
    await up.idle();
    const done = await up.uploadStatus(u.id);
    assert.equal(done.state, 'done', done.error ?? '');
    assert.equal(done.resumed, 1);
    assert.equal(flaky.calls.filter((a) => a[0] === 'init').length - before, done.parts.length - 2 + 1);
  });

  test('an upload into a disk is encrypted as it arrives and continues after a restart', async () => {
    const data = randomBytes(2_500_000 + 123);
    const u = await up.startUpload({ name: 'scan.pdf', size: data.length, target: { kind: 'disk', disk: 'resume', path: 'docs/scan.pdf' } });
    await up.receivePiece(u.id, 0, pieces(data.subarray(0, 1_500_000)));
    const s = await up.uploadStatus(u.id);
    assert.ok(s.received >= 1024 * 1024 && s.received <= 1_500_000);
    // Nothing in clear is on disk at any point.
    const sealed = await readFile(join(process.env.STORAGE_DIR, 'disks', 'resume', 'objects', (await readdir(join(process.env.STORAGE_DIR, 'disks', 'resume', 'objects'))).find((f) => f.endsWith('.upload'))));
    assert.equal(sealed.includes(data.subarray(1000, 1064)), false);
    up._forgetOpenUploads(); // a restart: what was only in memory is gone
    const back = await up.uploadStatus(u.id);
    assert.equal(back.received, 1024 * 1024, 'only whole encrypted chunks survive');
    await up.receivePiece(u.id, back.received, pieces(data.subarray(back.received)));
    await up.idle();
    const end = await up.uploadStatus(u.id).catch(() => ({ state: 'gone' }));
    assert.equal(end.state, 'gone', JSON.stringify(end));
    await disk.exportFile('resume', 'docs/scan.pdf', join(root, 'scan-back.pdf'));
    assert.deepEqual(await readFile(join(root, 'scan-back.pdf')), data);
  });

  test('pieces go through the web host as raw bytes, signed in', async () => {
    const server = createServer({ dataDir: join(root, 'auth') });
    await new Promise((d) => server.listen(0, '127.0.0.1', d));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
      const reg = await fetch(`${base}/auth/register`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ username: 'owner', password: 'first long password' }) });
      const session = { cookie: reg.headers.get('set-cookie').split(';')[0], 'x-csrf-token': (await reg.json()).csrf, origin: base };
      const run = async (op) => (await fetch(`${base}/bridge/run`, { method: 'POST', headers: { ...session, 'content-type': 'application/json' }, body: JSON.stringify(op) })).json();
      const data = randomBytes(30_000);
      const started = JSON.parse((await run({ op: 'upload-start', name: 'a.bin', size: data.length, target: { kind: 'disk', disk: 'resume', path: 'a.bin' } })).output);
      const put = (headers) => fetch(`${base}/bridge/upload/${started.id}?offset=0`, { method: 'PUT', headers: { ...headers, 'content-type': 'application/octet-stream' }, body: data });
      assert.equal((await put({ origin: base })).status, 401);
      assert.equal((await put({ ...session, 'x-csrf-token': 'nope' })).status, 403);
      const r = await put(session);
      assert.equal(r.status, 200, await r.clone().text());
      await up.idle();
      const ticket = JSON.parse((await run({ op: 'storage-download', name: 'resume', path: 'a.bin' })).output);
      const got = Buffer.from(await (await fetch(`${base}${ticket.url}`)).arrayBuffer());
      assert.deepEqual(got, data);
      assert.equal((await fetch(`${base}${ticket.url}`)).status, 404, 'a download address works once');
    } finally { server.close(); }
  });
});
