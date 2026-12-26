import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const ws = await mkdtemp(join(tmpdir(), 'wf-'));
process.env.WORKSPACE_DIR = ws;
await mkdir(join(ws, 'demo'));
execFileSync('git', ['init', '-q'], { cwd: join(ws, 'demo') });
const w = await import('../src/work-files.mjs');
const name = 'models/Flow_III_–_100x150mm_Planter.3mf';

test('a file from the user\'s computer arrives in pieces, resumes, and keeps an unusual name', async () => {
  const start = JSON.parse((await w.startWorkFile({ dir: 'demo', path: name, size: 10, conflict: 'keep' })).output);
  assert.equal((await w.workFilePiece(start.id, 0, [Buffer.from('hello')])).ok, true);
  assert.deepEqual(await readdir(join(ws, 'demo')), ['.git'], 'nothing shows before the file is complete');
  const wrong = await w.workFilePiece(start.id, 0, [Buffer.from('x')]);
  assert.equal(wrong.conflict, true);
  assert.equal(JSON.parse(wrong.output).received, 5);
  const done = JSON.parse((await w.workFilePiece(start.id, 5, [Buffer.from('world')])).output);
  assert.equal(done.path, name);
  assert.equal(await readFile(join(ws, 'demo', name), 'utf8'), 'helloworld');
});

test('a name already there is kept twice, skipped or replaced as asked', async () => {
  const kept = JSON.parse((await w.startWorkFile({ dir: 'demo', path: name, size: 0, conflict: 'keep' })).output);
  assert.equal(kept.path, 'models/Flow_III_–_100x150mm_Planter (2).3mf');
  assert.equal(JSON.parse((await w.startWorkFile({ dir: 'demo', path: name, size: 1, conflict: 'skip' })).output).skipped, true);
  assert.equal(JSON.parse((await w.startWorkFile({ dir: 'demo', path: name, size: 1 })).output).exists, true);
});

test('nothing is written outside the working copy or into .git', async () => {
  for (const path of ['../evil', '.git/config', 'a/../../evil', '-x']) assert.equal((await w.startWorkFile({ dir: 'demo', path, size: 1 })).ok, false, path);
  assert.equal((await w.startWorkFile({ dir: '../demo', path: 'a', size: 1 })).ok, false);
});
