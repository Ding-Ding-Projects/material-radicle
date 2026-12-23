// The pre-made host account option of the deploy app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { createEngine } from '../src/core/engine.mjs';
import { createRegistry } from '../src/core/registry.mjs';
import { createSettings } from '../src/core/settings.mjs';
import { createSource } from '../src/core/source.mjs';
import { targets } from '../src/targets/index.mjs';
import { checkAccount, ownerRecord } from '../src/core/owner.mjs';
import { verifyPassword } from '../../server/src/auth-store.mjs';
import { fakeDocker, fakeFetch } from './fakes.mjs';

const PW = 'correct horse battery';

function setup() {
  const folder = mkdtempSync(join(tmpdir(), 'mrd-owner-'));
  writeFileSync(join(folder, 'source.tar.gz'), 'archive');
  writeFileSync(join(folder, 'source.json'), JSON.stringify({ commit: '0123456789abcdef', sha256: createHash('sha256').update('archive').digest('hex') }));
  const fake = fakeDocker();
  const events = [];
  const base = {
    dataDir: folder, settings: createSettings(join(folder, 's.json'), { downloads: folder }), registry: createRegistry(join(folder, 'i.json')),
    source: createSource(folder), run: fake.run, fetch: fakeFetch(), probe: async () => true,
    lan: () => [{ address: '192.168.1.10', name: 'Ethernet' }], resolve: async (h) => [h], env: { HOME: folder, USERPROFILE: folder, MRD_POLL_MS: '1' },
  };
  const engine = createEngine({ targets, base, emit: (e) => events.push(e) });
  const deploy = async (values) => {
    const planned = await engine.plan('docker-local', values);
    if (!planned.ok) return planned;
    await engine.deploy(planned.planId).finished;
    return events.filter((e) => ['result', 'failure', 'cancelled'].includes(e.type)).at(-1);
  };
  return { fake, events, deploy, folder };
}

test('the hash the deploy app makes is one the host accepts', async () => {
  const record = await ownerRecord({ accountName: 'swift', accountPassword: PW });
  assert.equal(record.username, 'swift');
  assert.equal(await verifyPassword(PW, record.password), true);
  assert.equal(await verifyPassword('wrong password!', record.password), false);
});

test('the option is checked before anything runs', () => {
  assert.equal(checkAccount({}), null);
  assert.throws(() => checkAccount({ premakeAccount: true, accountName: 'bad name', accountPassword: PW, accountPasswordAgain: PW }));
  assert.throws(() => checkAccount({ premakeAccount: true, accountName: 'ok', accountPassword: 'short', accountPasswordAgain: 'short' }));
  assert.throws(() => checkAccount({ premakeAccount: true, accountName: 'ok', accountPassword: PW, accountPasswordAgain: `${PW}x` }));
  assert.deepEqual(checkAccount({ premakeAccount: true, accountName: 'ok', accountPassword: PW, accountPasswordAgain: PW }), { username: 'ok' });
});

test('with the option on, the account goes into the volume before the host starts, and the password is nowhere', async () => {
  const t = setup();
  const end = await t.deploy({ premakeAccount: true, accountName: 'swift', accountPassword: PW, accountPasswordAgain: PW });
  assert.equal(end.type, 'result', JSON.stringify(end));
  const runs = t.fake.calls.filter((c) => c.args[0] === 'run');
  assert.equal(runs.length, 2);
  assert.ok(runs[0].args.includes('--rm'), 'the seed runs first');
  assert.ok(!runs[1].args.includes('--rm'), 'then the host');
  const input = JSON.parse(runs[0].input);
  assert.equal(input.username, 'swift');
  assert.equal(await verifyPassword(PW, input.password), true);
  for (const c of t.fake.calls) assert.ok(!c.args.join(' ').includes(PW), 'no password on a command line');
  assert.ok(!JSON.stringify(t.events).includes(PW), 'no password in events');
  assert.ok(!readFileSync(join(t.folder, 'i.json'), 'utf8').includes(PW), 'no password in the instance list');
  assert.equal(end.result.record.account, 'swift');
  assert.ok(end.result.notes.some((n) => (n.en ?? n).includes('Sign in as swift')));
});

test('with the option off, nothing is pre made and the owner note stays', async () => {
  const t = setup();
  const end = await t.deploy({});
  assert.equal(end.type, 'result');
  assert.equal(t.fake.calls.filter((c) => c.args[0] === 'run').length, 1);
  assert.ok(end.result.notes.some((n) => (n.en ?? n).includes('first account')));
});
