import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));

test('ships a Squirrel.Windows installer and a portable exe', () => {
  assert.deepEqual(pkg.build.win.target, ['squirrel', 'portable']);
});

test('the window is frameless and isolated', () => {
  const main = readFileSync(new URL('../src/main.mjs', import.meta.url), 'utf8');
  assert.match(main, /frame: false/);
  assert.match(main, /contextIsolation: true/);
  assert.match(main, /sandbox: true/);
});
