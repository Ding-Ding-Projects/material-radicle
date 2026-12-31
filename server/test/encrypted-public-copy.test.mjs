import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';

test('public encrypted copy imports only committed files and supports unlocking after locking', async t => {
  const root = await mkdtemp(join(tmpdir(), 'encrypted-copy-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  process.env.WORKSPACE_DIR = root;
  process.env.STORAGE_DIR = join(root, 'storage');
  process.env.SPLIT_FETCH_LIMIT = '256 KiB';
  const dir = join(root, 'source');
  await mkdir(dir);
  const git = (...args) => execFileSync('git', args, { cwd: dir, windowsHide: true });
  git('init', '-q');
  const bytes = randomBytes(1200000);
  await writeFile(join(dir, 'example.bin'), bytes);
  await writeFile(join(dir, 'zero'), '');
  git('add', '.');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'fixture');
  await writeFile(join(dir, 'example.bin'), 'pending');
  const { encryptedPublicCopy } = await import('../src/encrypted-public-copy.mjs');
  const disk = await import('../src/storage-disk.mjs');
  const password = randomBytes(32).toString('hex');
  const name = 'snapshot';
  await assert.rejects(encryptedPublicCopy({ name, password, source: '../source' }));
  const copy = await encryptedPublicCopy({ name, password, source: 'source' });
  assert.equal(copy.files, 2);
  const [d] = await disk.listDisks();
  assert.equal(d.visibility, 'public');
  assert.equal(d.auto, true);
  assert.notEqual(d.radicleName, name);
  await disk.lockDisk(name);
  await assert.rejects(disk.unlockDisk(name, randomBytes(30).toString('hex')));
  await disk.unlockDisk(name, password);
  const chunks = [];
  for await (const chunk of disk.readStoredFile(name, 'example.bin')) chunks.push(chunk);
  assert.ok(Buffer.concat(chunks).equals(bytes));
  await disk.lockDisk(name);
  for (const file of await readdir(process.env.STORAGE_DIR, { recursive: true, withFileTypes: true })) {
    if (!file.isFile()) continue;
    const data = await readFile(join(file.parentPath, file.name));
    assert.ok(!data.includes(password) && !data.includes(bytes.subarray(0, 32)) && !data.includes('example.bin'));
  }
});
