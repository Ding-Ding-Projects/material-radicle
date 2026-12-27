// "Stay signed in": the app signs in again by itself after a restart of the app or of the host.
import '../../server/test/no-node.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCredentials } from '../src/credentials.mjs';
import { createHosts } from '../src/hosts.mjs';
import { createServer } from '../../server/src/server.mjs';

const vault = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s).reverse(), decryptString: (b) => Buffer.from(b).reverse().toString() };
const owner = { username: 'owner', password: 'correct horse battery' };

test('stays signed in through a restart of the app and of the host, and stops when told to', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'mr-stay-'));
  let server;
  const logins = [];
  const start = async (dataDir, port = 0) => { server = createServer({ dataDir: join(root, dataDir) }); await new Promise((done) => server.listen(port, '127.0.0.1', done)); return server.address().port; };
  const stop = async () => { await new Promise((done) => { server.close(done); server.closeAllConnections(); }); await new Promise((done) => setTimeout(done, 200)); }; // let the closed connections be noticed
  t.after(async () => { await stop(); rmSync(root, { recursive: true, force: true }); });
  const app = async () => createHosts({ file: join(root, 'hosts.json'), credentials: await createCredentials(join(root, 'sign-in.json'), vault), fetchImpl: (url, o) => { if (String(url).endsWith('/auth/login')) logins.push(url); return fetch(url, o); } });

  const port = await start('one');
  let hosts = await app();
  await hosts.add({ name: 'Test', url: `http://127.0.0.1:${port}` });
  const [{ id }] = (await hosts.list()).hosts;
  await hosts.select(id);
  assert.equal((await hosts.prepareSignIn(id)).canStay, true);
  assert.equal((await hosts.signIn(id, { ...owner, register: true, stay: true })).ok, true);
  assert.ok(!readFileSync(join(root, 'sign-in.json'), 'utf8').includes(owner.password));

  hosts = await app(); // the app starts again
  assert.equal((await hosts.capabilities()).state, 'ready');
  assert.equal(logins.length, 1);

  await stop(); // the host starts again and has forgotten the session
  await start('one', port);
  const r = await hosts.run({ op: 'git-workspaces' });
  assert.equal(r.ok, true, r.error);
  assert.equal(logins.length, 2);

  await stop(); // another host turns up at the same address: the password is not offered to it
  await start('two', port);
  assert.equal((await (await createHosts({ file: join(root, 'other.json') })).add({ name: 'x', url: `http://127.0.0.1:${port}` })).ok, true);
  await fetch(`http://127.0.0.1:${port}/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json', origin: `http://127.0.0.1:${port}` }, body: JSON.stringify(owner) });
  assert.equal((await hosts.capabilities()).state, 'signed-out');
  assert.equal(logins.length, 2);

  await stop();
  await start('one', port);
  assert.equal((await hosts.capabilities()).state, 'ready');
  assert.equal((await hosts.signOut(id)).ok, true);
  assert.equal((await hosts.capabilities()).state, 'signed-out');
  assert.equal((await hosts.signIn(id, { ...owner, stay: false })).ok, true); // not ticked
  assert.equal((await (await app()).capabilities()).state, 'signed-out');
});
