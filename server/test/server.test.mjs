import { test } from 'node:test';
import './no-node.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildArgs } from '../src/bridge.mjs';
import { createServer } from '../src/server.mjs';

const RID = 'rad:z3gqcJUoA1n9HaHKufZs5FCSGazv5';

test('allows only known actions with checked values', () => {
  assert.deepEqual(buildArgs({ op: 'seed', rid: RID }), ['seed', RID]);
  assert.equal(buildArgs({ op: 'seed', rid: 'rad:; rm -rf /' }), null);
  assert.equal(buildArgs({ op: 'shell', cmd: 'ls' }), null);
  assert.equal(buildArgs({ op: 'issue-comment', rid: RID, id: 'zz', body: 'hi' }), null);
  const a = buildArgs({ op: 'issue-open', rid: RID, title: 'A $(title)', description: 'x', labels: ['bug', 'bad;label'] });
  assert.ok(a.includes('A $(title)'));
  assert.ok(!a.includes('bad;label'));
});

test('serves health and refuses unknown bridge actions', async () => {
  const srv = createServer({ dataDir: mkdtempSync(join(tmpdir(), 'mr-data-')) }).listen(0);
  const port = srv.address().port;
  const origin = `http://127.0.0.1:${port}`;
  try {
    const h = await fetch(`http://127.0.0.1:${port}/healthz`);
    assert.equal(h.status, 200);
    const owner = await fetch(`${origin}/auth/register`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ username: 'owner', password: 'correct horse battery' }) });
    const { csrf } = await owner.json();
    const headers = { origin, 'content-type': 'application/json', cookie: owner.headers.get('set-cookie').split(';')[0], 'x-csrf-token': csrf };
    const r = await fetch(`${origin}/bridge/run`, { method: 'POST', headers, body: JSON.stringify({ op: 'rm' }) });
    assert.equal(r.status, 400);
    const p = await fetch(`http://127.0.0.1:${port}/api/v1`);
    assert.equal(p.status, 502);
  } finally {
    srv.close();
  }
});

test('new node and collaboration actions build checked arguments', () => {
  assert.deepEqual(buildArgs({ op: 'sync', rid: RID, mode: 'fetch' }), ['sync', RID, '--fetch']);
  assert.deepEqual(buildArgs({ op: 'inspect', rid: RID, what: 'delegates' }), ['inspect', RID, '--delegates']);
  assert.equal(buildArgs({ op: 'inspect', rid: RID, what: '--evil' })[2], undefined);
  assert.equal(buildArgs({ op: 'issue-assign', rid: RID, id: 'abcdef1', add: ['not-a-did'] }), null);
  assert.deepEqual(buildArgs({ op: 'patch-archive', rid: RID, id: 'abcdef1' }), ['patch', 'archive', 'abcdef1', '--repo', RID]);
  assert.equal(buildArgs({ op: 'block', target: 'x; rm' }), null);
});

test('starts from the command line on every platform and serves only its own folder', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mr-static-'));
  writeFileSync(join(dir, 'index.html'), '<title>served</title>');
  const child = spawn(process.execPath, [fileURLToPath(new URL('../src/server.mjs', import.meta.url))], { env: { ...process.env, PORT: '0', HOST: '127.0.0.1', STATIC_DIR: dir } });
  try {
    const port = await new Promise((done, fail) => {
      child.stdout.on('data', (d) => { const m = /127\.0\.0\.1:(\d+)/.exec(String(d)); if (m) done(Number(m[1])); });
      child.on('exit', (code) => fail(new Error(`the server exited with code ${code}`)));
    });
    assert.match(await (await fetch(`http://127.0.0.1:${port}/`)).text(), /served/);
    const up = await fetch(`http://127.0.0.1:${port}/..%2f..%2fpackage.json`);
    assert.ok(!(await up.text()).includes('workspaces'));
  } finally { child.kill(); }
});
