// A host reached by this computer's own network address runs here, so the app can update it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isHere } from '../src/hosts.mjs';

test('knows this computer by loopback and by its own addresses only', () => {
  const networks = { lan: [{ address: '10.0.0.5' }, { address: 'fe80::1' }], gone: undefined };
  for (const name of ['127.0.0.1', 'localhost', '[::1]', '10.0.0.5', '[fe80::1]']) assert.equal(isHere(name, networks), true, name);
  for (const name of ['10.0.0.6', 'example.com', '']) assert.equal(isHere(name, networks), false, name);
});
