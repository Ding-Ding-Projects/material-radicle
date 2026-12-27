import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLiveMount } from '../src/live-mount.mjs';

const fakeLive = () => ({ started: 0, start() { this.started++; }, stop() {}, address: () => 'http://127.0.0.1:1/t', unc: () => '\\\\127.0.0.1@1\\DavWWWRoot\\t' });
const file = () => join(mkdtempSync(join(tmpdir(), 'lm-')), 'live.json');

test('mounts on a free letter with net use, remembers it and puts it back at start', async () => {
  const calls = [];
  const m = createLiveMount({ wake: async () => 'running', live: fakeLive(), file: file(), platform: 'win32', exists: (p) => p === 'C:\\', run: async (a) => { calls.push(a.join(' ')); return { ok: true }; } });
  assert.equal(m.free().includes('C'), false);
  assert.equal((await m.mount('Q')).ok, true);
  assert.equal(m.status().letter, 'Q');
  await m.restore();
  assert.match(calls[0], /^use Q: \\\\127\.0\.0\.1@1\\DavWWWRoot\\t \/persistent:no$/);
  assert.equal(calls.length, 2);
  await m.unmount();
  assert.equal(m.status().letter, '');
});

test('refuses a letter in use, a bad letter, and other systems', async () => {
  const m = createLiveMount({ wake: async () => 'running', live: fakeLive(), file: file(), platform: 'win32', exists: (p) => p === 'E:\\', run: async () => ({ ok: true }) });
  assert.equal((await m.mount('E')).ok, false);
  assert.equal((await m.mount('A')).ok, false);
  assert.equal((await m.mount('Q; del')).ok, false);
  assert.equal((await createLiveMount({ wake: async () => 'running', live: fakeLive(), file: file(), platform: 'linux' }).mount('Q')).ok, false);
});

test('wakes the Windows WebDAV client before asking for a letter, also at start', async () => {
  const order = [];
  const m = createLiveMount({ live: fakeLive(), file: file(), platform: 'win32', exists: () => false, wake: async () => { order.push('wake'); return 'running'; }, run: async (a) => { order.push(a[0]); return { ok: true }; } });
  assert.equal((await m.mount('Q')).ok, true);
  await m.restore();
  assert.deepEqual(order, ['wake', 'use', 'wake', 'use']);
});

test('says whether the WebDAV client is missing or switched off, and asks Windows for nothing', async () => {
  for (const [state, words] of [['missing', /has no WebDAV client/], ['disabled', /switched off/]]) {
    const m = createLiveMount({ live: fakeLive(), file: file(), platform: 'win32', exists: () => false, wake: async () => state, run: async () => assert.fail('nothing to run') });
    assert.match((await m.mount('Q')).error, words);
  }
});
