import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import * as api from '../src/backup.mjs';

test('one encrypted file restores all sections offline, checking damage and identity first', async t => {
  const root = await mkdtemp(join(tmpdir(), 'mr-recovery-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const key of ['BACKUP_DIR', 'WORKSPACE_DIR', 'DATA_DIR']) delete process.env[key];
  const source = process.env.RAD_HOME = join(root, 'before');
  const entries = ['keys/radicle.pub', 'keys/radicle', 'storage/sample/refs/main', 'checkouts/sample/Cargo.lock', 'material-storage/data', 'material-radicle/preferences'];
  for (const path of entries) {
    await mkdir(dirname(join(source, path)), { recursive: true });
    await writeFile(join(source, path), path.endsWith('.pub') ? 'fixture first' : randomBytes(path.endsWith('data') ? 1500000 : 32));
  }
  const password = randomBytes(32).toString('hex');
  const made = await api.makeBackup({ password });
  assert.ok(made.ok, made.error);
  const { name } = JSON.parse(made.output);
  for (let n = 0; n < 200 && api.backupStatus(name).state === 'running'; n++) await wait(25);
  assert.equal(api.backupStatus(name).state, 'done');
  const bytes = await readFile(api.backupPath(name));
  const target = process.env.RAD_HOME = join(root, 'after');
  await mkdir(join(target, 'keys'), { recursive: true });
  await writeFile(join(target, 'keys/radicle.pub'), 'fixture second');
  await mkdir(api.BACKUPS());
  await writeFile(api.backupPath(name), bytes.subarray(0, -1));
  assert.equal((await api.inspectBackup(name, password)).ok, false);
  await writeFile(api.backupPath(name), bytes);
  assert.equal((await api.inspectBackup(name, password)).ok, true);
  assert.equal((await api.restoreBackup({ name, password })).ok, false);
  assert.equal(await readFile(join(target, 'keys/radicle.pub'), 'utf8'), 'fixture second');
  const staged = await api.restoreBackup({ name, password, replaceKey: true });
  assert.ok(staged.ok, staged.error);
  const applied = await api.applyPendingRestore();
  assert.ok(applied.kept);
  for (const path of entries) assert.ok((await readFile(join(source, path))).equals(await readFile(join(target, path))), path);
});
