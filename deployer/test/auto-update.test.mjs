import test from 'node:test';
import assert from 'node:assert/strict';
import { startAutoUpdate } from '../src/core/auto-update.mjs';

const fakeEngine = (calls) => ({
  instances: () => [
    { id: 'a', name: 'quiet', url: 'http://a', actions: ['update'] },
    { id: 'b', name: 'busy', url: 'http://b', actions: ['update'] },
    { id: 'c', name: 'off', url: 'http://c', actions: ['update'], autoUpdate: false },
    { id: 'd', name: 'no updates', url: 'http://d', actions: ['start'] },
  ],
  action: (id) => { calls.push(id); return { jobId: id, finished: Promise.resolve({ ok: true, result: { detail: 'Already up to date.' } }) }; },
});
const fetchImpl = async (url) => new Response(JSON.stringify({ busy: url.startsWith('http://b') }));

test('only quiet hosts with updates switched on are updated, and each only once a round', async () => {
  const calls = [];
  const u = startAutoUpdate({ engine: fakeEngine(calls), fetchImpl, first: 1e9, every: 1e9 });
  const done = await u.round();
  u.stop();
  assert.deepEqual(calls, ['a']);
  assert.equal(done.find((d) => d.id === 'b').waited, true);
  const again = await startAutoUpdate({ engine: fakeEngine(calls), fetchImpl, first: 1e9, every: 1e9 }).round();
  assert.equal(again.length, 2);
});

test('nothing runs when the switch is off', async () => {
  const calls = [];
  const u = startAutoUpdate({ engine: fakeEngine(calls), fetchImpl, first: 1e9, every: 1e9, enabled: () => false });
  assert.deepEqual(await u.round(), []);
  u.stop();
  assert.deepEqual(calls, []);
});
