// Both AWS targets against a fake AWS account that records every argument. Nothing is contacted.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createEngine } from '../src/core/engine.mjs';
import { createRegistry } from '../src/core/registry.mjs';
import { createSettings } from '../src/core/settings.mjs';
import { targets } from '../src/targets/index.mjs';
import { containerTemplate } from '../src/targets/aws-container/template.mjs';
import { applianceTemplate } from '../src/targets/aws-appliance/template.mjs';
import { seedUserData, importPolicy } from '../src/targets/aws-appliance/image.mjs';
import { closeTunnels } from '../src/targets/aws-appliance/ssh.mjs';
import { fakeAws, fakeAwsFetch, ACCOUNT, COMMIT, IMAGE_DIGEST } from './fake-aws.mjs';

const realFetch = globalThis.fetch;
const folders = [];
after(() => { globalThis.fetch = realFetch; closeTunnels(); for (const f of folders) rmSync(f, { recursive: true, force: true }); });

function setup({ aws = {}, fetch: fetchOptions, confirm = () => true } = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'mrd-aws-'));
  folders.push(folder);
  const fake = fakeAws(aws);
  const web = fakeAwsFetch(fetchOptions);
  globalThis.fetch = web;
  const events = [];
  const questions = [];
  const base = {
    dataDir: folder,
    settings: createSettings(join(folder, 's.json'), { downloads: join(folder, 'downloads') }),
    registry: createRegistry(join(folder, 'i.json')),
    source: { info: () => ({ commit: COMMIT }) },
    run: fake.run,
    fetch: web,
    probe: async () => true,
    healthOptions: { timeout: 200, interval: 1 },
    platform: 'win32',
    env: { USERNAME: 'owner', ProgramFiles: folder, MRD_POLL_MS: '1' },
  };
  const engine = createEngine({
    targets,
    base,
    emit: (event) => {
      events.push(event);
      if (event.type !== 'confirm') return;
      questions.push(event.question);
      queueMicrotask(() => engine.answer(event.confirmId, confirm(event.question, questions.length)));
    },
  });
  const last = (job) => events.filter((e) => e.job === job && ['result', 'failure', 'cancelled'].includes(e.type)).at(-1);
  const values = (extra = {}) => ({ profile: 'default', account: ACCOUNT, region: 'us-east-1', name: 'material-radicle', ...extra });
  const deploy = async (target, extra) => {
    const planned = await engine.plan(target, values(extra));
    if (!planned.ok) return planned;
    const job = engine.deploy(planned.planId);
    await job.finished;
    return last('deploy');
  };
  const act = async (instance, name, options) => {
    await engine.action(instance, name, options).finished;
    return last('action');
  };
  return { folder, fake, web, base, engine, events, questions, values, deploy, act };
}

const container = (extra) => ({ access: 'my-address', ...extra });
const appliance = (extra) => ({ access: 'tunnel', size: 't3.small', dataGb: 20, ...extra });

test('every text a user sees from the AWS targets is in English and Cantonese', async () => {
  const t = setup();
  for (const id of ['aws-container', 'aws-appliance']) {
    const planned = await t.engine.plan(id, t.values(id === 'aws-container' ? container() : appliance()));
    assert.equal(planned.ok, true, JSON.stringify(planned));
    const texts = [...planned.plan.warnings, ...planned.plan.steps.map((s) => s.title), ...planned.plan.creates.flatMap((c) => [c.kind, c.cost]), ...(await t.engine.fields(id)).map((f) => f.label)];
    for (const text of texts) assert.ok(text?.en && /[\u4e00-\u9fff]/.test(text['zh-HK']), `${id}: ${JSON.stringify(text)}`);
  }
});

test('a plan creates nothing and needs a confirmed account', async () => {
  const t = setup();
  const wrong = await t.engine.plan('aws-container', t.values(container({ account: '999999999999' })));
  assert.equal(wrong.ok, false);
  assert.match(wrong.failure.message.en, /999999999999/);
  await assert.rejects(async () => t.engine.plan('aws-appliance', t.values(appliance({ account: '' }))));
  const right = await t.engine.plan('aws-appliance', t.values(appliance()));
  assert.equal(right.ok, true);
  assert.ok(t.fake.ops().every((op) => /^(sts|ec2 describe)/.test(op)), t.fake.ops().join());
});

test('public access has to be ticked, and is never the default', async () => {
  const t = setup();
  const fields = await t.engine.fields('aws-container');
  assert.equal(fields.find((f) => f.name === 'access').default, undefined);
  assert.equal((await t.engine.fields('aws-appliance')).find((f) => f.name === 'access').default, 'tunnel');
  await assert.rejects(async () => t.engine.plan('aws-appliance', t.values(appliance({ access: 'public' }))));
});

test('saying no at the confirmation creates nothing', async () => {
  for (const id of ['aws-container', 'aws-appliance']) {
    const t = setup({ confirm: () => false });
    const end = await t.deploy(id, id === 'aws-container' ? container() : appliance());
    assert.equal(end.type, 'failure');
    assert.ok(!t.fake.ops().some((op) => /create|import|register|cp|start-snapshot/.test(op)));
    assert.equal(t.base.registry.list().length, 0);
  }
});

test('the container deployment copies the image by digest, makes one stack and checks the address', async () => {
  const t = setup();
  const end = await t.deploy('aws-container', container());
  assert.equal(end.type, 'result', JSON.stringify(end.failure));
  assert.equal(end.result.url, 'http://mrd-lb.us-east-1.elb.example.test');
  const record = end.result.record;
  assert.equal(record.status, 'ready');
  assert.ok(record.image.endsWith(IMAGE_DIGEST));
  const create = t.fake.calls.find((c) => c.args[1] === 'create-stack').args;
  const parameters = Object.fromEntries(JSON.parse(create[create.indexOf('--parameters') + 1]).map((p) => [p.ParameterKey, p.ParameterValue]));
  assert.equal(parameters.AllowedCidr, '203.0.113.7/32');
  assert.equal(parameters.DesiredCount, '1');
  assert.ok(create.includes('--on-failure'));
  assert.ok(t.fake.calls.filter((c) => /aws/.test(c.tool) && c.args[0] === 'ecr').length >= 6);
});

test('a failed stack names the AWS reason and removal keeps the data unless asked', async () => {
  const bad = setup({ aws: { stackStatus: () => 'ROLLBACK_COMPLETE' } });
  const failed = await bad.deploy('aws-container', container());
  assert.equal(failed.type, 'failure');
  assert.match(failed.failure.tail.join(), /not authorized/);
  assert.equal(failed.left.length, 1);
  assert.equal(bad.base.registry.list()[0].status, 'incomplete');

  const t = setup();
  const { record } = (await t.deploy('aws-container', container())).result;
  await t.act(record.id, 'remove', {});
  assert.equal(t.base.registry.get(record.id).status, 'data-kept');
  assert.ok(!t.fake.ops().includes('efs delete-file-system'));
});

test('an unhealthy container update puts the previous image back', async () => {
  let state = 'healthy';
  const t = setup({ aws: { targetState: () => state } });
  const { record } = (await t.deploy('aws-container', container())).result;
  t.base.registry.update(record.id, { image: record.image.replace(/sha256:.*/, `sha256:${'0'.repeat(64)}`) });
  const before = t.fake.ops().filter((op) => op === 'cloudformation update-stack').length;
  state = 'unhealthy';
  const realNow = Date.now;
  let jumps = 0;
  Date.now = () => realNow() + (jumps++) * 60_000;
  try {
    const end = await t.act(record.id, 'update');
    assert.equal(end.type, 'failure');
    assert.match(end.failure.message.en, /put back/);
  } finally {
    Date.now = realNow;
  }
  assert.equal(t.fake.ops().filter((op) => op === 'cloudformation update-stack').length - before, 2);
});

test('the workflow action writes a file for review and nothing else', async () => {
  const t = setup();
  const { record } = (await t.deploy('aws-container', container())).result;
  const end = await t.act(record.id, 'workflow');
  assert.equal(end.type, 'result');
  const file = join(t.folder, 'downloads', `deploy-aws-${record.id}.yml`);
  assert.match(readFileSync(file, 'utf8'), /id-token: write/);
  assert.doesNotMatch(readFileSync(file, 'utf8'), /AWS_ACCESS_KEY_ID|secrets\.AWS/);
});

test('the appliance is imported, launched, logged into over SSH and reached through a tunnel', async () => {
  const t = setup();
  const end = await t.deploy('aws-appliance', appliance());
  assert.equal(end.type, 'result', JSON.stringify(end.failure));
  const record = end.result.record;
  assert.match(end.result.url, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.match(end.result.ssh.command, /^ssh -F ".*ssh_config" -L \d+:127\.0\.0\.1:8080 server$/);
  assert.equal(record.sshVerified, true);
  assert.equal(record.ip, '203.0.113.40');
  assert.equal(record.dataVolume, 'vol-0data');
  const create = t.fake.calls.find((c) => c.args[1] === 'create-stack').args;
  const parameters = Object.fromEntries(JSON.parse(create[create.indexOf('--parameters') + 1]).map((p) => [p.ParameterKey, p.ParameterValue]));
  assert.equal(parameters.SshCidr, '203.0.113.7/32');
  assert.equal(parameters.WebCidr, undefined);
  // The data disk must outlive the server, and the upload is deleted after the second question.
  assert.ok(t.fake.ops().includes('ec2 modify-instance-attribute'));
  assert.ok(t.fake.ops().includes('s3api delete-bucket'));
  assert.equal(t.fake.state.buckets.size + t.fake.state.roles.size, 0);
  assert.equal(t.questions.length, 2);
  assert.ok(!existsSync(join(t.folder, 'downloads', `mrd-${record.id}-material-radicle-appliance.img`)));
  // The private key never appears in an argument, the list or an event.
  const shown = JSON.stringify([t.fake.calls, t.base.registry.list(), t.events]);
  assert.ok(!shown.includes('fake private half'));
});

test('keeping the temporary upload is allowed and removal then deletes it', async () => {
  const t = setup({ confirm: (question) => !/temporary/.test(question.title.en) });
  const end = await t.deploy('aws-appliance', appliance());
  assert.equal(end.type, 'result');
  assert.equal(t.fake.state.buckets.size, 1);
  assert.ok(end.result.notes.some((n) => n.en.includes('was kept')));
  await t.act(end.result.record.id, 'remove', { deleteData: true });
  assert.equal(t.fake.state.buckets.size + t.fake.state.roles.size + t.fake.state.images.size + t.fake.state.volumes.size, 0);
  assert.equal(t.base.registry.list().length, 0);
});

test('removing the appliance keeps the data disk unless deleting it is chosen', async () => {
  const t = setup();
  const { record } = (await t.deploy('aws-appliance', appliance())).result;
  await t.act(record.id, 'remove', {});
  const kept = t.base.registry.get(record.id);
  assert.equal(kept.status, 'data-kept');
  assert.equal(t.fake.state.volumes.size, 1);
  assert.equal(t.fake.state.images.size + t.fake.state.snapshots.size, 0);
  assert.ok(!existsSync(record.folder));
  await t.act(record.id, 'remove', { deleteData: true });
  assert.equal(t.fake.state.volumes.size, 0);
  assert.equal(t.base.registry.list().length, 0);
});

test('a refused import and a dead SSH login are failures that leave a removable record', async () => {
  const refused = setup({ aws: { fail: { 'ec2 import-snapshot': 'An error occurred (InvalidParameter): Disk validation failed' } } });
  const first = await refused.deploy('aws-appliance', appliance());
  assert.equal(first.type, 'failure');
  assert.match(first.failure.message.en, /import/);
  assert.equal(first.left.length, 1);
  await refused.act(refused.base.registry.list()[0].id, 'remove', { deleteData: true });
  assert.equal(refused.fake.state.buckets.size + refused.fake.state.roles.size, 0);
  assert.equal(refused.base.registry.list().length, 0);

  const deaf = setup({ aws: { loginWorks: () => false } });
  const realNow = Date.now;
  let jumps = 0;
  Date.now = () => realNow() + (jumps++) * 60_000;
  let second;
  try {
    second = await deaf.deploy('aws-appliance', appliance());
  } finally {
    Date.now = realNow;
  }
  assert.equal(second.type, 'failure');
  assert.match(second.failure.message.en, /SSH login/);
  const record = deaf.base.registry.list()[0];
  assert.ok(!record.sshVerified);
  const terminal = await deaf.act(record.id, 'terminal');
  assert.equal(terminal.type, 'failure');
  assert.ok(!deaf.fake.calls.some((c) => c.tool === 'cmd.exe'));
});

test('cancelling during the upload stops and says what may be left', async () => {
  const t = setup({ aws: { delay: 2000 } });
  const planned = await t.engine.plan('aws-appliance', t.values(appliance()));
  const job = t.engine.deploy(planned.planId);
  const timer = setInterval(() => { if (t.fake.ops().includes('s3 cp')) { clearInterval(timer); t.engine.cancel(job.jobId); } }, 5);
  await job.finished;
  clearInterval(timer);
  const end = t.events.at(-1);
  assert.equal(end.type, 'cancelled');
  assert.equal(end.left.length, 1);
  assert.equal(t.base.registry.list()[0].status, 'incomplete');
  await t.act(t.base.registry.list()[0].id, 'remove', { deleteData: true });
  assert.equal(t.fake.state.buckets.size, 0);
});

test('appliance update swaps only the system disk and drops the old image', async () => {
  const t = setup();
  const { record } = (await t.deploy('aws-appliance', appliance())).result;
  t.web.state.tag = 'appliance-3-abcabcabcabc';
  const same = t.base.registry.get(record.id);
  t.base.registry.update(record.id, { version: 'appliance-1-000000000000' });
  const end = await t.act(record.id, 'update');
  assert.equal(end.type, 'result', JSON.stringify(end.failure));
  const after = t.base.registry.get(record.id);
  assert.equal(after.version, 'appliance-3-abcabcabcabc');
  assert.notEqual(after.sshHostKey, same.sshHostKey);
  assert.equal(t.fake.state.images.size, 1);
  assert.equal(t.fake.state.volumes.size, 1);
});

test('start, stop, logs, health and terminal work on a running appliance', async () => {
  const t = setup();
  const { record } = (await t.deploy('aws-appliance', appliance())).result;
  assert.equal((await t.engine.health(record.id)).ok, true);
  assert.match((await t.act(record.id, 'logs')).result.text, /Material Radicle/);
  await t.act(record.id, 'terminal');
  assert.ok(t.fake.calls.some((c) => c.tool === 'cmd.exe' && c.args[1] === 'start'));
  await t.act(record.id, 'stop');
  assert.equal((await t.engine.health(record.id)).ok, false);
  await t.act(record.id, 'start');
});

test('the sign-in panel calls list profiles, sign in, check and sign out without reading a key', async () => {
  const t = setup({ aws: { signedIn: false, kinds: { default: 'login', work: 'sso', old: 'keys' } } });
  const call = (name, args) => t.engine.call('aws-container', name, args);
  assert.deepEqual((await call('profiles')).profiles.map((p) => p.kind), ['login', 'sso', 'keys']);
  await assert.rejects(call('whoami', { profile: 'default', region: 'us-east-1' }));
  await assert.rejects(call('whoami', { profile: 'bad name;', region: 'us-east-1' }));
  await assert.rejects(call('signIn', { profile: 'old', region: 'us-east-1' }));
  await call('signIn', { profile: 'default', region: 'us-east-1' });
  let status = await call('signInStatus');
  while (status.running) status = await call('signInStatus');
  assert.equal(status.ok, true);
  assert.equal((await call('whoami', { profile: 'default', region: 'us-east-1' })).account, ACCOUNT);
  await call('signOut', { profile: 'default' });
  await assert.rejects(call('whoami', { profile: 'default', region: 'us-east-1' }));
});

test('templates keep the data, open only what was chosen and use no stored keys', () => {
  const closed = applianceTemplate({ id: 'ab', web: false }).Resources;
  assert.deepEqual(closed.Access.Properties.SecurityGroupIngress.map((r) => r.FromPort), [22]);
  assert.deepEqual(applianceTemplate({ id: 'ab', web: true }).Resources.Access.Properties.SecurityGroupIngress.map((r) => r.FromPort), [22, 8080]);
  assert.equal(closed.Server.Properties.MetadataOptions.HttpTokens, 'required');
  const efs = Object.values(containerTemplate({ id: 'ab', https: true }).Resources).find((r) => r.Type === 'AWS::EFS::FileSystem');
  assert.equal(efs.Properties.Encrypted, true);
  assert.match(efs.DeletionPolicy, /^Retain/);
  assert.match(seedUserData('ssh-ed25519 AAAA x'), /ssh_authorized_keys:\n {2}- ssh-ed25519 AAAA x\n/);
  assert.doesNotMatch(JSON.stringify(importPolicy('b')), /s3:\*/);
});

test('an appliance update asks before it adds anything billed', async () => {
  let allow = true;
  const t = setup({ confirm: () => allow });
  const { record } = (await t.deploy('aws-appliance', appliance())).result;
  t.web.state.tag = 'appliance-3-abcabcabcabc';
  t.base.registry.update(record.id, { version: 'appliance-1-000000000000' });
  const before = t.fake.ops().length;
  allow = false;
  const end = await t.act(record.id, 'update');
  assert.match(end.result.detail.en, /nothing was changed/);
  assert.ok(!t.fake.ops().slice(before).some((op) => /create|import|register|cp|start-snapshot|replace/.test(op)));
});

test('removing an interrupted deployment also deletes the snapshot of an import that had finished', async () => {
  const t = setup();
  const { record } = (await t.deploy('aws-appliance', appliance())).result;
  t.base.registry.update(record.id, { importTask: 'import-snap-0late' });
  await t.act(record.id, 'remove', { deleteData: true });
  assert.ok(t.fake.ops().includes('ec2 cancel-import-task'));
  assert.equal(t.fake.state.snapshots.size, 0);
});

test('the question before paying carries a dated bill in both languages, with no guessed amounts', async () => {
  for (const [id, values] of [['aws-container', container()], ['aws-appliance', appliance()]]) {
    let asked;
    const t = setup({ confirm: (question) => { asked = question; return false; } });
    await t.deploy(id, values);
    const bill = asked.bill;
    assert.equal(bill.account, t.values(values).account);
    assert.equal(bill.region, t.values(values).region);
    assert.match(bill.readOn, /^\d{4}-\d{2}-\d{2}$/);
    for (const row of bill.rows) {
      assert.ok(row.name.en && row.name['zh-HK'] && row.detail.en && row.url.startsWith('https://aws.amazon.com/'), JSON.stringify(row));
      assert.ok(row.amount === null || row.amount > 0);
    }
    assert.ok(bill.rows.some((row) => row.amount === null), 'usage charges have no amount');
    const sum = bill.rows.reduce((total, row) => total + (row.amount ?? 0), 0);
    assert.ok(Math.abs(bill.total - sum) < 0.01, `${bill.total} ${sum}`);
  }
});
