// Checks added by the audit of the game servers: names, ports, remote control, download limits,
// and world pieces that come as JSON.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { change, worldInside } from '../src/minecraft/settings.mjs';
import { bytesOf } from '../src/minecraft/catalogue.mjs';
import { createManager } from '../src/minecraft/manager.mjs';

test('world names are plain and never a folder or file the server needs', () => {
  for (const ok of ['world', 'My World 2', 'survival-1.21']) assert.equal(worldInside(ok), true, ok);
  for (const bad of ['plugins', 'mods', 'config', 'whitelist.json', 'server.properties', '.hidden', 'a\u0007b', 'trailing.', 'x/y', '']) assert.equal(worldInside(bad), false, JSON.stringify(bad));
});

test('ports the app uses and short remote control passwords are refused', () => {
  assert.throws(() => change('', { 'server-port': '8080' }), /used by Material Radicle/);
  assert.throws(() => change('', { 'query.port': '80' }), /does not suit/);
  assert.throws(() => change('', { 'rcon.password': 'short' }), /12 characters/);
  assert.match(change('', { 'rcon.password': 'a-long-enough-pass', 'server-port': '25566' }), /server-port=25566/);
});

test('a download over its limit is stopped, with or without a declared size', async () => {
  await assert.rejects(bytesOf(new Response('x'.repeat(100), { headers: { 'content-length': '100' } }), 10), /larger than expected/);
  await assert.rejects(bytesOf(new Response(new ReadableStream({ start(c) { for (let i = 0; i < 5; i++) c.enqueue(new Uint8Array(8)); c.close(); } })), 20), /larger than expected/);
  assert.equal((await bytesOf(new Response('hello'), 10)).toString(), 'hello');
});

test('a world piece sent as JSON from a page is refused', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mc-audit-'));
  try {
    const m = createManager({ dir, fetcher: async () => new Response('{}'), java: { command: 'false', prefix: [] } });
    const r = await m.action({ op: 'mc-world-piece', id: 'aaaaaaaaaaaa', offset: 0, data: 'text' });
    assert.equal(r.ok, false);
    assert.match(r.error, /as bytes/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
