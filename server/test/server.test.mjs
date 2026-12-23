import { test } from 'node:test';
import assert from 'node:assert/strict';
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
  const srv = createServer().listen(0);
  const port = srv.address().port;
  try {
    const h = await fetch(`http://127.0.0.1:${port}/healthz`);
    assert.equal(h.status, 200);
    const r = await fetch(`http://127.0.0.1:${port}/bridge/run`, { method: 'POST', body: JSON.stringify({ op: 'rm' }) });
    assert.equal(r.status, 400);
    const p = await fetch(`http://127.0.0.1:${port}/api/v1`);
    assert.equal(p.status, 502);
  } finally {
    srv.close();
  }
});
