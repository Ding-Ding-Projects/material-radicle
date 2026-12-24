// The encrypted container, the splitter with its master manifest, history splitting, and the
// Radicle layer against a stand-in rad that enforces a (lowered) fetch limit.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, mkdir, rm, rename, copyFile, stat } from 'node:fs/promises';
import { createCipheriv, createHash, pbkdf2Sync, randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import * as c from '../src/encrypted-container.mjs';
import * as sp from '../src/split-parts.mjs';
import { splitGitHistory, gitManifest, joinGitHistory, publishGitSplit } from '../src/split-git.mjs';
import { radicleParts } from '../src/split-radicle.mjs';
import { fakeRad } from './fake-rad.mjs';

const tmp = () => mkdtemp(join(tmpdir(), 'mr-split-'));
const FAST = 1000; // iterations for tests; the default is 600000

describe('encrypted container format', () => {
  test('matches the published layout byte for byte', async () => {
    const salt = Buffer.alloc(16, 7), prefix = Buffer.from([1, 2, 3, 4]);
    const plain = Buffer.from('a'.repeat(1500));
    const sealed = await c.sealBuffer(plain, { password: 'correct horse', salt, iterations: FAST, chunkSize: 1024, prefix });
    // Rebuilt here straight from the description, with no code from the module.
    const header = Buffer.concat([Buffer.from('HUISRC1\n'), salt, Buffer.from([0, 0, 3, 232]), Buffer.from([0, 0, 4, 0]), prefix]);
    const key = pbkdf2Sync('correct horse', salt, FAST, 32, 'sha256');
    const chunk = (i, data, final) => {
      const idx = Buffer.alloc(8); idx.writeBigUInt64BE(BigInt(i));
      const ci = createCipheriv('aes-256-gcm', key, Buffer.concat([prefix, idx]));
      ci.setAAD(Buffer.concat([header, idx, Buffer.from([final ? 1 : 0])]));
      const body = Buffer.concat([ci.update(data), ci.final()]);
      const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
      return Buffer.concat([len, body, ci.getAuthTag()]);
    };
    const expected = Buffer.concat([header, chunk(0, plain.subarray(0, 1024), false), chunk(1, plain.subarray(1024), true)]);
    assert.equal(header.length, 36);
    assert.deepEqual(sealed, expected);
    assert.deepEqual(await c.openBuffer(sealed, { password: 'correct horse' }), plain);
  });

  test('refuses a wrong password, a changed byte, swapped chunks and a cut-off end', async () => {
    const plain = randomBytes(5000);
    const sealed = await c.sealBuffer(plain, { password: 'pw-12345', iterations: FAST, chunkSize: 1024 });
    await assert.rejects(c.openBuffer(sealed, { password: 'pw-12346' }), /Wrong password/);
    const flipped = Buffer.from(sealed); flipped[100] ^= 1;
    await assert.rejects(c.openBuffer(flipped, { password: 'pw-12345' }), /Wrong password|changed/);
    const rec = 4 + 1024 + 16;
    const swapped = Buffer.concat([sealed.subarray(0, 36), sealed.subarray(36 + rec, 36 + 2 * rec), sealed.subarray(36, 36 + rec), sealed.subarray(36 + 2 * rec)]);
    await assert.rejects(c.openBuffer(swapped, { password: 'pw-12345' }));
    // Cut at a chunk boundary: the new last chunk was not sealed as final, so it fails.
    await assert.rejects(c.openBuffer(sealed.subarray(0, 36 + 2 * rec), { password: 'pw-12345' }));
    const empty = await c.sealBuffer(Buffer.alloc(0), { password: 'x', iterations: FAST });
    assert.equal((await c.openBuffer(empty, { password: 'x' })).length, 0);
  });

  test('a hostile header is refused before any key work', async () => {
    const h = c.makeHeader({ iterations: FAST, chunkSize: 1024 });
    h.writeUInt32BE(4_000_000_000, 24);
    assert.throws(() => c.parseHeader(h), /iteration/);
  });

  test('files round trip, and a failed open leaves nothing behind', async () => {
    const dir = await tmp();
    const src = join(dir, 'in.bin');
    await writeFile(src, randomBytes(300_000));
    await c.sealFile(src, join(dir, 'x.sealed'), { password: 'pw-12345', iterations: FAST, chunkSize: 4096 });
    await c.openFile(join(dir, 'x.sealed'), join(dir, 'out.bin'), { password: 'pw-12345' });
    assert.deepEqual(await readFile(join(dir, 'out.bin')), await readFile(src));
    await assert.rejects(c.openFile(join(dir, 'x.sealed'), join(dir, 'bad.bin'), { password: 'nope-nope' }));
    assert.equal(await stat(join(dir, 'bad.bin')).catch(() => null), null);
  });

  test('a chunk writer resumes after a crash without writing anything in clear', async () => {
    const dir = await tmp();
    const plain = randomBytes(10_000);
    const salt = randomBytes(16);
    const key = c.deriveKey('pw-12345', salt, FAST);
    const header = c.makeHeader({ salt, iterations: FAST, chunkSize: 1024 });
    const k = await key;
    const path = join(dir, 'up.sealed');
    let w = await c.chunkWriter(path, { key: k, header, size: plain.length });
    await w.push(plain.subarray(0, 3500)); // three chunks written, 428 bytes only in memory
    assert.equal(w.committed, 3072);
    await w.close(); // the "crash": the 428 bytes are lost
    const raw = await readFile(path);
    assert.equal(raw.includes(plain.subarray(0, 64)), false);
    w = await c.chunkWriter(path, { key: k, header, size: plain.length });
    assert.equal(w.received, 3072);
    await w.push(plain.subarray(3072));
    assert.ok(w.complete);
    await w.close();
    assert.deepEqual(await c.openBuffer(await readFile(path), { password: 'pw-12345' }), plain);
  });
});

describe('splitting with a master manifest', () => {
  test('uses the real 500 MiB default when nothing lowers it', async () => {
    const dir = await tmp();
    assert.equal(await sp.fetchLimit({ env: { RAD_HOME: dir } }), 500 * 1024 * 1024);
    assert.equal(sp.DEFAULT_FETCH_LIMIT, 524_288_000);
    assert.equal(sp.partSizeFor(sp.DEFAULT_FETCH_LIMIT), 480 * 1024 * 1024);
    assert.throws(() => sp.partSizeFor(sp.DEFAULT_FETCH_LIMIT, 499 * 1024 * 1024), /would not fit/);
    // A node set to another limit is read from its config.
    await writeFile(join(dir, 'config.json'), JSON.stringify({ node: { limits: { fetchPackReceive: '1.0 GiB' } } }));
    assert.equal(await sp.fetchLimit({ env: { RAD_HOME: dir } }), 1024 ** 3);
    assert.equal(await sp.fetchLimit({ env: { RAD_HOME: dir, SPLIT_FETCH_LIMIT: '256 KiB' } }), 256 * 1024);
  });

  test('round trip across the limit, and every bad part is refused before writing', async () => {
    const dir = await tmp();
    const src = join(dir, 'big.bin');
    const data = randomBytes(700_000);
    await writeFile(src, data);
    const limit = 256 * 1024, partSize = sp.partSizeFor(limit);
    const done = [];
    const { total, parts } = await sp.splitToParts([{ path: src, length: data.length }], join(dir, 'parts'), { partSize, onPart: (p) => done.push(p) });
    assert.equal(parts.length, Math.ceil(data.length / partSize));
    assert.ok(parts.every((p) => p.size <= limit));
    const manifest = sp.makeManifest({ kind: 'file', name: 'big.bin', partSize, total: await sp.hashSegments([{ path: src, length: total }]), parts });
    const files = parts.map((p) => p.file);
    await sp.rejoin(manifest, files, join(dir, 'joined.bin'));
    assert.deepEqual(await readFile(join(dir, 'joined.bin')), data);
    const out = join(dir, 'never.bin');
    await assert.rejects(sp.rejoin(manifest, [files[1], files[0], ...files.slice(2)], out), /wrong place|bytes/);
    await assert.rejects(sp.rejoin(manifest, files.slice(0, -1), out), /missing|were given/);
    const changed = join(dir, 'changed.bin');
    const bytes = await readFile(files[1]); bytes[10] ^= 0xff; await writeFile(changed, bytes);
    await assert.rejects(sp.rejoin(manifest, [files[0], changed, ...files.slice(2)], out), /SHA-256/);
    assert.equal(await stat(out).catch(() => null), null);
    // Resume: finished parts are kept, a damaged one is cut again.
    await writeFile(files[2], 'garbage');
    const again = await sp.splitToParts([{ path: src, length: data.length }], join(dir, 'parts'), { partSize, done });
    assert.deepEqual(again.parts.map((p) => p.sha256), parts.map((p) => p.sha256));
  });

  test('an encrypted master shows only the format and the part ids', async () => {
    const rids = ['rad:z3gqcJUoA1n9HaHKufZs5FCSGazv5', 'rad:z4V1sjrXqjvFdnCUbxPFqd5p4DtH5'];
    const manifest = sp.makeManifest({ kind: 'file', name: 'secret-plans.pdf', partSize: 10, total: { size: 15, sha256: 'a'.repeat(64) }, parts: [{ rid: rids[0], size: 10, sha256: 'b'.repeat(64) }, { rid: rids[1], size: 5, sha256: 'c'.repeat(64) }] });
    const files = await sp.masterFiles(manifest, { password: 'pw-12345', iterations: FAST });
    const clear = files['master.json'].toString();
    assert.deepEqual(JSON.parse(clear), { format: sp.FORMAT, encrypted: true, parts: rids });
    assert.ok(!clear.includes('secret') && !files['manifest.sealed'].includes(Buffer.from('secret')));
    const dir = await tmp();
    for (const [n, b] of Object.entries(files)) await writeFile(join(dir, n), b);
    assert.equal((await sp.readMaster(dir, { password: 'pw-12345' })).manifest.name, 'secret-plans.pdf');
    await assert.rejects(sp.readMaster(dir, { password: 'wrong-pw' }));
    assert.equal((await sp.readMaster(dir)).manifest, null);
  });
});

describe('splitting Git history', () => {
  test('bundles under the part size join back into the same history', async () => {
    const dir = await tmp();
    const repo = join(dir, 'repo');
    const g = (...a) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: repo }); assert.equal(r.status, 0, String(r.stderr)); return String(r.stdout).trim(); };
    await mkdir(repo);
    g('init', '-q', '-b', 'main');
    for (let i = 0; i < 12; i++) { await writeFile(join(repo, `f${i}.bin`), randomBytes(40_000)); g('add', '.'); g('commit', '-q', '-m', `c${i}`); }
    g('tag', 'v1');
    const partSize = 150_000;
    const parts = await splitGitHistory(repo, join(dir, 'bundles'), { partSize });
    assert.ok(parts.length >= 3, `only ${parts.length} parts`);
    assert.ok(parts.every((p) => p.size <= partSize));
    const manifest = gitManifest('repo', partSize, parts);
    const joined = await joinGitHistory(manifest, parts.map((p) => p.file), join(dir, 'joined.git'));
    const head = (cwd) => String(spawnSync('git', ['rev-parse', 'main', 'v1'], { cwd }).stdout);
    assert.equal(head(joined), head(repo));
    await assert.rejects(joinGitHistory(manifest, [parts[1].file, parts[0].file, ...parts.slice(2).map((p) => p.file)], join(dir, 'j2.git')));
  });

  test('the GitHub sync call publishes history parts that fetch and join on another computer', async () => {
    const dir = await tmp();
    const repo = join(dir, 'repo');
    await mkdir(repo);
    const g = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: repo });
    g('init', '-q', '-b', 'main');
    for (let i = 0; i < 8; i++) { await writeFile(join(repo, `f${i}.bin`), randomBytes(60_000)); g('add', '.'); g('commit', '-q', '-m', `c${i}`); }
    const limit = 256 * 1024;
    const net = fakeRad(join(dir, 'net'), { limit });
    const state = {};
    const r = await publishGitSplit({ dir: repo, name: 'big-repo', workRoot: join(dir, 'w'), state, save: async () => {}, limit, run: net.run });
    assert.equal(r.split, true);
    assert.ok(r.parts.length >= 2);
    const got = await radicleParts({ workRoot: join(dir, 'f'), run: net.run }).fetchAll({ master: r.master, into: join(dir, 'f') });
    const joined = await joinGitHistory(got.manifest, got.files, join(dir, 'joined.git'));
    assert.equal(String(spawnSync('git', ['rev-parse', 'main'], { cwd: joined }).stdout), String(g('rev-parse', 'main').stdout));
    const small = await publishGitSplit({ dir: repo, name: 'x', workRoot: join(dir, 'w2'), state: {}, save: async () => {}, run: net.run });
    assert.equal(small.split, false, 'under the real 500 MiB default it fits as it is');
  });

  test('a single commit bigger than a part is refused by name', async () => {
    const dir = await tmp();
    const repo = join(dir, 'repo');
    await mkdir(repo);
    const g = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: repo });
    g('init', '-q', '-b', 'main');
    await writeFile(join(repo, 'huge.bin'), randomBytes(300_000)); g('add', '.'); g('commit', '-q', '-m', 'huge');
    await assert.rejects(splitGitHistory(repo, join(dir, 'b'), { partSize: 100_000 }), /alone/);
  });
});

describe('parts on Radicle (stand-in rad with a lowered fetch limit)', () => {
  test('publishes parts and a master, fetches them back and resumes after a crash', async () => {
    const dir = await tmp();
    const limit = 256 * 1024;
    let crash = true;
    const rad = fakeRad(join(dir, 'net'), { limit, failOn: (args, calls) => crash && args[0] === 'init' && calls.filter((a) => a[0] === 'init').length === 4 });
    const tools = radicleParts({ workRoot: join(dir, 'work'), run: rad.run });
    const src = join(dir, 'big.bin');
    const data = randomBytes(600_000);
    await writeFile(src, data);
    const partSize = sp.partSizeFor(limit);
    // The whole file in one repository would be refused by the node.
    const whole = await tools.putRepo({ dir: join(dir, 'whole'), name: 'whole', visibility: 'public', files: { 'all.bin': Buffer.from(data) }, message: 'all' });
    assert.match((await rad.run('rad', ['clone', whole, 'w'], dir)).error, /over the limit/);
    const { parts } = await sp.splitToParts([{ path: src, length: data.length }], join(dir, 'cut'), { partSize });
    const total = await sp.hashSegments([{ path: src, length: data.length }]);
    const state = {};
    const journal = join(dir, 'journal.json');
    const save = () => writeFile(journal, JSON.stringify(state));
    const job = { name: 'big', visibility: 'public', parts, state, save, masterFiles: (rids) => sp.masterFiles(sp.makeManifest({ kind: 'file', name: 'big.bin', partSize, total, parts: parts.map((p, i) => ({ ...p, rid: rids[i] })) }), { password: 'pw-12345', iterations: FAST }) };
    await assert.rejects(tools.publish(job), /not answering/);
    const sentBefore = JSON.parse(await readFile(journal, 'utf8')).parts.length;
    assert.equal(sentBefore, 2);
    crash = false;
    // After the crash, the journal is read back and the job runs again with the same parts.
    const resumed = { ...job, state: JSON.parse(await readFile(journal, 'utf8')), parts: (await sp.splitToParts([{ path: src, length: data.length }], join(dir, 'cut'), { partSize })).parts };
    resumed.save = () => writeFile(journal, JSON.stringify(resumed.state));
    const inits = rad.calls.filter((a) => a[0] === 'init').length;
    const done = await tools.publish(resumed);
    assert.equal(rad.calls.filter((a) => a[0] === 'init').length - inits, parts.length - 2 + 1, 'only the missing parts and the master were made');
    // Another computer: fetch the master and the parts, check, join.
    const other = radicleParts({ workRoot: join(dir, 'other'), run: rad.run });
    const got = await other.fetchAll({ master: done.master, into: join(dir, 'fetched'), password: 'pw-12345' });
    await sp.rejoin(got.manifest, got.files, join(dir, 'joined.bin'));
    assert.deepEqual(await readFile(join(dir, 'joined.bin')), data);
    await assert.rejects(other.fetchAll({ master: done.master, into: join(dir, 'f2'), password: 'wrong-pw' }));
  });

  test('a private disk is made private and its allow list applied', async () => {
    const dir = await tmp();
    const rad = fakeRad(join(dir, 'net'));
    const tools = radicleParts({ workRoot: join(dir, 'work'), run: rad.run });
    await tools.putRepo({ dir: join(dir, 'p'), name: 'p', visibility: 'private', allow: ['z6MkdemoBoVtJ3H5S2x9a8aMhYQK1n2dE7bE7Q6pGx3Ddemo'], files: { 'a.bin': Buffer.from('x') }, message: 'm' });
    const init = rad.calls.find((a) => a[0] === 'init');
    assert.ok(init.includes('--private') && !init.includes('--public'));
    assert.ok(rad.calls.some((a) => a[0] === 'id' && a.includes('did:key:z6MkdemoBoVtJ3H5S2x9a8aMhYQK1n2dE7bE7Q6pGx3Ddemo')));
    assert.ok(!rad.calls.some((a) => a[0] === 'sync'), 'nothing private is announced');
  });
});
