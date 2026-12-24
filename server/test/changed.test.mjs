import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withChanged } from '../src/git.mjs';

const said = (op, output, extra = '') => withChanged(op, Object.defineProperty({ ok: true, output }, 'said', { value: extra })).changed;

test('an exchange counts only when the tool says something moved', () => {
  assert.equal(said('git-push', '', 'Everything up-to-date'), false);
  assert.equal(said('git-push', '', 'To rad://x\n   1a2b..3c4d  main -> main'), true);
  assert.equal(said('git-fetch', '', ''), false);
  assert.equal(said('git-pull', 'Already up to date.\n'), false);
  assert.equal(said('git-pull', 'Updating 1a2b..3c4d\nFast-forward\n'), true);
  assert.equal(said('sync', 'Nothing to announce, already in sync with network'), false);
  assert.equal(said('sync', 'Synced with 2 seed(s)'), true);
  assert.equal(said('node-start', 'Node is already running.'), false);
});

test('the words said beside an answer are not sent on, and a failure says nothing', () => {
  const r = withChanged('git-push', Object.defineProperty({ ok: true, output: '' }, 'said', { value: '/home/someone' }));
  assert.ok(!JSON.stringify(r).includes('someone'));
  assert.equal(withChanged('git-push', { ok: false, output: '' }).changed, undefined);
  assert.equal(withChanged('publish', { ok: true, output: '' }).changed, undefined);
});
