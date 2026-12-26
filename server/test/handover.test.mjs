import test from 'node:test';
import assert from 'node:assert/strict';
import { sameNode, handoverStart, handoverReady } from '../src/handover.mjs';

const nid = 'z6MkqqRD2S3zeieCKJN1tGKDVc4NTnqP7EUdbtmZCbBsccRt';
test('a shortened node id from rad sync status matches the full one', () => {
  assert.equal(sameNode('z6MkqqR…bBsccRt', nid), true);
  assert.equal(sameNode(nid, nid), true);
  assert.equal(sameNode('z6MkkC6…wPJt5Qt', nid), false);
});
test('hand-over refuses a bad repository id or address before running anything', async () => {
  assert.equal((await handoverReady({ rid: 'nope' })).ok, false);
  assert.equal((await handoverStart({ rid: 'rad:z4DDi72FzGYjFgKERoYqxRGMq7h5X', to: 'example.org:8776' })).ok, false);
  assert.equal((await handoverStart({ rid: 'rad:z4DDi72FzGYjFgKERoYqxRGMq7h5X', to: `${nid}@a b:1` })).ok, false);
});
