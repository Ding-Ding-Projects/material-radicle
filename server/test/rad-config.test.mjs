import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { configSet, setKey } from '../src/rad-config.mjs';

const home = async () => { const d = await mkdtemp(join(tmpdir(), 'rad-config-')); await writeFile(join(d, 'config.json'), '{"node":{"alias":"alice"}}'); return d; };
const read = async (d) => JSON.parse(await readFile(join(d, 'config.json'), 'utf8'));

test('a value is saved when rad accepts the file', async () => {
  const d = await home();
  assert.equal((await configSet({ key: 'node.log', value: '"INFO"' }, async () => ({ ok: true, output: '' }), d)).ok, true);
  assert.deepEqual(await read(d), { node: { alias: 'alice', log: 'INFO' } });
});

test('the old file comes back when rad refuses the new one', async () => {
  const d = await home();
  assert.equal((await configSet({ key: 'node.alias', value: '5' }, async () => ({ ok: false, output: '', error: 'bad alias' }), d)).ok, false);
  assert.deepEqual(await read(d), { node: { alias: 'alice' } });
});

test('unsafe keys and values are refused before anything is written', async () => {
  const d = await home();
  const never = async () => assert.fail('rad was called');
  for (const [key, value] of [['__proto__.x', '1'], ['node.constructor', '1'], ['--help', '1'], ['node..log', '1'], ['node.log', 'DEBUG'], ['node.alias.x', '1']]) assert.equal((await configSet({ key, value }, never, d)).ok, false, key);
  assert.equal(setKey({ a: 1 }, 'a.b', 2), null);
});
