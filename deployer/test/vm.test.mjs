// The VMware and VirtualBox targets against fake vmrun and VBoxManage that keep their own state.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { createEngine } from '../src/core/engine.mjs';
import { createRegistry } from '../src/core/registry.mjs';
import { createSettings } from '../src/core/settings.mjs';
import { StepError, CancelledError } from '../src/core/errors.mjs';
import { targets } from '../src/targets/index.mjs';
import { fakeFetch } from './fakes.mjs';
import { qcow2Fixture } from './qcow2-fixture.mjs';

const disk = qcow2Fixture();
const sha = createHash('sha256').update(disk).digest('hex');
const releaseOf = (n) => ({ tag_name: `appliance-${n}-${String(n).repeat(12).slice(0, 12)}`, assets: ['material-radicle-appliance.qcow2', 'APPLIANCE-SHA256SUMS.txt'].map((name) => ({ name, size: disk.length, browser_download_url: `https://example.test/${n}/${name}` })) });
const releases = [releaseOf(1)];
const realFetch = globalThis.fetch;
test.before(() => {
  globalThis.fetch = async (url) => {
    const name = String(url).split('/').pop();
    if (name === 'material-radicle-appliance.qcow2') return new Response(disk);
    if (name === 'APPLIANCE-SHA256SUMS.txt') return new Response(`${sha}  material-radicle-appliance.qcow2\n`);
    return new Response(JSON.stringify(releases));
  };
});
test.after(() => { globalThis.fetch = realFetch; });

const say = (stdout = '', code = 0) => ({ code, stdout, stderr: '', lines: stdout.split('\n').filter(Boolean) });

// Writes what a booted appliance writes on its serial console.
const BOOTED = 'MRD-DATA mounted\r\nMRD-ADDRESS 192.168.171.128 \r\n';
const boot = (folder, serial = BOOTED) => writeFileSync(join(folder, 'console.log'), serial);

function fakeHypervisor({ broken = () => false, foreign, serial, refuse, noArp, onVbox } = {}) {
  const calls = [];
  const running = new Set();
  const vbox = new Map();
  const run = async (tool, args, opts = {}) => {
    calls.push({ tool: basename(tool), args });
    if (opts.signal?.aborted) throw new CancelledError();
    const fail = (out) => {
      if (!opts.allowFail) throw new StepError(`${basename(tool)} failed with exit code 255.`, { code: 255, tail: [out] });
      return say(out, 255);
    };
    if (tool === 'arp') {
      if (noArp) throw Object.assign(new StepError('arp is not installed or not on PATH.'), { missing: true });
      return say('');
    }
    if (basename(tool) === 'vmrun.exe') {
      if (!args.length) return say('vmrun version 1.17.0 build-1', 255);
      const [, , verb, vmx, mode] = args;
      if (verb === 'list') return say(`Total running VMs: ${running.size}\n${[...running].join('\n')}`);
      if (verb === 'start') {
        const text = readFileSync(vmx, 'utf8');
        const system = text.match(/sata0:0\.fileName = "(.*)"/)[1];
        if (broken(system)) return fail('Error: unable to start');
        // VMware rewrites the file with Windows line endings.
        writeFileSync(vmx, text.replace(/\r?\n/g, '\r\n'));
        running.add(vmx);
        boot(dirname(vmx), serial);
        return say('');
      }
      if (verb === 'setPortForwarding') return args[5] === refuse ? fail('Error') : say('');
      if (verb === 'deletePortForwarding') return say('');
      // No guest tools, so only a hard stop works.
      if (verb === 'stop') { if (mode === 'soft') return fail('Error: VMware Tools are not running'); running.delete(vmx); return say(''); }
      return fail('Error');
    }
    // VBoxManage
    const [verb, name] = args;
    onVbox?.(verb);
    if (opts.signal?.aborted) throw new CancelledError();
    if (verb === '--version') return say('7.1.4r165100\n');
    if (verb === 'list') return say('Name:            Ethernet\nGUID: x\n\nName:            Wi-Fi\n');
    if (verb === 'createvm') { vbox.set(args[2], { folder: join(args[6], args[2]), state: 'poweroff' }); return say(''); }
    if (verb === 'showvminfo') {
      const vm = vbox.get(name);
      return vm ? say(`name="${name}"\nCfgFile="${join(vm.folder, `${name}.vbox`).replaceAll('\\', '\\\\')}"\nVMState="${vm.state}"\n`) : fail('not found');
    }
    if (verb === 'startvm') { vbox.get(name).state = 'running'; boot(vbox.get(name).folder, serial); return say(''); }
    if (verb === 'controlvm') { vbox.get(name).state = 'poweroff'; return say(''); }
    if (verb === 'unregistervm') { vbox.delete(name); return say(''); }
    return say('');
  };
  if (foreign) vbox.set(foreign, { folder: join(tmpdir(), 'somebody-else'), state: 'running' });
  return { run, calls, running, vbox };
}

function setup({ hypervisor = {}, reachable, yes = true, onEvent } = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'mrd-vm-'));
  for (const [dir, exe] of [['VMware/VMware Workstation', 'vmrun.exe'], ['Oracle/VirtualBox', 'VBoxManage.exe']]) {
    mkdirSync(join(folder, dir), { recursive: true });
    writeFileSync(join(folder, dir, exe), '');
  }
  const fake = fakeHypervisor(hypervisor);
  const events = [];
  const base = {
    dataDir: folder,
    settings: createSettings(join(folder, 's.json'), { downloads: join(folder, 'downloads') }),
    registry: createRegistry(join(folder, 'i.json')),
    source: { info: () => null },
    run: fake.run,
    fetch: fakeFetch(reachable),
    probe: async () => true,
    lan: () => [{ address: '192.168.1.10', name: 'Ethernet' }],
    env: { 'ProgramFiles(x86)': folder, ProgramFiles: folder, ProgramData: folder, MRD_POLL_MS: '1', MRD_WAIT_MS: '50' },
  };
  const engine = createEngine({ targets, base, emit: (e) => {
    events.push(e);
    if (e.type === 'confirm') queueMicrotask(() => engine.answer(e.confirmId, typeof yes === 'function' ? yes(e.question) : yes));
    onEvent?.(e, engine);
  } });
  const end = () => events.filter((e) => ['result', 'failure', 'cancelled'].includes(e.type)).at(-1);
  const deploy = async (target = 'vmware', values = {}) => {
    const planned = await engine.plan(target, { name: 'mrd-vm', ...values });
    if (!planned.ok) return planned;
    await engine.deploy(planned.planId).finished;
    return end();
  };
  const act = async (id, name, options) => { await engine.action(id, name, options).finished; return end(); };
  const machine = join(folder, 'vms', 'mrd-vm');
  return { engine, events, deploy, act, fake, base, folder, machine };
}

test('a VMware deployment makes its own machine, waits for an answer and records it', async () => {
  const t = setup();
  const end = await t.deploy();
  assert.equal(end.type, 'result');
  assert.equal(end.result.url, 'http://192.168.171.128:8080');
  assert.equal(end.result.record.status, 'ready');
  assert.equal(end.result.record.dataMounted, true);
  assert.match(readFileSync(join(t.machine, 'mrd-vm.vmx'), 'utf8'), /ethernet0\.connectionType = "bridged"/);
  for (const file of ['system-appliance-1-111111111111.vmdk', 'data.vmdk', 'seed.iso', 'material-radicle-deploy.json']) assert.ok(existsSync(join(t.machine, file)), file);
  const start = t.fake.calls.find((c) => c.args[2] === 'start').args;
  assert.deepEqual(start, ['-T', 'ws', 'start', join(t.machine, 'mrd-vm.vmx'), 'nogui']);
  assert.match(end.result.notes.map((n) => n.en).join(' '), /first account/);
});

test('a machine that never answers is a failure that says what is left, not a success', async () => {
  const t = setup({ reachable: () => false });
  const end = await t.deploy();
  assert.equal(end.type, 'failure');
  assert.match(end.failure.message.en, /did not answer/);
  assert.ok(end.left.some((x) => /may still be running/.test(x.en)));
  assert.equal(t.engine.instances()[0].status, 'incomplete');
});

test('cancel while waiting leaves a removable instance, and remove cleans it up', async () => {
  const t = setup({ reachable: () => false, onEvent: (e, engine) => { if (e.type === 'step' && e.step.id === 'check' && e.step.state === 'running') engine.cancel(e.jobId); } });
  const end = await t.deploy();
  assert.equal(end.type, 'cancelled');
  const [item] = t.engine.instances();
  const removed = await t.act(item.id, 'remove', { deleteData: true });
  assert.equal(removed.type, 'result');
  assert.equal(t.engine.instances().length, 0);
  assert.ok(!existsSync(t.machine));
  assert.equal(t.fake.running.size, 0);
});

test('stop asks before pulling the plug, and saying no leaves the machine running', async () => {
  const t = setup({ yes: false });
  await t.deploy();
  const [item] = t.engine.instances();
  const end = await t.act(item.id, 'stop');
  assert.equal(end.type, 'failure');
  assert.equal(t.fake.running.size, 1);
});

test('remove keeps the data disk unless asked, start makes the machine again, strangers stay', async () => {
  const t = setup();
  await t.deploy();
  writeFileSync(join(t.machine, 'my-notes.txt'), 'mine');
  const [item] = t.engine.instances();
  await t.act(item.id, 'remove', { deleteData: false });
  assert.equal(t.engine.instances()[0].status, 'data-kept');
  assert.deepEqual(readdirSync(t.machine).sort(), ['data.vmdk', 'material-radicle-deploy.json', 'my-notes.txt']);
  const again = await t.act(item.id, 'start');
  assert.equal(again.type, 'result');
  assert.equal(t.engine.instances()[0].status, 'ready');
  await t.act(item.id, 'remove', { deleteData: true });
  assert.deepEqual(readdirSync(t.machine), ['my-notes.txt']);
});

test('a folder without the note of this app is never touched', async () => {
  const t = setup();
  await t.deploy();
  writeFileSync(join(t.machine, 'material-radicle-deploy.json'), '{"id":"other"}');
  const [item] = t.engine.instances();
  const end = await t.act(item.id, 'remove', { deleteData: true });
  assert.equal(end.type, 'failure');
  assert.ok(existsSync(join(t.machine, 'data.vmdk')));
});

test('update swaps only the system disk, even after VMware rewrote the settings file', async () => {
  releases.splice(0, releases.length, releaseOf(1));
  const t = setup();
  await t.deploy();
  const data = readFileSync(join(t.machine, 'data.vmdk'));
  releases.unshift(releaseOf(2));
  const [item] = t.engine.instances();
  const end = await t.act(item.id, 'update');
  releases.shift();
  assert.equal(end.type, 'result');
  assert.match(readFileSync(join(t.machine, 'mrd-vm.vmx'), 'utf8'), /sata0:0\.fileName = "system-appliance-2-222222222222\.vmdk"/);
  assert.ok(!existsSync(join(t.machine, 'system-appliance-1-111111111111.vmdk')));
  assert.ok(readFileSync(join(t.machine, 'data.vmdk')).equals(data));
  assert.equal(t.engine.instances()[0].tag, 'appliance-2-222222222222');
});

test('an update that does not start puts the old system disk back', async () => {
  const t = setup({ hypervisor: { broken: (system) => system.includes('appliance-2-') } });
  await t.deploy();
  releases.unshift(releaseOf(2));
  const [item] = t.engine.instances();
  const end = await t.act(item.id, 'update');
  releases.shift();
  assert.equal(end.type, 'failure');
  assert.match(readFileSync(join(t.machine, 'mrd-vm.vmx'), 'utf8'), /system-appliance-1-111111111111\.vmdk/);
  assert.ok(existsSync(join(t.machine, 'system-appliance-1-111111111111.vmdk')));
  assert.ok(!existsSync(join(t.machine, 'system-appliance-2-222222222222.vmdk')));
  assert.equal(t.fake.running.size, 1);
  assert.equal(t.engine.instances()[0].tag, 'appliance-1-111111111111');
});

test('VirtualBox gets NAT port forwards bound to this computer only, and removes its own machine', async () => {
  const t = setup();
  const end = await t.deploy('virtualbox', { network: 'nat' });
  assert.equal(end.type, 'result');
  assert.equal(end.result.url, 'http://127.0.0.1:8080');
  const modify = t.fake.calls.find((c) => c.args[0] === 'modifyvm').args;
  assert.ok(modify.includes('web,tcp,127.0.0.1,8080,,8080'));
  const [item] = t.engine.instances();
  assert.equal((await t.act(item.id, 'remove', { deleteData: true })).type, 'result');
  assert.equal(t.fake.vbox.size, 0);
});

test('a VirtualBox machine of the same name in another folder is never stopped or unregistered', async () => {
  const t = setup();
  await t.deploy('virtualbox', { network: 'nat' });
  t.fake.vbox.set('mrd-vm', { folder: join(t.folder, 'somebody-else'), state: 'running' });
  const [item] = t.engine.instances();
  await t.act(item.id, 'remove', { deleteData: true });
  assert.equal(t.fake.vbox.get('mrd-vm').state, 'running');
  assert.ok(!t.fake.calls.some((c) => c.args[0] === 'unregistervm' || (c.args[0] === 'controlvm')));
});

test('the options screen learns which programs are installed and how much room there is', async () => {
  const t = setup();
  const programs = await t.engine.call('vmware', 'programs', {});
  assert.deepEqual(programs.map((p) => [p.id, p.found]), [['vmware', true], ['virtualbox', true]]);
  const space = await t.engine.call('vmware', 'space', {});
  assert.ok(space.free > 0 && space.needed > space.download);
});

test('a data disk that fails is reported at once, not after the whole wait', async () => {
  const t = setup({ reachable: () => false, hypervisor: { serial: 'MRD-DATA failed\r\nMRD-ADDRESS 192.168.171.128\r\n' } });
  t.base.env.MRD_WAIT_MS = '600000';
  const end = await t.deploy();
  assert.equal(end.type, 'failure');
  assert.match(end.failure.message.en, /data disk/);
});

test('a machine that answers only later still records its data disk, so it can be updated', async () => {
  let up = false;
  const t = setup({ reachable: () => up });
  assert.equal((await t.deploy()).type, 'failure');
  up = true;
  const [item] = t.engine.instances();
  assert.equal((await t.act(item.id, 'start')).type, 'result');
  assert.equal(t.engine.instances()[0].dataMounted, true);
});

test('updating a stopped machine that will not shut down again still records the new disk', async () => {
  releases.splice(0, releases.length, releaseOf(1));
  const t = setup({ yes: (question) => !/Power/.test(question.title.en) });
  await t.deploy();
  t.fake.running.clear();
  releases.unshift(releaseOf(2));
  const [item] = t.engine.instances();
  const end = await t.act(item.id, 'update');
  releases.shift();
  assert.equal(end.type, 'result');
  assert.match(end.result.detail.en, /still running/);
  assert.equal(t.engine.instances()[0].tag, 'appliance-2-222222222222');
  assert.equal(t.engine.instances()[0].system, 'system-appliance-2-222222222222.vmdk');
});

test('forwarded ports must differ, and ports of a stopped machine stay taken', async () => {
  const t = setup();
  const same = await t.deploy('virtualbox', { network: 'nat', webPort: 9000, peerPort: 9000 });
  assert.equal(same.ok, false);
  assert.match(same.failure.message.en, /must be different/);
  assert.equal((await t.deploy('virtualbox', { network: 'nat' })).type, 'result');
  t.fake.vbox.get('mrd-vm').state = 'poweroff';
  const second = await t.deploy('virtualbox', { name: 'mrd-two', network: 'nat' });
  assert.equal(second.ok, false);
  assert.match(second.failure.message.en, /Port 8080 is already in use/);
});

test('the VMware forward ports are not recorded for a bridged machine', async () => {
  const t = setup();
  const end = await t.deploy('vmware', { network: 'bridged', shareForward: true, webPort: 9000 });
  assert.equal(end.type, 'result');
  assert.equal(end.result.record.webPort, undefined);
  assert.equal(end.result.record.shareForward, false);
});

test('a half forwarded VMware machine still has its one forward taken away again', async () => {
  const t = setup({ hypervisor: { refuse: '8776' } });
  const end = await t.deploy('vmware', { network: 'nat', shareForward: true });
  assert.equal(end.result.record.published, true);
  const [item] = t.engine.instances();
  await t.act(item.id, 'remove', { deleteData: false });
  assert.ok(t.fake.calls.some((c) => c.args[2] === 'deletePortForwarding' && c.args[5] === '8080'));
  const before = t.fake.calls.length;
  assert.equal((await t.act(item.id, 'start')).type, 'result');
  assert.ok(t.fake.calls.slice(before).some((c) => c.args[2] === 'setPortForwarding'), 'the forward is made again');
});

test('cancel while the machine is made again leaves nothing registered to block the next start', async () => {
  let cancelOn = false;
  const t = setup({ hypervisor: { onVbox: (verb) => { if (cancelOn && verb === 'modifyvm') { cancelOn = false; for (const e of t.events.slice().reverse()) if (e.jobId) return t.engine.cancel(e.jobId); } } } });
  await t.deploy('virtualbox', { network: 'nat' });
  const [item] = t.engine.instances();
  await t.act(item.id, 'remove', { deleteData: false });
  cancelOn = true;
  const job = t.engine.action(item.id, 'start');
  t.events.push({ jobId: job.jobId });
  await job.finished;
  assert.equal(t.fake.vbox.size, 0);
  assert.equal((await t.act(item.id, 'start')).type, 'result');
});

test('an instance whose folder never got its note can still be removed', async () => {
  const t = setup();
  await t.deploy();
  const [item] = t.engine.instances();
  const empty = join(t.folder, 'empty');
  mkdirSync(empty);
  t.base.registry.update(item.id, { folder: empty });
  assert.equal((await t.act(item.id, 'remove', { deleteData: true })).type, 'result');
  assert.equal(t.engine.instances().length, 0);
});

test('a computer without arp still gets a plain timeout, not a missing tool error', async () => {
  const t = setup({ reachable: () => false, hypervisor: { serial: 'booting\r\n', noArp: true } });
  const end = await t.deploy();
  assert.match(end.failure.message.en, /did not answer|stopped before/);
});
