import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from '../src/server.mjs';

const listen = (server) => new Promise((done) => server.listen(0, '127.0.0.1', done));

async function host() {
  const dataDir = mkdtempSync(join(tmpdir(), 'mr-hard-'));
  const server = createServer({ dataDir });
  await listen(server);
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const post = async (path, body, session = {}) => {
    const r = await fetch(`${base}${path}`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json', ...session }, body: JSON.stringify(body) });
    const json = await r.json();
    const cookie = r.headers.get('set-cookie')?.split(';')[0];
    return { status: r.status, json, session: { cookie, 'x-csrf-token': json.csrf } };
  };
  return { base, port, dataDir, post, close: () => server.close() };
}

/** Sends a request line exactly as written, which fetch would tidy up first. */
function raw(port, path) {
  return new Promise((done, fail) => {
    let out = '';
    const socket = net.connect(port, '127.0.0.1', () => socket.write(`GET ${path} HTTP/1.1\r\nHost: test\r\nConnection: close\r\n\r\n`));
    socket.setTimeout(5000, () => socket.destroy(new Error(`No answer for ${path}`)));
    socket.on('data', (d) => { out += d; });
    socket.on('close', () => done(out));
    socket.on('error', fail);
  });
}

test('the API proxy never follows a request line to another host', async () => {
  let reached = 0;
  const other = http.createServer((_req, res) => { reached += 1; res.end('internal'); });
  await listen(other);
  const h = await host();
  try {
    const address = `127.0.0.1:${other.address().port}`;
    for (const path of [`//${address}/api/v1`, `http://${address}/api/v1`, `/\\${address}/api/v1`]) {
      assert.doesNotMatch(await raw(h.port, path), /internal/);
    }
    assert.equal(reached, 0);
  } finally { h.close(); other.close(); }
});

test('a malformed address is refused and the server stays up', async () => {
  const h = await host();
  try {
    for (const path of ['/%', '//[']) assert.match(await raw(h.port, path), /^HTTP\/1\.1 400 /);
    assert.equal((await fetch(`${h.base}/healthz`)).status, 200);
  } finally { h.close(); }
});

test('a request still arriving when its session ends is refused', async () => {
  const h = await host();
  try {
    const owner = await h.post('/auth/register', { username: 'owner', password: 'first long password' });
    const other = await h.post('/auth/login', { username: 'owner', password: 'first long password' });
    /** Sends the headers and one byte now, and the rest when asked. */
    const held = (path, body) => {
      let request;
      const status = new Promise((done, fail) => {
        request = http.request(`${h.base}${path}`, { method: 'POST', headers: { origin: h.base, 'content-type': 'application/json', 'content-length': Buffer.byteLength(body), ...other.session } }, (r) => { r.resume(); done(r.statusCode); });
        request.on('error', fail);
        request.write(body.slice(0, 1));
      });
      return { status, finish: () => request.end(body.slice(1)) };
    };
    const requests = [held('/bridge/run', '{"op":"rm"}'), held('/auth/settings', '{"requireSignInToRead":true}')];
    await new Promise((done) => setTimeout(done, 200));
    assert.equal((await h.post('/auth/password', { current: 'first long password', next: 'second long password' }, owner.session)).status, 200);
    for (const r of requests) r.finish();
    assert.deepEqual(await Promise.all(requests.map((r) => r.status)), [401, 401]);
  } finally { h.close(); }
});

test('the old password cannot start a session that outlives a password change', async () => {
  const h = await host();
  try {
    let password = 'first long password';
    let owner = (await h.post('/auth/register', { username: 'owner', password })).session;
    for (let round = 0; round < 2; round++) {
      const next = `rotated long password ${round}`;
      const change = h.post('/auth/password', { current: password, next }, owner);
      const logins = [20, 50, 80, 110, 140].map((ms) => new Promise((done) => setTimeout(done, ms))
        .then(() => h.post('/auth/login', { username: 'owner', password })));
      const [changed, ...answers] = await Promise.all([change, ...logins]);
      for (const answer of answers.filter((a) => a.status === 200)) {
        const status = await (await fetch(`${h.base}/auth/status`, { headers: { cookie: answer.session.cookie } })).json();
        assert.equal(status.signedIn, false);
      }
      owner = changed.session;
      password = next;
    }
  } finally { h.close(); }
});

test('a damaged account file is logged without its contents', async (t) => {
  const h = await host();
  const logged = [];
  t.mock.method(console, 'error', (line) => logged.push(String(line)));
  try {
    writeFileSync(join(h.dataDir, 'owner.json'), '{"password":{"key":SECRETHASH}}');
    assert.equal((await fetch(`${h.base}/auth/status`)).status, 500);
    assert.match(logged.join('\n'), /not valid JSON/);
    assert.doesNotMatch(logged.join('\n'), /SECRETHASH|"key"/);
  } finally { h.close(); }
});
