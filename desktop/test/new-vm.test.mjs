// A new test machine with stand-ins: no download leaves this computer, VMware's disk tool is faked
// and nothing is started.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMachines } from '../src/machines/index.mjs';
import { answerFile } from '../src/machines/answer.mjs';
import { microsoftAddress } from '../src/machines/media.mjs';

const MEDIA = Buffer.from('pretend installation media');
const SHA = createHash('sha256').update(MEDIA).digest('hex');
const LINK = 'https://software.download.prss.microsoft.com/demo.iso?t=1';

async function setup(t, { fetcher, run } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'mr-newvm-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const calls = [];
  const fetched = [];
  const machines = createMachines({
    platform: 'win32', appData: dir, documents: dir, vmrun: () => join('C:', 'VMware', 'vmrun.exe'),
    run: run ?? (async (file, args) => { calls.push([file, args]); return { ok: true, output: '' }; }),
    fetcher: async (url) => { fetched.push(String(url)); return (fetcher ?? (() => new Response(MEDIA)))(url); },
  });
  const request = { op: 'vm-create', name: 'demo one', system: 'win11', account: 'tester', cores: 4, memoryGb: 8, diskGb: 80, link: LINK, sha256: SHA };
  return { dir, machines, request, calls, fetched, root: join(dir, 'Virtual Machines') };
}

test('the answer file holds no password, key or licence acceptance', () => {
  for (const system of ['win11', 'server2025']) {
    const text = answerFile({ system, computer: 'demo', account: 'tester' });
    assert.doesNotMatch(text, /password|productkey|accepteula|hideeulapage|autologon/i);
    assert.equal(text.includes('<Name>tester</Name>'), system === 'win11');
  }
});

test('only Microsoft addresses over https are fetched', async (t) => {
  for (const bad of ['http://www.microsoft.com/a', 'https://example.com/a.iso', 'https://microsoft.com.example.com/a', 'https://evilmicrosoft.com/a', 'https://u:p@www.microsoft.com/a', 'file:///c:/a'])
    assert.throws(() => microsoftAddress(bad), undefined, bad);
  const away = await setup(t, { fetcher: () => new Response(null, { status: 302, headers: { location: 'https://example.com/a.iso' } }) });
  assert.match((await away.machines(away.request)).error, /microsoft\.com/);
  assert.deepEqual(away.fetched, [LINK]);
  assert.deepEqual(await readdir(join(away.root, 'Media')), []);
});

test('media with the wrong checksum is deleted and nothing is made', async (t) => {
  const s = await setup(t);
  const r = await s.machines({ ...s.request, sha256: '0'.repeat(64) });
  assert.match(r.error, /checksum does not match/);
  assert.deepEqual(await readdir(join(s.root, 'Media')), []);
  assert.deepEqual(await readdir(s.root), ['Media']);
  assert.equal(s.calls.length, 0);
  await writeFile(join(s.dir, 'mine.iso'), MEDIA);
  assert.equal((await s.machines({ ...s.request, link: '', path: join(s.dir, 'mine.iso'), sha256: '1'.repeat(64) })).ok, false);
  assert.deepEqual(await readFile(join(s.dir, 'mine.iso')), MEDIA);
});

test('a machine is made, not started, never over another, and media is reused', async (t) => {
  const s = await setup(t);
  const made = await s.machines(s.request);
  assert.equal(made.ok, true, made.error);
  assert.deepEqual((await readdir(join(s.root, 'demo one'))).sort(), ['answers.iso', 'demo one.vmx']);
  const vmx = await readFile(made.value.path, 'utf8');
  assert.match(vmx, /guestOS = "windows11-64"/);
  assert.match(vmx, /memsize = "8192"/);
  assert.equal(s.calls.length, 1);
  assert.match(s.calls[0][0], /vmware-vdiskmanager\.exe$/);
  assert.deepEqual(s.calls[0][1].slice(0, 3), ['-c', '-s', '80GB']);
  assert.match((await s.machines(s.request)).error, /already there/);
  assert.equal((await s.machines({ ...s.request, name: 'demo-two' })).ok, true);
  assert.equal(s.fetched.length, 1);
});

test('bad choices and a failing disk tool leave no machine', async (t) => {
  const s = await setup(t, { run: async () => ({ ok: false, output: '', error: 'no room' }) });
  for (const change of [{ name: '..\\up' }, { name: 'a"b' }, { account: 'Administrator' }, { account: '<x>' }, { system: 'x' }, { cores: 1 }, { diskGb: 10 }, { sha256: 'short' }, { link: 'https://example.com/' }]) {
    assert.equal((await s.machines({ ...s.request, ...change })).ok, false, JSON.stringify(change));
  }
  assert.equal(s.fetched.length, 0);
  assert.match((await s.machines(s.request)).error, /virtual disk/);
  assert.deepEqual(await readdir(s.root), ['Media']);
});
