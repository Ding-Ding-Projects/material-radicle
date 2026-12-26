import { test } from 'node:test';
import './no-node.mjs';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from '../src/server.mjs';
import { createLimiter, createSessions, SESSION_IDLE, SESSION_LIFETIME } from '../src/auth-sessions.mjs';

const GOOD = { username: 'owner', password: 'correct horse battery' };

async function host(options = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), 'mr-auth-'));
  const server = createServer({ dataDir, ...options });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (path, { method = 'POST', body, headers = {}, origin = base, session } = {}) => {
    const r = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(method === 'GET' ? {} : { 'content-type': 'application/json' }),
        ...(origin ? { origin } : {}),
        ...(session ? { cookie: session.cookie, 'x-csrf-token': session.csrf, 'content-type': 'application/json' } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* page */ }
    return { status: r.status, json, headers: r.headers, setCookie: r.headers.get('set-cookie') ?? '' };
  };
  const sessionOf = (r) => ({ cookie: r.setCookie.split(';')[0], csrf: r.json.csrf });
  return { base, dataDir, call, sessionOf, close: () => server.close() };
}

test('the first account becomes the owner and a second one is refused', async () => {
  const h = await host();
  try {
    assert.equal((await h.call('/auth/status', { method: 'GET' })).json.hasOwner, false);
    const first = await h.call('/auth/register', { body: GOOD });
    assert.equal(first.status, 201);
    assert.match(first.setCookie, /^mr_session=[\w-]+; Path=\/; HttpOnly; SameSite=Strict; Max-Age=\d+$/);
    assert.equal((await h.call('/auth/register', { body: { username: 'thief', password: 'another long password' } })).status, 409);
    const stored = readFileSync(join(h.dataDir, 'owner.json'), 'utf8');
    assert.ok(!stored.includes(GOOD.password));
    assert.equal(JSON.parse(stored).password.algorithm, 'scrypt');
  } finally { h.close(); }
});

test('registrations that race leave exactly one owner', async () => {
  const h = await host();
  try {
    const answers = await Promise.all(['a', 'b', 'c', 'd', 'e'].map((username) => h.call('/auth/register', { body: { username, password: 'a long enough password' } })));
    assert.deepEqual(answers.map((a) => a.status).sort(), [201, 409, 409, 409, 409]);
    const winner = answers.find((a) => a.status === 201).json.user;
    assert.equal(JSON.parse(readFileSync(join(h.dataDir, 'owner.json'), 'utf8')).username, winner);
  } finally { h.close(); }
});

test('a damaged account file never opens registration again', async () => {
  const h = await host();
  try {
    writeFileSync(join(h.dataDir, 'owner.json'), '{ broken');
    assert.equal((await h.call('/auth/register', { body: GOOD })).status, 500);
    assert.equal((await h.call('/auth/status', { method: 'GET' })).status, 500);
  } finally { h.close(); }
});

test('weak passwords and odd names are refused', async () => {
  const h = await host();
  try {
    assert.equal((await h.call('/auth/register', { body: { username: 'owner', password: 'short' } })).status, 400);
    assert.equal((await h.call('/auth/register', { body: { username: '../x', password: 'long enough password' } })).status, 400);
    assert.equal((await h.call('/auth/register', { body: null })).status, 400);
  } finally { h.close(); }
});

test('every bridge route needs a session, JSON, a matching origin and a CSRF token', async () => {
  const h = await host();
  try {
    const session = h.sessionOf(await h.call('/auth/register', { body: GOOD }));
    const op = { op: 'rm' }; // refused by the allow list, so nothing runs
    const run = (options) => h.call('/bridge/run', { body: op, ...options });
    assert.equal((await run({})).status, 401);
    assert.equal((await h.call('/bridge/status', { method: 'GET', headers: { 'content-type': 'application/json' } })).status, 401);
    assert.equal((await run({ session, origin: '' })).status, 403);
    assert.equal((await run({ session, origin: 'http://evil.example' })).status, 403);
    assert.equal((await run({ session, origin: 'null' })).status, 403);
    assert.equal((await run({ session, headers: { 'content-type': 'text/plain' } })).status, 415);
    assert.equal((await run({ session: { cookie: session.cookie, csrf: 'wrong' } })).status, 403);
    assert.equal((await run({ session })).status, 400); // past every check, refused by the allow list
    const tools = await h.call('/bridge/status', { method: 'GET', session });
    assert.equal(tools.status, 200);
    assert.equal(typeof tools.json.rad, 'boolean');
    assert.equal(tools.json.git, true);
  } finally { h.close(); }
});

test('an allowed origin from a reverse proxy passes', async () => {
  const h = await host({ allowedOrigins: 'https://radicle.example' });
  try {
    const r = await h.call('/auth/register', { body: GOOD, origin: 'https://radicle.example' });
    assert.equal(r.status, 201);
  } finally { h.close(); }
});

test('the cookie is Secure behind https', async () => {
  const h = await host();
  try {
    const r = await h.call('/auth/register', { body: GOOD, headers: { 'x-forwarded-proto': 'https' } });
    assert.match(r.setCookie, /; Secure$/);
  } finally { h.close(); }
});

test('sign out ends the session and a password change ends every other one', async () => {
  const h = await host();
  try {
    const first = h.sessionOf(await h.call('/auth/register', { body: GOOD }));
    const second = h.sessionOf(await h.call('/auth/login', { body: GOOD }));
    assert.equal((await h.call('/auth/password', { session: first, body: { current: 'nope nope nope', next: 'a new long password' } })).status, 403);
    const changed = await h.call('/auth/password', { session: first, body: { current: GOOD.password, next: 'a new long password' } });
    assert.equal(changed.status, 200);
    assert.equal((await h.call('/bridge/run', { session: second, body: { op: 'rm' } })).status, 401);
    assert.equal((await h.call('/auth/login', { body: GOOD })).status, 401);
    const fresh = h.sessionOf(changed);
    assert.equal((await h.call('/auth/logout', { session: fresh, body: {} })).status, 200);
    assert.equal((await h.call('/bridge/run', { session: fresh, body: { op: 'rm' } })).status, 401);
  } finally { h.close(); }
});

test('repeated wrong passwords are slowed down, even for the right password', async () => {
  const h = await host();
  try {
    await h.call('/auth/register', { body: GOOD });
    for (let i = 0; i < 10; i++) assert.equal((await h.call('/auth/login', { body: { username: 'owner', password: 'wrong password here' } })).status, 401);
    const blocked = await h.call('/auth/login', { body: GOOD });
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get('retry-after')) > 0);
  } finally { h.close(); }
});

test('reading stays public until the owner asks for sign-in', async () => {
  const h = await host();
  try {
    const session = h.sessionOf(await h.call('/auth/register', { body: GOOD }));
    assert.equal((await h.call('/api/v1', { method: 'GET' })).status, 502); // passed to radicle-httpd, which is not running
    assert.equal((await h.call('/auth/settings', { body: { requireSignInToRead: true } })).status, 401);
    assert.equal((await h.call('/auth/settings', { session, body: { requireSignInToRead: true } })).status, 200);
    assert.equal((await h.call('/api/v1', { method: 'GET' })).status, 401);
    assert.equal((await h.call('/api/v1', { method: 'GET', headers: { cookie: session.cookie } })).status, 502);
    assert.equal((await h.call('/healthz', { method: 'GET' })).status, 200);
    assert.equal((await h.call('/api/v1', { method: 'DELETE' })).status, 401);
  } finally { h.close(); }
});

test('sessions expire when idle and after their lifetime', () => {
  let t = 0;
  const sessions = createSessions(() => t);
  const a = sessions.create('owner');
  t += SESSION_IDLE - 1;
  assert.ok(sessions.get(a.token));
  t += SESSION_IDLE + 1;
  assert.equal(sessions.get(a.token), null);
  const b = sessions.create('owner');
  const start = t;
  while (t - start <= SESSION_LIFETIME) { t += SESSION_IDLE / 2; sessions.get(b.token); }
  assert.equal(sessions.get(b.token), null);
});

test('the limiter opens again after its window', () => {
  let t = 0;
  const limiter = createLimiter({ limit: 2, windowMs: 1000, now: () => t });
  assert.equal(limiter.take('a'), 0);
  assert.equal(limiter.take('a'), 0);
  assert.equal(limiter.take('a'), 1);
  assert.equal(limiter.take('b'), 0);
  t = 1000;
  assert.equal(limiter.take('a'), 0);
});

test('the sign-in wait game comes from the host, is graded there and signs nobody in', async () => {
  const h = await host();
  try {
    const started = await h.call('/auth/game', { body: { school: true } });
    assert.equal(started.status, 200);
    assert.ok(started.json.challenge.nonce);
    const wrong = await h.call('/auth/game', { body: { nonce: started.json.challenge.nonce, answer: 'no' } });
    assert.equal(wrong.json.ok && wrong.json.cleared, false);
    assert.equal(wrong.setCookie, '');
    assert.equal((await h.call('/auth/game', { body: {}, origin: 'https://elsewhere.example' })).status, 403);
  } finally {
    h.close();
  }
});
