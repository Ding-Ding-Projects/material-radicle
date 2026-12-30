import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { createStorage, numbered } from '../src/storage/storage.ts';
import { derive, PIECE, sealedSize, KDF } from '../src/storage/crypto.ts';
import { folder, keyStore, memory, source, read } from './folder.mjs';

const FAST = { ops: 1, mem: 8192 };
const PW = 'correct horse battery staple';
const make = async (f = folder(), k = keyStore()) => { const s = createStorage(f.disk, k.api, derive, FAST); await s.start(); return { f, k, s }; };
const again = async ({ f, k }) => { f.dead = false; f.failAt = Infinity; const s = createStorage(f.disk, k.api, derive, FAST); await s.start(); return { f, k, s }; };
const text = (t) => source(new TextEncoder().encode(t));

test('the password is typed once: the next start opens by itself', async () => {
  const a = await make();
  assert.equal(a.s.state(), 'none');
  await a.s.create(PW);
  await a.s.add(text('hello'), { name: 'a.txt' });
  const b = await again(a);
  assert.equal(b.s.state(), 'locked');
  assert.equal(await b.s.resume(), 'open');
  const [item] = await b.s.list();
  assert.equal(item.name, 'a.txt');
  assert.equal((await read(b.s.contents(item.id))).toString(), 'hello');
});

test('Lock takes the key away, and only the password brings it back', async () => {
  const a = await make();
  await a.s.create(PW);
  await a.s.lock();
  assert.equal(a.k.value, null);
  assert.equal(await a.s.resume(), 'locked');
  await assert.rejects(a.s.list(), /locked/);
  await assert.rejects(a.s.unlock('wrong'), /not the password/);
  assert.equal(a.s.state(), 'locked');
  await a.s.unlock(PW);
  assert.equal(a.s.state(), 'open');
});

test('neither the password, names nor contents are on the disk or in the key store', async () => {
  const a = await make();
  await a.s.create(PW);
  await a.s.add(text('SECRET CONTENTS'), { name: 'SecretName.txt', folder: 'SecretFolder' });
  const all = Buffer.concat(a.f.names().map((n) => Buffer.concat([Buffer.from(n), a.f.get(n)])));
  for (const w of [PW, 'SecretName', 'SecretFolder', 'SECRET CONTENTS']) assert.equal(all.includes(w), false, w);
  assert.equal(a.k.saves.join('').includes(PW), false);
  assert.equal(all.includes(Buffer.from(a.k.value, 'base64')), false);
});

test('files of awkward sizes come back byte for byte', async () => {
  const a = await make();
  await a.s.create(PW);
  for (const n of [0, 1, PIECE - 1, PIECE, PIECE + 1, 3 * PIECE, 3 * PIECE + 77]) {
    const b = new Uint8Array(randomBytes(n));
    const item = await a.s.add(source(b), { name: `${n}` });
    assert.equal(a.f.get(`${item.id}.data`).length, sealedSize(n));
    assert.deepEqual(new Uint8Array(await read(a.s.contents(item.id))), b);
  }
});

test('a large file: 300 MB in small steps', async () => {
  const a = await make();
  await a.s.create(PW);
  const size = 300 * PIECE + 5, block = new Uint8Array(randomBytes(PIECE));
  const h = createHash('sha256');
  const big = { size, read: async (o, n) => { const b = block.slice(0, n); if (n) b[0] = (o / PIECE) & 255; return b; } };
  for (let o = 0; o < size; o += PIECE) h.update(await big.read(o, Math.min(PIECE, size - o)));
  const seen = [];
  const item = await a.s.add(big, { name: 'big.mov' }, (p) => seen.push(p.done));
  assert.equal(seen.at(-1), size);
  const back = createHash('sha256');
  for await (const p of a.s.contents(item.id)) back.update(p);
  assert.equal(back.digest('hex'), h.digest('hex'));
});

test('a changed, cut-off, lengthened, reordered or swapped file is refused', async () => {
  const a = await make();
  await a.s.create(PW);
  const x = await a.s.add(source(new Uint8Array(randomBytes(3 * PIECE))), { name: 'x' });
  const y = await a.s.add(source(new Uint8Array(randomBytes(3 * PIECE))), { name: 'y' });
  const file = `${x.id}.data`, good = a.f.get(file);
  const attempt = async (b) => { a.f.put(file, b); await assert.rejects(read(a.s.contents(x.id)), /changed or damaged|missing/); a.f.put(file, good); };
  for (const at of [0, 30, PIECE, good.length - 1]) { const b = Buffer.from(good); b[at] ^= 1; await attempt(b); }
  await attempt(good.subarray(0, good.length - 1));
  await attempt(good.subarray(0, 24 + PIECE + 17));
  await attempt(Buffer.concat([good, good.subarray(24, 24 + PIECE + 17)]));
  const p = PIECE + 17;
  await attempt(Buffer.concat([good.subarray(0, 24), good.subarray(24 + p, 24 + 2 * p), good.subarray(24, 24 + p), good.subarray(24 + 2 * p)]));
  await attempt(a.f.get(`${y.id}.data`));
  assert.equal((await read(a.s.contents(x.id))).length, 3 * PIECE);
  // Names swapped between two files are noticed too, and the good file stays usable.
  const mx = a.f.get(`${x.id}.meta`), my = a.f.get(`${y.id}.meta`);
  a.f.put(`${x.id}.meta`, my); a.f.put(`${y.id}.meta`, mx);
  const b = await again(a); await b.s.resume();
  assert.equal((await b.s.list()).length, 0);
  assert.equal(b.s.unreadable().length, 2);
});

test('the app may stop at any step of adding a file: old files stay, the new one is whole or absent', async () => {
  const base = await make();
  await base.s.create(PW);
  const old = await base.s.add(text('old'), { name: 'old' });
  const data = new Uint8Array(randomBytes(2 * PIECE + 9));
  let steps = 0;
  for (let n = 1; ; n++) {
    const a = await again(base); await a.s.resume();
    a.f.steps = 0; a.f.failAt = n;
    let stopped = false;
    try { const it = await a.s.add(source(data), { name: 'new' }); a.f.failAt = Infinity; await a.s.remove(it.id); } catch { stopped = true; }
    const b = await again(a); await b.s.resume();
    const items = await b.s.list();
    assert.equal((await read(b.s.contents(old.id))).toString(), 'old');
    assert.equal(b.s.unreadable().length, 0);
    for (const it of items.filter((x) => x.name === 'new')) { assert.deepEqual(new Uint8Array(await read(b.s.contents(it.id))), data); await b.s.remove(it.id); }
    assert.equal(b.f.names().filter((x) => x.endsWith('.part')).length, 0);
    assert.equal(b.f.names().length, 4, b.f.names().join());
    if (!stopped) break;
    steps = n;
  }
  assert.ok(steps >= 9, `${steps} steps tried`);
});

test('the app may stop at any step of a password change: exactly one of the two opens, files stay', async () => {
  let old = 0, next = 0;
  for (let n = 1; ; n++) {
    const a = await make();
    await a.s.create(PW);
    const it = await a.s.add(text('mine'), { name: 'mine' });
    a.f.steps = 0; a.f.failAt = n;
    let stopped = false;
    try { await a.s.changePassword(PW, 'a new one'); } catch { stopped = true; }
    const b = await again(a); await b.s.resume();
    assert.equal((await read(b.s.contents(it.id))).toString(), 'mine');
    await b.s.lock();
    const works = [];
    for (const p of [PW, 'a new one']) { try { await b.s.unlock(p); works.push(p); await b.s.lock(); } catch { /* not this one */ } }
    assert.equal(works.length, 1, `step ${n}`);
    works[0] === PW ? old++ : next++;
    if (!stopped) { assert.equal(works[0], 'a new one'); break; }
  }
  assert.ok(old >= 3 && next >= 3, `${old} ${next}`);
});

test('a wrong password changes nothing when changing it', async () => {
  const a = await make();
  await a.s.create(PW);
  await assert.rejects(a.s.changePassword('no', 'x'), /not the password/);
  await a.s.lock(); await a.s.unlock(PW);
});

test('the key file is kept twice: one damaged or lost is mended from the other', async () => {
  for (const name of ['vault.key', 'vault.key.copy']) for (const how of ['damage', 'lose']) {
    const a = await make();
    await a.s.create(PW);
    if (how === 'damage') { const b = Buffer.from(a.f.get(name)); b[80] ^= 1; a.f.put(name, b); } else await a.f.disk.remove(name);
    const b = await again(a);
    await b.s.lock(); await b.s.unlock(PW);
    assert.deepEqual(b.f.get('vault.key'), b.f.get('vault.key.copy'));
  }
});

test('with both key files gone it says so and deletes nothing', async () => {
  const a = await make();
  await a.s.create(PW);
  await a.s.add(text('x'), { name: 'x' });
  a.f.put('vault.key', 'junk'); a.f.put('vault.key.copy', '');
  const b = await again(a);
  assert.equal(b.s.state(), 'broken');
  assert.equal(b.f.names().length, 4);
  await assert.rejects(b.s.create('x'), /already/);
});

test('a key left in the phone by a deleted app is thrown away', async () => {
  const k = keyStore(); k.value = Buffer.alloc(32).toString('base64');
  const a = await make(folder(), k);
  assert.equal(k.value, null);
  assert.equal(a.s.state(), 'none');
});

test('a key that belongs to another Storage does not open this one', async () => {
  const a = await make(), b = await make();
  await a.s.create(PW); await b.s.create(PW);
  const c = await again({ f: a.f, k: b.k });
  assert.equal(await c.s.resume(), 'locked');
});

test('rename, move and delete', async () => {
  const a = await make();
  await a.s.create(PW);
  const it = await a.s.add(text('x'), { name: 'a' });
  await a.s.edit(it.id, { name: 'b', folder: 'House' });
  const b = await again(a); await b.s.resume();
  assert.deepEqual((await b.s.list()).map((x) => [x.name, x.folder]), [['b', 'House']]);
  await b.s.remove(it.id);
  assert.deepEqual(b.f.names(), ['vault.key', 'vault.key.copy']);
  assert.equal(numbered('Lease.pdf', 2), 'Lease (2).pdf');
});

test('stopping an add leaves nothing behind, and so does locking during one', async () => {
  const a = await make();
  await a.s.create(PW);
  const c = new AbortController();
  await assert.rejects(a.s.add(source(new Uint8Array(4 * PIECE)), { name: 'x' }, (p) => { if (p.done > PIECE) c.abort(); }, c.signal), /Stopped/);
  assert.equal(a.f.names().length, 2);
  await assert.rejects(a.s.add(source(new Uint8Array(4 * PIECE)), { name: 'x' }, (p) => { if (p.done === PIECE) void a.s.lock(); }), /Stopped/);
  await a.s.unlock(PW);
  assert.equal((await a.s.list()).length, 0);
});

test('no room is noticed before anything is written', async () => {
  const a = await make();
  await a.s.create(PW);
  a.f.room = 100;
  await assert.rejects(a.s.add(source(new Uint8Array(PIECE)), { name: 'x' }), /free space/);
});

async function filled() {
  const a = await make();
  await a.s.create(PW);
  await a.s.add(source(new Uint8Array(randomBytes(2 * PIECE + 3))), { name: 'big', folder: 'House' });
  await a.s.add(text('note'), { name: 'note.txt' });
  await a.s.add(source(new Uint8Array(0)), { name: 'empty' });
  const m = memory();
  assert.equal((await a.s.copyTo(m)).files, 3);
  return { ...a, copy: m.bytes() };
}

test('a backup copy comes back on an empty phone with its password', async () => {
  const a = await filled();
  const b = await make();
  await assert.rejects(b.s.openCopy(source(a.copy), 'no'), /not the password/);
  const c = await b.s.openCopy(source(a.copy), PW);
  assert.equal(c.info.files, 3);
  assert.equal(await c.bringBack(), 3);
  for (const it of await a.s.list()) {
    const got = (await b.s.list()).find((x) => x.name === it.name);
    assert.equal(got.folder, it.folder);
    assert.deepEqual(await read(b.s.contents(got.id)), await read(a.s.contents(it.id)));
  }
  await b.s.lock(); await b.s.unlock(PW);
  const d = await again(b); assert.equal(await d.s.resume(), 'open');
});

test('a backup copy adds to a Storage with another password, and twice adds nothing', async () => {
  const a = await filled();
  const b = await make();
  await b.s.create('other');
  await b.s.add(text('mine'), { name: 'note.txt' });
  const c = await b.s.openCopy(source(a.copy), PW);
  assert.equal(await c.bringBack(), 3);
  assert.deepEqual((await b.s.list()).map((x) => x.name).sort(), ['big', 'empty', 'note (2).txt', 'note.txt']);
  assert.equal(await (await b.s.openCopy(source(a.copy), PW)).bringBack(), 0);
  await b.s.lock(); await b.s.unlock('other');
  for (const x of await b.s.list()) await read(b.s.contents(x.id));
});

test('a copy cut off anywhere or changed anywhere is refused before anything is written', async () => {
  const a = await filled();
  const b = await make();
  for (const n of [0, 10, 200, 4000, PIECE, a.copy.length - 33, a.copy.length - 1]) await assert.rejects(b.s.openCopy(source(a.copy.slice(0, n)), PW), Error, `cut at ${n}`);
  for (const n of [0, 9, 60, 600, 5000, PIECE, a.copy.length - 40, a.copy.length - 1]) { const x = a.copy.slice(); x[n] ^= 1; await assert.rejects(b.s.openCopy(source(x), PW), Error, `changed at ${n}`); }
  assert.deepEqual(b.f.names(), []);
});

test('an app stopped at any step of bringing a copy back can simply do it again', async () => {
  const a = await filled();
  for (let n = 1; ; n++) {
    const b = await make();
    b.f.steps = 0; b.f.failAt = n;
    let stopped = false;
    try { await (await b.s.openCopy(source(a.copy), PW)).bringBack(); } catch { stopped = true; }
    const c = await again(b);
    if (c.s.state() === 'locked') { if (await c.s.resume() !== 'open') await c.s.unlock(PW); }
    await (await c.s.openCopy(source(a.copy), PW)).bringBack();
    assert.equal((await c.s.list()).length, 3, `step ${n}`);
    for (const x of await c.s.list()) await read(c.s.contents(x.id));
    if (!stopped) break;
  }
});

test('a file deleted while a copy is being made is still whole in the copy, then leaves the disk', async () => {
  const a = await make();
  await a.s.create(PW);
  const x = await a.s.add(source(new Uint8Array(randomBytes(3 * PIECE))), { name: 'x' });
  const m = memory();
  let gone;
  await a.s.copyTo(m, () => { gone ??= a.s.remove(x.id); });
  await gone;
  assert.equal(a.f.names().length, 2);
  const b = await make();
  assert.equal(await (await b.s.openCopy(source(m.bytes()), PW)).bringBack(), 1);
});

test('delete everything, then start anew', async () => {
  const a = await filled();
  await a.s.destroy();
  assert.deepEqual(a.f.names(), []);
  assert.equal(a.k.value, null);
  assert.equal(a.s.state(), 'none');
  await a.s.create('fresh');
});

test('the real cost of a password guess', async () => {
  assert.deepEqual(KDF, { ops: 3, mem: 64 * 1024 * 1024 });
  const a = createStorage(folder().disk, keyStore().api);
  await a.start(); await a.create('é'); // one character typed two ways
  await a.lock(); await a.unlock('e\u0301');
  assert.equal(a.state(), 'open');
});
