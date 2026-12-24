import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { createRun } from '../src/core/runner.mjs';
import { validateValues } from '../src/core/validate.mjs';
import { createRegistry } from '../src/core/registry.mjs';
import { createSettings } from '../src/core/settings.mjs';
import { createSecrets } from '../src/core/secrets.mjs';
import { createSource } from '../src/core/source.mjs';
import { freePort, lanAddresses, waitForHealth, isPrivateAddress } from '../src/core/net.mjs';
import { download } from '../src/core/download.mjs';
import { parseSums, pickRelease } from '../src/core/appliance.mjs';
import { addEntry, removeEntry, changeUserPath, installCommand } from '../src/core/userpath.mjs';
import { createHandlers, webUrl } from '../src/ipc.mjs';
import { makeSource } from '../scripts/make-source.mjs';
import { targets } from '../src/targets/index.mjs';
import { STRINGS } from '../ui/strings.mjs';

const temp = () => mkdtempSync(join(tmpdir(), 'mrd-test-'));
const node = process.execPath;

test('run passes arguments untouched, never through a shell', async () => {
  const run = createRun();
  const odd = 'a b; echo x && $(whoami) "q" %PATH%';
  const out = await run(node, ['-e', 'process.stdout.write(process.argv[1])', odd]);
  assert.equal(out.stdout, odd);
  assert.throws(() => run(node, [1]));
});

test('run masks secrets in output, log, command and error', async () => {
  const log = [];
  const run = createRun({ log: (l) => log.push(l), secrets: ['hunter22'] });
  const error = await run(node, ['-e', 'console.error("pw=hunter22"); process.exit(3)', '--', 'hunter22']).catch((e) => e);
  assert.equal(error.code, 3);
  assert.deepEqual(error.tail, ['pw=***']);
  assert.ok(!JSON.stringify([log, error.command, error.tail, error.message]).includes('hunter22'));
});

test('run reports a missing tool, a timeout and a cancel', async () => {
  const run = createRun();
  await assert.rejects(run('mrd-no-such-tool', []), (e) => e.missing === true);
  await assert.rejects(run(node, ['-e', 'setInterval(() => {}, 100)'], { timeout: 200 }), /did not finish/);
  const abort = new AbortController();
  const pending = run(node, ['-e', 'setInterval(() => {}, 100)'], { signal: abort.signal });
  setTimeout(() => abort.abort(), 100);
  await assert.rejects(pending, { name: 'CancelledError' });
});

test('form values are checked against the fields', () => {
  const fields = [
    { name: 'name', type: 'text', label: 'Name', pattern: '[a-z]+' },
    { name: 'port', type: 'port', label: 'Port', min: 1024 },
    { name: 'mode', type: 'select', label: 'Mode', default: 'a', options: [{ value: 'a' }, { value: 'b' }] },
    { name: 'only', type: 'text', label: 'Only', required: true, showIf: { name: 'mode', equals: 'b' } },
  ];
  assert.deepEqual(validateValues(fields, { name: 'ab', port: '8080' }), { name: 'ab', port: 8080, mode: 'a' });
  assert.throws(() => validateValues(fields, { name: 'ab; rm' }), /Name/);
  assert.throws(() => validateValues(fields, { port: 80 }), /Port/);
  assert.throws(() => validateValues(fields, { mode: 'c' }), /Mode/);
  assert.throws(() => validateValues(fields, { mode: 'b' }), /Only/);
  assert.throws(() => validateValues(fields, { extra: 1 }), /Unknown/);
  assert.throws(() => validateValues(fields, { name: 'a\nb' }));
});

test('the instance list refuses secrets and leaves a damaged file alone', () => {
  const file = join(temp(), 'instances.json');
  const registry = createRegistry(file);
  const added = registry.add({ target: 'x', name: 'one' });
  assert.equal(registry.get(added.id).name, 'one');
  assert.throws(() => registry.add({ target: 'x', password: 'p' }), /secret/);
  assert.throws(() => registry.add({ target: 'x', connection: { apiToken: 'p' } }), /secret/);
  writeFileSync(file, '{broken');
  assert.throws(() => registry.list(), /damaged/);
  assert.equal(readFileSync(file, 'utf8'), '{broken');
});

test('settings and secrets are validated', () => {
  const folder = temp();
  const settings = createSettings(join(folder, 's.json'), { downloads: folder });
  assert.equal(settings.set({ theme: 'dark' }).theme, 'dark');
  assert.throws(() => settings.set({ theme: 'pink' }));
  assert.throws(() => settings.set({ downloads: 'relative' }));
  const none = createSecrets(join(folder, 'k.json'), { isEncryptionAvailable: () => false });
  assert.throws(() => none.set('a', 'value'));
  assert.ok(!existsSync(join(folder, 'k.json')));
  const safe = createSecrets(join(folder, 'k.json'), { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from([...Buffer.from(s)].map((b) => b ^ 90)), decryptString: (b) => Buffer.from([...b].map((x) => x ^ 90)).toString() });
  safe.set('a', 'value');
  assert.equal(safe.get('a'), 'value');
  assert.ok(!readFileSync(join(folder, 'k.json'), 'utf8').includes('value'));
});

test('ports skip taken ones and LAN addresses put real adapters first', async () => {
  assert.equal(await freePort(8080, { taken: [8080], probe: async (p) => p !== 8081 }), 8082);
  const found = lanAddresses({
    'vEthernet (WSL)': [{ family: 'IPv4', address: '172.20.0.1', internal: false }],
    Ethernet: [{ family: 'IPv4', address: '192.168.1.5', internal: false }],
    lo: [{ family: 'IPv4', address: '127.0.0.1', internal: true }],
  });
  assert.deepEqual(found.map((a) => a.address), ['192.168.1.5', '172.20.0.1']);
  assert.ok(isPrivateAddress('10.1.2.3'));
  assert.ok(!isPrivateAddress('8.8.8.8'));
});

test('the health wait is bounded and only a real JSON answer counts', async () => {
  const notJson = await waitForHealth('http://x:1', { timeout: 30, interval: 10, fetchImpl: async () => new Response('<html>', { status: 200 }) });
  assert.equal(notJson.ok, false);
});

test('downloads resume, verify the checksum and delete a bad file', async () => {
  const folder = temp();
  const body = 'hello world';
  const sha256 = createHash('sha256').update(body).digest('hex');
  writeFileSync(join(folder, 'f.bin.part'), 'hello ');
  const ranges = [];
  const fetchImpl = async (_u, { headers }) => { ranges.push(headers.range); return new Response('world', { status: 206 }); };
  const file = await download('https://example.test/f.bin', { folder, sha256, fetchImpl });
  assert.equal(readFileSync(file, 'utf8'), body);
  assert.deepEqual(ranges, ['bytes=6-']);
  await assert.rejects(download('https://example.test/g.bin', { folder, sha256, fetchImpl: async () => new Response('nope') }), /checksum/);
  assert.ok(!existsSync(join(folder, 'g.bin')) && !existsSync(join(folder, 'g.bin.part')));
  await assert.rejects(download('http://example.test/f', { folder }), /https/);
});

test('appliance releases and sums are parsed', () => {
  assert.equal(parseSums(`${'a'.repeat(64)}  material-radicle-appliance.qcow2.part-00\n`)['material-radicle-appliance.qcow2.part-00'], 'a'.repeat(64));
  const assets = [{ name: 'APPLIANCE-SHA256SUMS.txt' }];
  assert.equal(pickRelease([{ tag_name: 'desktop-v1', assets }, { tag_name: 'appliance-7-0123456789ab', assets }]).tag_name, 'appliance-7-0123456789ab');
});

test('PATH changes add and remove only the app folder', () => {
  const before = '%USERPROFILE%\\bin;C:\\Tools;';
  const added = addEntry(before, 'C:\\App\\bin');
  assert.equal(added, '%USERPROFILE%\\bin;C:\\Tools;C:\\App\\bin');
  assert.equal(addEntry(added, 'c:\\app\\bin\\'), added);
  assert.equal(removeEntry(added, 'C:\\App\\bin'), '%USERPROFILE%\\bin;C:\\Tools');
  assert.equal(removeEntry(before, 'C:\\App\\bin'), before);
  const writes = [];
  assert.throws(() => changeUserPath((p) => `${p};x`, () => { throw new Error('read failed'); }));
  changeUserPath((p) => addEntry(p, 'C:\\App\\bin'), (script, env) => { if (env) writes.push(Buffer.from(env.MRD_PATH, 'base64').toString()); return Buffer.from('C:\\Tools').toString('base64'); });
  assert.deepEqual(writes, ['C:\\Tools;C:\\App\\bin']);
  const root = temp();
  installCommand(root, 'Material Radicle Deploy.exe', (script, env) => (env ? '' : ''));
  assert.match(readFileSync(join(root, 'bin', 'deployer.cmd'), 'utf8'), /--processStart "Material Radicle Deploy\.exe"/);
});

test('the bridge validates what the page sends', () => {
  assert.throws(() => webUrl('file:///c:/x'));
  assert.throws(() => webUrl('javascript:alert(1)'));
  assert.equal(webUrl('http://192.168.1.2:8080'), 'http://192.168.1.2:8080/');
  const handlers = createHandlers({ engine: {}, settings: {}, source: {}, info: {}, shell: {} });
  assert.throws(() => handlers.fields('../x', {}));
  assert.throws(() => handlers.call('docker-local', '__proto__', {}));
  assert.throws(() => handlers.plan('docker-local', 'text'));
});

test('the packed source is the exact commit, with LF scripts, and is checked before use', async () => {
  const root = fileURLToPath(new URL('../..', import.meta.url));
  const out = temp();
  const meta = makeSource(root, out);
  assert.equal(meta.commit, String(execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'])).trim());
  const tar = gunzipSync(readFileSync(join(out, 'source.tar.gz')));
  const at = tar.indexOf('#!/bin/sh\n# Starts a real Radicle node');
  assert.ok(at > 0, 'entrypoint.sh keeps LF line endings');
  const source = createSource(out);
  assert.equal((await source.verify()).commit, meta.commit);
  writeFileSync(join(out, 'source.tar.gz'), 'changed');
  await assert.rejects(source.verify(), /checksum/);
});

test('every target module has the contract shape', async () => {
  assert.equal(new Set(targets.map((t) => t.id)).size, targets.length);
  for (const t of targets) {
    for (const name of ['detect', 'fields', 'plan', 'deploy']) assert.equal(typeof t[name], 'function', `${t.id}.${name}`);
    assert.ok(t.title && t.summary && t.actions, t.id);
  }
});

test('every word the page shows exists in both languages', () => {
  for (const [key, pair] of Object.entries(STRINGS)) assert.ok(pair.length === 2 && pair.every(Boolean), key);
  const page = ['app.mjs', 'form.mjs'].map((f) => readFileSync(new URL(`../ui/${f}`, import.meta.url), 'utf8')).join('\n');
  for (const [, key] of page.matchAll(/\btr\('([a-zA-Z]+)'\)/g)) assert.ok(STRINGS[key], `missing string ${key}`);
});

test('a host whose node is stopped is not healthy, even though its web part answers', async () => {
  const { checkHealth } = await import('../src/core/net.mjs');
  const answer = (state) => async () => new Response(JSON.stringify({ id: 'z6Mk', state }), { status: 200 });
  const stopped = await checkHealth('http://127.0.0.1:1', { fetchImpl: answer('stopped') });
  assert.equal(stopped.ok, false);
  assert.match(stopped.detail, /stopped/);
  assert.equal((await checkHealth('http://127.0.0.1:1', { fetchImpl: answer('running') })).ok, true);
});
