import test from 'node:test';
import assert from 'node:assert/strict';
import { buildArgs } from '../src/bridge.mjs';

const RID = 'rad:z4RYYoPHQGiRRgeknpmr143EhyJTK';
const DID = 'did:key:z6Mkr5MtqdCJrNQ6VXfnapKp4aeenSwfoJgPRctWDr4Rq4ro';
const REV = 'd02fb9a';

test('inbox actions take a numeric id, and clearing everything must be asked for', () => {
  assert.deepEqual(buildArgs({ op: 'inbox-show', id: '001' }), ['inbox', 'show', '001']);
  assert.deepEqual(buildArgs({ op: 'inbox-clear', id: '2' }), ['inbox', 'clear', '2']);
  assert.deepEqual(buildArgs({ op: 'inbox-clear', all: true }), ['inbox', 'clear']);
  for (const op of [{ op: 'inbox-clear' }, { op: 'inbox-clear', id: '--all' }, { op: 'inbox-clear', id: 'x', all: true }, { op: 'inbox-show' }]) assert.equal(buildArgs(op), null);
});

test('policies and configuration', () => {
  assert.deepEqual(buildArgs({ op: 'seed-policy', rid: RID, scope: 'followed' }), ['seed', RID, '--scope', 'followed', '--no-fetch']);
  assert.equal(buildArgs({ op: 'seed-policy', rid: RID, scope: 'everyone' }), null);
  assert.deepEqual(buildArgs({ op: 'config-set', key: 'node.log', value: '"DEBUG"' }), ['config', 'set', 'node.log', '"DEBUG"']);
  for (const [key, value] of [['--help', '1'], ['node..log', '1'], ['node.log', 'DEBUG'], ['node.log', '-1']]) assert.equal(buildArgs({ op: 'config-set', key, value }), null);
});

test('identity revisions', () => {
  assert.deepEqual(buildArgs({ op: 'id-accept', rid: RID, rev: REV }), ['id', 'accept', REV, '--repo', RID, '--no-confirm']);
  assert.equal(buildArgs({ op: 'id-redact', rid: RID, rev: '--all' }), null);
  assert.equal(buildArgs({ op: 'id-edit', rid: RID, rev: REV, title: 't', description: '' }), null);
  assert.deepEqual(
    buildArgs({ op: 'id-update', rid: RID, title: 't', description: 'why', delegate: [DID], threshold: 2, name: 'a "b"' }),
    ['id', 'update', '--repo', RID, '--title', 't', '--description', 'why', '--delegate', DID, '--threshold', '2', '--payload', 'xyz.radicle.project', 'name', '"a \\"b\\""', '--no-confirm'],
  );
});

test('one bad value refuses the whole identity change', () => {
  const base = { op: 'id-update', rid: RID, title: 't', description: 'why' };
  for (const extra of [{}, { delegate: [DID, 'bob'] }, { threshold: 0 }, { threshold: '2' }, { visibility: 'hidden' }, { name: '' }, { delegate: DID }]) assert.equal(buildArgs({ ...base, ...extra }), null);
  assert.equal(buildArgs({ ...base, description: '', threshold: 1 }), null);
});
