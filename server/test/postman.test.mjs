import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (p) => readFile(new URL(p, import.meta.url), 'utf8');

test('the published collection names every route of the host', async () => {
  const col = JSON.parse(await read('../../docs/postman/material-radicle.postman_collection.json'));
  const listed = new Set();
  const walk = (items) => items.forEach((i) => (i.item ? walk(i.item) : listed.add(`${i.request.method} ${i.request.url.raw.replace('{{base}}', '').split('?')[0]}`)));
  walk(col.item);
  const auth = [...(await read('../src/auth.mjs')).matchAll(/'(GET|POST) (\/auth\/[\w/-]+)':/g)].map((m) => `${m[1]} ${m[2]}`);
  const own = [...(await read('../src/server.mjs')).matchAll(/url\.pathname === '([^']+)'(?: && req\.method === '(\w+)')?/g)].map((m) => `${m[2] ?? 'GET'} ${m[1]}`);
  assert.ok(auth.length >= 7 && own.length >= 3, 'the routes were found in the source');
  for (const route of [...auth, ...own]) assert.ok(listed.has(route), `${route} is missing from docs/postman`);
});
