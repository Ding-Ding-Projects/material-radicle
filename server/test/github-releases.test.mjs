import test from 'node:test';
import assert from 'node:assert/strict';
import { downloadAsset } from '../src/github-api.mjs';

const API = 'https://api.github.com';
test('a release file is fetched from where GitHub points, without the token going there', async () => {
  const seen = [];
  const fetchFn = async (url, init) => {
    seen.push({ url, auth: init.headers.authorization });
    if (url.startsWith(API)) return new Response(null, { status: 302, headers: { location: 'https://objects.example/file?sig=1' } });
    return new Response('file bytes');
  };
  let got = '';
  await downloadAsset(fetchFn, API, 'secret-token-12345678901', `${API}/repos/o/r/releases/assets/1`, async (body) => { got = await new Response(body).text(); });
  assert.equal(got, 'file bytes');
  assert.equal(seen[0].auth, 'Bearer secret-token-12345678901');
  assert.equal(seen[1].auth, undefined);
});
test('a release file on another address, or a redirect to plain http, is refused', async () => {
  await assert.rejects(downloadAsset(async () => new Response(''), API, 't', 'https://evil.example/x', async () => {}));
  await assert.rejects(downloadAsset(async () => new Response(null, { status: 302, headers: { location: 'http://plain.example/x' } }), API, 't', `${API}/x`, async () => {}));
});
