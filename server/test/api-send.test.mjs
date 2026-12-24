import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { blockedAddress, createSender, originOf } from '../src/api-send.mjs';
import { createOllama } from '../src/ollama.mjs';
import { runAction } from '../src/actions.mjs';

async function listen(handler, t) {
  const server = http.createServer(handler);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return `http://127.0.0.1:${server.address().port}`;
}
async function sender(t, options = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'mr-api-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return { dir, ...createSender({ dir, ...options }) };
}
const answer = (r) => JSON.parse(r.output);
const get = (url, more = {}) => ({ op: 'api-send', request: { method: 'GET', url, ...more } });

test('link-local, metadata and unspecified addresses are always refused, in any spelling', () => {
  for (const a of ['169.254.169.254', '169.254.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255', '100.100.100.200', '::', 'fe80::1', 'ff02::1', 'fd00:ec2::254', '::ffff:169.254.169.254', '::ffff:a9fe:a9fe', '0:0:0:0:0:ffff:a9fe:a9fe', '64:ff9b::a9fe:a9fe']) assert.ok(blockedAddress(a), a);
  for (const a of ['127.0.0.1', '10.0.0.5', '192.168.1.20', '::1', '93.184.216.34', '2001:db8::1']) assert.ok(!blockedAddress(a), a);
  assert.equal(originOf('https://user:pw@example.org/'), null);
  assert.equal(originOf('file:///etc/passwd'), null);
});

test('nothing is sent to an address the owner did not allow', async (t) => {
  let hits = 0;
  const base = await listen((_q, res) => { hits++; res.end('ok'); }, t);
  const s = await sender(t);
  const r = await s.run(get(`${base}/x`));
  assert.equal(r.ok, false);
  assert.equal(answer(r).refused, base);
  assert.equal(hits, 0);
  await s.run({ op: 'api-allow', address: `${base}/anything` });
  assert.equal(answer(await s.run(get(`${base}/x`))).body, 'ok');
  await s.run({ op: 'api-disallow', address: base });
  assert.equal((await s.run(get(`${base}/x`))).ok, false);
});

test('a name that points at a refused address is refused, and the address found is the one used', async (t) => {
  const s = await sender(t, { resolve: async () => [{ address: '169.254.169.254', family: 4 }] });
  await s.run({ op: 'api-allow', address: 'http://metadata.example' });
  const r = await s.run(get('http://metadata.example/latest'));
  assert.match(r.error, /always refused/);
  const base = await listen((q, res) => res.end(q.headers.host), t);
  const port = new URL(base).port;
  const p = await sender(t, { resolve: async () => [{ address: '127.0.0.1', family: 4 }] });
  await p.run({ op: 'api-allow', address: `http://pinned.invalid:${port}` });
  assert.equal(answer(await p.run(get(`http://pinned.invalid:${port}/`))).body, `pinned.invalid:${port}`);
  assert.equal((await s.run({ op: 'api-allow', address: 'http://169.254.169.254' })).ok, false);
});

test('each redirect is checked again and sign-in headers do not follow to another address', async (t) => {
  let seen;
  const other = await listen((q, res) => { seen = q.headers; res.end('there'); }, t);
  const base = await listen((q, res) => { res.writeHead(302, { location: q.url === '/meta' ? 'http://169.254.169.254/' : `${other}/next` }); res.end(); }, t);
  const s = await sender(t);
  await s.run({ op: 'api-allow', address: base });
  const spec = { auth: { type: 'bearer', token: 'plain-token' }, headers: [{ key: 'X-Key', value: 'k' }] };
  assert.equal(answer(await s.run(get(`${base}/go`, spec))).refused, other);
  assert.equal(seen, undefined);
  await s.run({ op: 'api-allow', address: other });
  assert.equal(answer(await s.run(get(`${base}/go`, spec))).body, 'there');
  assert.equal(seen.authorization, undefined);
  assert.equal(seen['x-key'], undefined);
  assert.match((await s.run(get(`${base}/meta`))).error, /not on the allowed/);
});

test('a secret is sent, never stored in the clear and never sent back to the page', async (t) => {
  let auth;
  const base = await listen((q, res) => { auth = q.headers.authorization; res.setHeader('x-echo', q.headers.authorization ?? ''); res.end(`you sent ${q.headers.authorization}`); }, t);
  const s = await sender(t);
  await s.run({ op: 'api-allow', address: base });
  const listed = answer(await s.run({ op: 'api-secret-set', name: 'token', value: 'very-secret-value' }));
  assert.deepEqual(listed.secrets, ['token']);
  assert.ok(!(await readFile(join(s.dir, 'api-client.json'), 'utf8')).includes('very-secret'));
  const r = await s.run(get(base, { auth: { type: 'bearer', token: '{{token}}' } }));
  assert.equal(auth, 'Bearer very-secret-value');
  assert.ok(!r.output.includes('very-secret'));
  assert.equal(answer(r).body, 'you sent Bearer {{token}}');
  const b = await s.run(get(base, { auth: { type: 'basic', username: 'u', password: '{{token}}' } }));
  assert.equal(auth, `Basic ${Buffer.from('u:very-secret-value').toString('base64')}`);
  assert.ok(!b.output.includes(Buffer.from('very-secret-value').toString('base64')));
  assert.ok(!JSON.stringify(answer(await s.run({ op: 'api-settings' }))).includes('very-secret'));
});

test('large and slow answers are cut off, and a missing variable stops the send', async (t) => {
  const base = await listen((q, res) => { if (q.url === '/slow') return; res.end(Buffer.alloc(3 * 1024 * 1024, 97)); }, t);
  const s = await sender(t, { timeout: 300 });
  await s.run({ op: 'api-allow', address: base });
  const big = answer(await s.run(get(`${base}/big`)));
  assert.equal(big.truncated, true);
  assert.equal(big.body.length, 2 * 1024 * 1024);
  assert.match((await s.run(get(`${base}/slow`))).error, /in time/);
  assert.match((await s.run(get('{{base}}/x'))).error, /no value: base/);
});

test('the host and desktop action list reaches the API client and local models', async () => {
  assert.match((await runAction({ op: 'api-nothing' })).error, /not allowed/);
  assert.match((await runAction({ op: 'ollama-nothing' })).error, /not allowed/);
});

test('local models: status, a download with progress, and a chat', async (t) => {
  const base = await listen((q, res) => {
    let body = '';
    q.on('data', (d) => { body += d; });
    q.on('end', () => {
      if (q.url === '/api/version') return res.end('{"version":"0.0.test"}');
      if (q.url === '/api/tags') return res.end('{"models":[{"name":"demo:1b","size":5,"details":{"parameter_size":"1B"}}]}');
      if (q.url === '/api/ps') return res.end('{"models":[]}');
      if (q.url === '/api/pull') return res.end('{"status":"pulling","total":10,"completed":4}\n{"status":"success"}\n');
      if (q.url === '/api/chat') { res.write('{"message":{"content":"Hel'); return setTimeout(() => res.end('lo"}}\n{"done":true,"eval_count":2}\n'), 20); }
      res.statusCode = 404; res.end(body);
    });
  }, t);
  const o = createOllama({ url: base });
  const status = answer(await o.run({ op: 'ollama-status' }));
  assert.equal(status.running, true);
  assert.equal(status.models[0].name, 'demo:1b');
  assert.equal((await o.run({ op: 'ollama-pull', name: '../etc; rm' })).ok, false);
  await o.run({ op: 'ollama-pull', name: 'demo:1b' });
  const { id } = answer(await o.run({ op: 'ollama-chat', model: 'demo:1b', messages: [{ role: 'user', content: 'hi' }] }));
  await new Promise((r) => setTimeout(r, 150));
  assert.deepEqual(answer(await o.run({ op: 'ollama-downloads' })).map((d) => [d.name, d.state, d.done]), [['demo:1b', 'done', 4]]);
  const c = answer(await o.run({ op: 'ollama-chat-poll', id }));
  assert.deepEqual([c.text, c.done, c.tokens], ['Hello', true, 2]);
  const gone = createOllama({ url: 'http://127.0.0.1:1' });
  assert.equal(answer(await gone.run({ op: 'ollama-status' })).running, false);
});
