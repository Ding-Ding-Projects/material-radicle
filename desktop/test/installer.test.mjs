// The installer builder. On Windows the setup exe is compiled and run quietly into a temporary
// folder with /plain, so no window, shortcut or registry entry is made.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMachines } from '../src/machines/index.mjs';
import { setupSource } from '../src/machines/installer.mjs';
import { compiler } from '../src/machines/pack.mjs';
import { run } from '../src/machines/run.mjs';

async function demo(t) {
  const dir = await mkdtemp(join(tmpdir(), 'mr-setup-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const root = join(dir, 'tool');
  await mkdir(join(root, 'data'), { recursive: true });
  await writeFile(join(root, 'tool.exe'), 'pretend program');
  await writeFile(join(root, 'data', 'words.txt'), 'words');
  await writeFile(join(root, '.env'), 'PASSWORD=1');
  return { dir, root };
}
const about = { name: 'Demo Tool', version: '1.2.0', publisher: 'Demo "team"', main: 'tool.exe' };

test('bad names, versions and programs are refused before anything is written', async (t) => {
  const { dir, root } = await demo(t);
  const machines = createMachines({ platform: 'win32', appData: dir, documents: dir, run: async () => ({ ok: false, output: '' }) });
  const seen = (await machines({ op: 'setup-preview', folder: root })).value;
  assert.deepEqual([seen.programs, seen.count, seen.leftCount], [['tool.exe'], 2, 1]);
  for (const change of [{ name: '..' }, { name: 'a\\b' }, { name: 'CON' }, { version: 'one' }, { publisher: 'a\nb' }, { main: '.env' }, { main: 'data/words.txt' }, {}]) {
    assert.equal((await machines({ op: 'setup-build', folder: root, ...about, ...change })).ok, false, JSON.stringify(change));
  }
  assert.deepEqual(await readdir(dir), ['tool']);
  assert.match(setupSource(about), /Publisher = "Demo \\"team\\"";/);
});

test('the setup exe installs, updates and removes only its own files', { skip: process.platform !== 'win32' || !existsSync(compiler(process.env)) }, async (t) => {
  const { dir, root } = await demo(t);
  const machines = createMachines({ appData: dir, documents: dir });
  const made = await machines({ op: 'setup-build', folder: root, ...about });
  assert.equal(made.ok, true, made.error);
  assert.equal(made.value.target, `${root}-setup-1.2.0.exe`);
  const into = join(dir, 'installed');
  const quiet = [`/dir=${into}`, '/quiet', '/plain'];
  for (let i = 0; i < 2; i++) assert.equal((await run(made.value.target, quiet)).ok, true);
  assert.equal(await readFile(join(into, 'data', 'words.txt'), 'utf8'), 'words');
  assert.equal(existsSync(join(into, '.env')), false);
  await writeFile(join(into, 'mine.txt'), 'keep');
  assert.equal((await run(made.value.target, [...quiet, '/uninstall'])).ok, true);
  assert.equal(existsSync(join(into, 'tool.exe')), false);
  assert.equal(existsSync(join(into, 'data')), false);
  assert.equal(await readFile(join(into, 'mine.txt'), 'utf8'), 'keep');
  assert.equal((await run(made.value.target, [`/dir=${dir}`, '/quiet', '/plain'])).ok, false);
});
