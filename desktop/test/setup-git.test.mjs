import test from 'node:test';
import assert from 'node:assert/strict';
import { gitVersion, installGitLinux } from '../src/setup.mjs';

test('Git older than 2.47 is not new enough for Radicle', async () => {
  assert.deepEqual(await gitVersion(async () => 'git version 2.43.0\n'), { found: '2.43', ok: false });
  assert.deepEqual(await gitVersion(async () => 'git version 2.47.1\n'), { found: '2.47', ok: true });
  assert.deepEqual(await gitVersion(async () => ''), { found: null, ok: false });
});

test('a newer Git is installed through pkexec, from the Git maintainers on Ubuntu', async () => {
  const calls = [];
  const r = await installGitLinux(async (args) => { calls.push(args.join(' ')); return 0; }, (c) => ['pkexec', 'add-apt-repository', 'apt-get'].includes(c));
  assert.equal(r.ok, true);
  assert.deepEqual(calls, ['add-apt-repository -y ppa:git-core/ppa', 'apt-get update', 'apt-get install -y git']);
  const refused = await installGitLinux(async () => 126, (c) => ['pkexec', 'dnf'].includes(c));
  assert.equal(refused.ok, false);
  assert.match(refused.error, /not accepted/);
});
