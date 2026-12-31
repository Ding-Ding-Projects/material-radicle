import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { restartNode } from '../src/restart-node.mjs';

const up = { ok: true, output: 'Node is running' };
const down = { ok: false, output: 'Node is not running' };
const instant = async () => {};
test('a direct node must stop before it starts, then answer status', async () => {
  const calls = [], results = [up, up, down, up, up];
  const result = await restartNode(async args => { calls.push(args[1]); return results.shift(); }, null, instant);
  assert.equal(result.ok, true);
  assert.deepEqual(calls, ['status', 'stop', 'status', 'start', 'status']);
});
test('a container waits for its supervisor and never starts a second daemon', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'node-supervisor-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const marker = join(dir, 'restart');
  const calls = [];
  let ticks = 0;
  const result = await restartNode(async args => { calls.push(args[1]); return up; }, marker, async () => {
    if (++ticks === 2) await unlink(marker);
  });
  assert.equal(result.ok, true);
  assert.deepEqual(calls, ['status', 'stop', 'status']);
  assert.equal(ticks, 2);
});
test('unchanged status, stopped node and failed stop do not count as restarts', async () => {
  assert.equal((await restartNode(async () => up, null, instant)).ok, false);
  assert.equal((await restartNode(async () => down, null, instant)).ok, false);
  assert.equal((await restartNode(async args => args[1] === 'stop' ? down : up, null, instant)).ok, false);
});
