// Quick pack on real files in a temporary folder. On Windows the exe is also compiled and run with
// its quiet switch, so no window opens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { createMachines } from '../src/machines/index.mjs';
import { compiler } from '../src/machines/pack.mjs';
import { run } from '../src/machines/run.mjs';
import { crc32 } from '../src/machines/zip.mjs';

async function demo(t) {
  const dir = await mkdtemp(join(tmpdir(), 'mr-pack-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const root = join(dir, 'photos');
  await mkdir(join(root, '.git'), { recursive: true });
  await mkdir(join(root, '2026'));
  await writeFile(join(root, '2026', 'harbour.txt'), 'harbour '.repeat(100));
  await writeFile(join(root, '香港.txt'), 'x');
  await writeFile(join(root, '.env.example'), 'NAME=');
  await writeFile(join(root, '.env'), 'PASSWORD=1');
  await writeFile(join(root, 'server.pem'), 'x');
  await writeFile(join(root, 'notes.txt'), '-----BEGIN OPENSSH PRIVATE KEY-----\nabc');
  await writeFile(join(root, '.git', 'config'), 'x');
  return { dir, root };
}

function entries(zip) {
  const out = {};
  const end = zip.length - 22;
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    const [method, crc, size, nameLength, local] = [zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 16), zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28), zip.readUInt32LE(at + 42)];
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    const start = local + 30 + zip.readUInt16LE(local + 26);
    const body = zip.subarray(start, start + size);
    const data = method === 8 ? inflateRawSync(body) : body;
    assert.equal(crc32(data), crc, name);
    out[name] = data.toString();
    at += 46 + nameLength;
  }
  return out;
}

test('the preview lists what goes in, leaves secrets out, and the zip holds only the rest', async (t) => {
  const { dir, root } = await demo(t);
  const machines = createMachines({ platform: 'win32', appData: dir, documents: dir });
  const seen = (await machines({ op: 'pack-preview', folder: root, kind: 'zip' })).value;
  assert.deepEqual(seen.files.map((f) => f.name).sort(), ['.env.example', '2026/harbour.txt', '香港.txt'].sort());
  assert.deepEqual(seen.left.map((f) => f.name).sort(), ['.env', '.git/', 'notes.txt', 'server.pem']);
  assert.ok(seen.left.every((f) => f.why === 'secret'));
  const made = (await machines({ op: 'pack-make', folder: root, kind: 'zip' })).value;
  assert.equal(made.target, `${root}.zip`);
  const inside = entries(await readFile(made.target));
  assert.deepEqual(Object.keys(inside).sort(), seen.files.map((f) => f.name).sort());
  assert.equal(inside['2026/harbour.txt'], 'harbour '.repeat(100));
  const first = await readFile(made.target);
  assert.equal((await machines({ op: 'pack-make', folder: root, kind: 'zip' })).value.target, `${root} (1).zip`);
  assert.deepEqual(await readFile(made.target), first);
});

test('a drive, a missing folder and a failing compiler leave nothing behind', async (t) => {
  const { dir, root } = await demo(t);
  const machines = createMachines({ run: async () => ({ ok: false, output: '', error: 'no' }), platform: 'win32', appData: dir, documents: dir });
  assert.equal((await machines({ op: 'pack-preview', folder: 'C:\\' })).ok, false);
  assert.equal((await machines({ op: 'pack-preview', folder: join(dir, 'none') })).ok, false);
  assert.equal((await machines({ op: 'pack-make', folder: root, kind: 'exe' })).ok, false);
  assert.deepEqual(await readdir(dir), ['photos']);
});

test('the exe unpacks into a new folder beside itself', { skip: process.platform !== 'win32' || !existsSync(compiler(process.env)) }, async (t) => {
  const { dir, root } = await demo(t);
  const machines = createMachines({ appData: dir, documents: dir });
  const made = await machines({ op: 'pack-make', folder: root, kind: 'exe' });
  assert.equal(made.ok, true, made.error);
  const r = await run(made.value.target, ['/quiet']);
  assert.equal(r.ok, true, r.error);
  const out = join(dir, 'photos (1)');
  assert.equal(await readFile(join(out, '香港.txt'), 'utf8'), 'x');
  assert.equal(existsSync(join(out, '.env')), false);
});
