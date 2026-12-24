import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exclusive } from '../src/core/lock.mjs';
import { download } from '../src/core/download.mjs';
import { fetchAppliance } from '../src/core/appliance.mjs';
import { sleep, CancelledError } from '../src/core/errors.mjs';
import { IMAGES } from '../src/appliance/index.mjs';

const sha = (data) => createHash('sha256').update(data).digest('hex');
const temp = async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'mrd-lock-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  return folder;
};
// Arrives in pieces with pauses, so two writers would certainly overlap without the lock.
const slow = (text, count) => async () => {
  count.n += 1;
  return new Response(new ReadableStream({
    async start(controller) {
      for (const letter of text) { await sleep(5); controller.enqueue(Buffer.from(letter)); }
      controller.close();
    },
  }));
};

test('two downloads of one file fetch it once and both get it whole', async (t) => {
  const folder = await temp(t);
  const count = { n: 0 };
  const options = { folder, sha256: sha('appliance'), fetchImpl: slow('appliance', count) };
  const [a, b] = await Promise.all([download('https://example.test/disk', options), download('https://example.test/disk', options)]);
  assert.equal(a, b);
  assert.equal(await readFile(a, 'utf8'), 'appliance');
  assert.equal(count.n, 1);
});

test('two deployments of one split release join it without mixing', async (t) => {
  const folder = await temp(t);
  const parts = { 'disk.part-00': 'first half, ', 'disk.part-01': 'second half' };
  const sums = Object.entries(parts).map(([name, text]) => `${sha(text)}  ${name}`).join('\n');
  const release = { tag: 'appliance-1-abcabcabcabc', assets: [...Object.keys(parts), 'APPLIANCE-SHA256SUMS.txt'].map((name) => ({ name, url: `https://example.test/${name}` })) };
  const count = { n: 0 };
  const serve = (url) => {
    const name = String(url).split('/').pop();
    return parts[name] ? slow(parts[name], count)() : Promise.resolve(new Response(sums));
  };
  const ctx = { fetch: serve, settings: { downloads: folder }, download: (url, options) => download(url, { fetchImpl: serve, ...options }) };
  const both = await Promise.all([fetchAppliance(ctx, 'raw', release, 'disk'), fetchAppliance(ctx, 'raw', release, 'disk')]);
  for (const { path, sha256 } of both) {
    assert.equal(await readFile(path, 'utf8'), 'first half, second half');
    assert.equal(sha256, sha('first half, second half'));
  }
  assert.equal(count.n, 2);
});

test('giving up while waiting stops only the waiter, and the queue keeps its order', async (t) => {
  const key = join(await temp(t), 'file');
  const order = [];
  let finish;
  const first = exclusive(key, () => new Promise((done) => { finish = done; }).then(() => order.push('first')));
  const stop = new AbortController();
  const second = exclusive(key, () => order.push('second'), stop.signal);
  const third = exclusive(key, () => order.push('third'));
  stop.abort();
  await assert.rejects(second, CancelledError);
  await sleep(10);
  assert.deepEqual(order, []);
  finish();
  await Promise.all([first, third]);
  assert.deepEqual(order, ['first', 'third']);
});

test('a failed turn does not block the next one', async (t) => {
  const key = join(await temp(t), 'file');
  await assert.rejects(exclusive(key, () => { throw new Error('broke'); }), /broke/);
  assert.equal(await exclusive(key, () => 'next'), 'next');
});

test('the arm64 build publishes what the app looks for', async () => {
  const root = new URL('../../', import.meta.url);
  const script = await readFile(new URL('appliance/build-arm64.sh', root), 'utf8');
  const workflow = await readFile(new URL('.github/workflows/appliance.yml', root), 'utf8');
  assert.ok(script.includes(IMAGES.arm64.file));
  const tag = workflow.match(/tag="(appliance-arm64-[^"]*)"/)[1].replace('${{ github.run_number }}', '7').replace('${SHA::12}', 'abcabcabcabc');
  assert.match(tag, IMAGES.arm64.tag);
  assert.doesNotMatch(tag, IMAGES.x86_64.tag);
});
