// The Docker targets against a fake engine that records every argument.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { createEngine } from '../src/core/engine.mjs';
import { createRegistry } from '../src/core/registry.mjs';
import { createSettings } from '../src/core/settings.mjs';
import { createSource } from '../src/core/source.mjs';
import { targets } from '../src/targets/index.mjs';
import { remoteQuote, sshArgs } from '../src/targets/docker-ssh/index.mjs';
import { fakeDocker, fakeFetch, DIGEST } from './fakes.mjs';

function setup({ docker = {}, reachable, lan = '192.168.1.10', onEvent } = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'mrd-docker-'));
  writeFileSync(join(folder, 'source.tar.gz'), 'archive');
  writeFileSync(join(folder, 'source.json'), JSON.stringify({ commit: '0123456789abcdef', sha256: createHash('sha256').update('archive').digest('hex') }));
  const fake = fakeDocker(docker);
  const events = [];
  const base = {
    dataDir: folder,
    settings: createSettings(join(folder, 's.json'), { downloads: folder }),
    registry: createRegistry(join(folder, 'i.json')),
    source: createSource(folder),
    run: fake.run,
    fetch: fakeFetch(reachable),
    probe: async () => true,
    lan: () => [{ address: lan, name: 'Ethernet' }],
    resolve: async (host) => [/^\d/.test(host) ? host : '192.168.1.20'],
    env: { HOME: folder, USERPROFILE: folder, MRD_POLL_MS: '1' },
  };
  const engine = createEngine({ targets, base, emit: (e) => { events.push(e); onEvent?.(e, engine); } });
  const deploy = async (values = {}, target = 'docker-local') => {
    const planned = await engine.plan(target, values);
    if (!planned.ok) return planned;
    await engine.deploy(planned.planId).finished;
    return events.filter((e) => ['result', 'failure', 'cancelled'].includes(e.type)).at(-1);
  };
  const act = async (id, name, options) => {
    await engine.action(id, name, options).finished;
    return events.filter((e) => e.job === 'action' && ['result', 'failure', 'cancelled'].includes(e.type)).at(-1);
  };
  const commands = () => fake.calls.map((c) => [c.tool, ...c.args].join(' '));
  return { engine, events, deploy, act, fake, base, commands, folder };
}

test('a local deployment pins the digest, labels what it makes and checks the address', async () => {
  const t = setup();
  const end = await t.deploy();
  assert.equal(end.type, 'result');
  assert.equal(end.result.url, 'http://192.168.1.10:8080');
  const record = end.result.record;
  assert.equal(record.status, 'ready');
  assert.equal(record.image, DIGEST);
  const run = t.fake.calls.find((c) => c.args[0] === 'run').args;
  assert.ok(run.includes(`dev.dingding.materialradicle.deploy.instance=${record.id}`));
  assert.ok(run.includes('8080:8080') && run.includes('8776:8776') && run.includes('material-radicle-data:/radicle'));
  assert.equal(run.at(-1), DIGEST);
  assert.match(end.result.notes.map((n) => n.en).join(' '), /first account created on a new host becomes its owner/);
});

test('a second instance gets its own name, ports and volume', async () => {
  const t = setup();
  await t.deploy();
  const second = (await t.deploy()).result.record;
  assert.equal(second.name, 'material-radicle-2');
  assert.deepEqual(second.ports, { web: 8081, peer: 8777 });
  assert.equal(second.volume, 'material-radicle-2-data');
  const clash = await t.deploy({ webPort: 8080 });
  assert.equal(clash.ok, false);
  assert.match(clash.failure.message.en, /already in use/);
});

test('a missing published image fails at that step and offers to build from source', async () => {
  const t = setup({ docker: { failPull: true } });
  const end = await t.deploy();
  assert.equal(end.type, 'failure');
  assert.equal(end.failure.step.id, 'image');
  assert.equal(end.failure.code, 1);
  assert.match(end.failure.command, /^docker pull /);
  assert.match(end.failure.tail.join(), /manifest unknown/);
  assert.deepEqual(end.failure.recovery[0].values, { imageSource: 'build' });
  assert.equal(t.base.registry.list().length, 0);
});

test('building from source streams the checked archive to docker build', async () => {
  const t = setup();
  const end = await t.deploy({ imageSource: 'build' });
  assert.equal(end.type, 'result');
  const build = t.fake.calls.find((c) => c.args[0] === 'build');
  assert.deepEqual(build.args, ['build', '-f', 'docker/Dockerfile', '-t', 'material-radicle:src-0123456789ab', '-']);
  assert.equal(build.inputFile, join(t.folder, 'source.tar.gz'));
  writeFileSync(join(t.folder, 'source.tar.gz'), 'tampered');
  assert.equal((await t.deploy({ imageSource: 'build' })).ok, false);
});

test('an unhealthy start is a failure, records the leftovers and can be removed', async () => {
  const t = setup({ docker: { unhealthy: () => true } });
  const planned = await t.engine.plan('docker-local', {});
  await t.engine.deploy(planned.planId).finished;
  const end = t.events.at(-1);
  assert.equal(end.type, 'failure');
  assert.equal(end.failure.step.id, 'health');
  assert.ok(end.failure.tail.length);
  assert.equal(end.left.length, 2);
  assert.equal(t.base.registry.list()[0].status, 'incomplete');
});

test('cancel during the download leaves nothing behind', async () => {
  const t = setup({ docker: { delay: 500 }, onEvent: (e, engine) => { if (e.type === 'step' && e.step.id === 'image' && e.step.state === 'running') setTimeout(() => engine.cancel(e.jobId), 10); } });
  const end = await t.deploy();
  assert.equal(end.type, 'cancelled');
  assert.deepEqual(end.left, []);
  assert.equal(t.base.registry.list().length, 0);
  assert.ok(!t.fake.calls.some((c) => c.args[0] === 'run'));
});

test('a blocked network address is said plainly', async () => {
  const t = setup({ reachable: (url) => url.hostname === '127.0.0.1' });
  const end = await t.deploy();
  assert.equal(end.result.url, 'http://127.0.0.1:8080');
  assert.match(end.result.notes[0].en, /Only this computer/);
});

test('a public address needs an explicit choice', async () => {
  const t = setup({ lan: '203.0.113.9' });
  const refused = await t.engine.plan('docker-local', {});
  assert.equal(refused.ok, false);
  assert.match(refused.failure.message.en, /public internet/);
  const allowed = await t.engine.plan('docker-local', { publicOk: true });
  assert.match(allowed.plan.warnings[0].en, /public internet/);
  const local = await t.deploy({ reach: 'local' });
  assert.ok(t.fake.calls.find((c) => c.args[0] === 'run').args.includes('127.0.0.1:8080:8080'));
  assert.equal(local.result.url, 'http://127.0.0.1:8080');
});

test('remove keeps the data unless asked, and never touches what it did not make', async () => {
  const t = setup();
  const { record } = (await t.deploy()).result;
  assert.deepEqual((await t.engine.removal(record.id)).data.map((d) => d.name), ['material-radicle-data']);
  await t.act(record.id, 'remove');
  assert.equal(t.base.registry.get(record.id).status, 'data-kept');
  assert.ok(t.fake.volumes.has('material-radicle-data'));
  await t.act(record.id, 'start');
  assert.equal(t.fake.containers.get('material-radicle').status, 'running');
  t.fake.containers.get('material-radicle').owner = 'someone-else';
  const refused = await t.act(record.id, 'remove', { deleteData: true });
  assert.equal(refused.type, 'failure');
  assert.ok(t.fake.containers.has('material-radicle'));
  t.fake.containers.get('material-radicle').owner = record.id;
  await t.act(record.id, 'remove', { deleteData: true });
  assert.equal(t.fake.volumes.size, 0);
  assert.equal(t.base.registry.list().length, 0);
});

test('an update that does not become healthy rolls back to the previous image', async () => {
  let bad = false;
  const t = setup({ docker: { unhealthy: (c) => bad && c.image !== 'old-image' } });
  const { record } = (await t.deploy()).result;
  t.base.registry.update(record.id, { image: 'old-image' });
  t.fake.containers.get(record.name).image = 'old-image';
  bad = true;
  const end = await t.act(record.id, 'update');
  assert.equal(end.type, 'failure');
  assert.match(end.failure.message.en, /previous version was restored/);
  assert.equal(t.fake.containers.get(record.name).image, 'old-image');
  assert.equal(t.fake.containers.size, 1);
  assert.equal(t.base.registry.get(record.id).image, 'old-image');
});

test('health reports the real answer', async () => {
  let up = true;
  const t = setup({ reachable: () => up });
  const { record } = (await t.deploy()).result;
  assert.equal((await t.engine.health(record.id)).ok, true);
  up = false;
  const down = await t.engine.health(record.id);
  assert.equal(down.ok, false);
  assert.ok(down.checkedAt);
});

test('ssh deployment quotes remote arguments and keeps host key checking on', async () => {
  assert.equal(remoteQuote("a'b; rm -rf /"), "'a'\\''b; rm -rf /'");
  const t = setup();
  const end = await t.deploy({ sshHost: '192.168.1.20', sshUser: 'admin' }, 'docker-ssh');
  assert.equal(end.type, 'result');
  assert.equal(end.result.url, 'http://192.168.1.20:8080');
  assert.equal(end.result.record.connection.sshUser, 'admin');
  const remote = t.commands().filter((c) => c.startsWith('ssh -o'));
  assert.ok(remote.length > 5);
  for (const c of remote) assert.match(c, /BatchMode=yes .*StrictHostKeyChecking=yes .*-- admin@192\.168\.1\.20 /);
  assert.ok(!t.commands().join('\n').includes('StrictHostKeyChecking=no'));
  assert.ok(remote.some((c) => c.includes("'{{.Server.Version}}'")));
});

test('ssh refuses a hostile host name before running anything', async () => {
  const t = setup();
  const refused = await t.engine.plan('docker-ssh', { sshHost: '-oProxyCommand=calc' }).catch((e) => e);
  assert.ok(refused instanceof Error || refused.ok === false);
  assert.equal(t.fake.calls.length, 0);
  assert.throws(() => sshArgs({ sshHost: 'a b' }, ['docker']));
});

test('a new host key is shown, and only a yes writes it', async () => {
  for (const yes of [false, true]) {
    const t = setup({ docker: { knownHost: false }, onEvent: (e, engine) => { if (e.type === 'confirm') { assert.match(e.question.facts[0], /SHA256:/); engine.answer(e.confirmId, yes); } } });
    const planned = await t.engine.plan('docker-ssh', { sshHost: 'box.lan' });
    assert.equal(planned.ok, yes);
    if (yes) assert.match(readFileSync(join(t.folder, '.ssh', 'known_hosts'), 'utf8'), /box\.lan ssh-ed25519/);
    else assert.ok(!t.commands().some((c) => c.includes(' docker ')));
  }
});

test('ssh with an address only on that machine gives a tunnel command, not a link', async () => {
  const t = setup();
  const end = await t.deploy({ sshHost: '192.168.1.20', reach: 'local' }, 'docker-ssh');
  assert.equal(end.result.url, undefined);
  assert.equal(end.result.ssh.command, 'ssh -L 8080:127.0.0.1:8080 192.168.1.20');
});

test('detect explains why Docker cannot be used', async () => {
  const t = setup({ docker: { engineDown: true } });
  const found = (await t.engine.detectAll()).find((x) => x.id === 'docker-local');
  assert.equal(found.available, false);
  assert.match(found.why.en, process.platform === 'linux' ? /service is not running/ : /engine is not running/);
});
