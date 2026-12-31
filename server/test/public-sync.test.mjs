import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareOut } from '../src/share-out.mjs';

for (const visibility of ['public', 'private', 'unknown']) {
  test('sync checks ' + visibility + ' visibility before contacting public mirrors', async () => {
    const calls = [];
    const result = await shareOut({ rid: 'rad:z123456789ABCDEFGHJKLMNPQRST' }, async args => {
      calls.push(args);
      if (args[0] === 'inspect') return { ok: true, output: JSON.stringify({ delegates: ['owner'], visibility: { type: visibility } }) };
      if (args[0] === 'node' && args[1] === 'status') return { ok: true, output: 'Node is running\n✓ ↗ someone' };
      return { ok: true, output: '' };
    });
    assert.equal(calls.filter(a => a[1] === 'connect').length, visibility === 'public' ? 2 : 0);
    if (visibility === 'unknown') { assert.equal(result.ok, false); assert.equal(calls.length, 1); }
    else assert.equal(JSON.parse(result.output).safe, false);
  });
}
