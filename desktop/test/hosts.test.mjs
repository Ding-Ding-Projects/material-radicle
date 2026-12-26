import '../../server/test/no-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHosts, hostOrigin, isInsecure, LOCAL } from '../src/hosts.mjs';
import { resolveInside, POLICIES } from '../src/app-protocol.mjs';
import { createServer } from '../../server/src/server.mjs';

const PASSWORD = 'correct horse battery';

test('the app scheme never serves a file outside its folder', () => {
  const root = resolve(tmpdir(), 'app-ui');
  assert.equal(resolveInside(root, '/index.html'), join(root, 'index.html'));
  // A sibling folder whose name starts the same way used to pass a prefix check.
  assert.equal(resolveInside(root, '/..%2fapp-ui-secrets%2fkey'), null);
  assert.equal(resolveInside(root, '/%2e%2e%2f%2e%2e%2fetc%2fpasswd'), null);
  assert.equal(resolveInside(root, '/%E0%A4%A'), null);
  assert.equal(resolveInside(root, '/a%00b'), null);
  assert.match(POLICIES.prompt, /default-src 'none'/);
  // The tools draw pictures and take video stills from files held in memory, which have blob: addresses.
  for (const kind of ['img-src', 'media-src']) assert.match(POLICIES.ui, new RegExp(`${kind} [^;]*blob:`), kind);
});

test('host addresses are reduced to an http origin without credentials', () => {
  assert.equal(hostOrigin(' radicle.example '), 'https://radicle.example');
  assert.equal(hostOrigin('http://192.168.1.4:8080/'), 'http://192.168.1.4:8080');
  for (const bad of ['', 'file:///etc', 'ftp://x', 'https://me:secret@x', 'https://x/path', 'https://x/?a=1']) assert.throws(() => hostOrigin(bad), bad);
  assert.equal(isInsecure('http://192.168.1.4:8080'), true);
  assert.equal(isInsecure('http://127.0.0.1:8080'), false);
  assert.equal(isInsecure('https://radicle.example'), false);
});

test('a remote host is added, signed in to, used and removed without the page holding secrets', async () => {
  const server = createServer({ dataDir: mkdtempSync(join(tmpdir(), 'mr-remote-')) });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server.address().port}`;
  const file = join(mkdtempSync(join(tmpdir(), 'mr-desktop-')), 'hosts.json');
  try {
    const hosts = await createHosts({ file });
    assert.equal(await hosts.api('/api/v1/node'), null);
    assert.equal((await hosts.add({ name: 'Test', url })).ok, true);
    assert.equal((await hosts.add({ name: 'Again', url })).ok, false);
    const [{ id }] = (await hosts.list()).hosts;
    assert.equal((await hosts.prepareSignIn(id)).mode, 'register');
    assert.deepEqual(await hosts.signIn(id, { username: 'owner', password: PASSWORD, register: true }), { ok: true });

    const listed = await hosts.list();
    assert.equal(listed.hosts[0].signedIn, true);
    assert.ok(!JSON.stringify(listed).includes('mr_session'));
    const saved = readFileSync(file, 'utf8');
    assert.ok(!saved.includes(PASSWORD) && !saved.includes('mr_session') && !saved.includes('csrf'));

    await hosts.select(id);
    assert.equal(hosts.activeHost().id, id);
    assert.equal((await hosts.capabilities()).state, 'ready');
    assert.match((await hosts.run({ op: 'rm' })).error, /Unknown|not allowed|allow/i);
    assert.equal((await hosts.setRequireSignIn(id, true)).ok, true);
    assert.equal((await hosts.api('/api/v1')).status, 502); // signed in; no node behind this test host
    assert.equal((await hosts.api('//elsewhere.example/api/v1')).status, 400);
    assert.equal((await hosts.api('/bridge/status')).status, 400);

    assert.equal((await hosts.signOut(id)).ok, true);
    assert.equal((await hosts.api('/api/v1')).status, 401);
    assert.equal((await hosts.capabilities()).state, 'signed-out');
    assert.match((await hosts.run({ op: 'status' })).error, /Sign in/);

    assert.equal((await hosts.signIn(id, { username: 'owner', password: 'wrong password here' })).ok, false);
    assert.equal((await (await createHosts({ file })).list()).active, id);
    await hosts.remove(id);
    assert.equal((await hosts.list()).active, LOCAL);
  } finally { server.close(); }
});

test('an address that is not a host with sign-in is refused with a reason', async () => {
  const hosts = await createHosts({ file: join(mkdtempSync(join(tmpdir(), 'mr-desktop-')), 'hosts.json'), fetchImpl: async () => new Response('<html>') });
  const r = await hosts.add({ url: 'https://example.org' });
  assert.equal(r.ok, false);
  assert.match(r.error, /did not answer as a Material Radicle host/);
});
