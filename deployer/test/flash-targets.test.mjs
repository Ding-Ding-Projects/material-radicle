// The USB drive and Raspberry Pi targets through the real engine, with made up drives, releases
// and writer. Nothing here opens a disk or reaches the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createEngine } from '../src/core/engine.mjs';
import { createRegistry } from '../src/core/registry.mjs';
import { getImage } from '../src/appliance/index.mjs';
import { drives, checkAddress, raspberryPiNeighbours } from '../src/targets/usb/common.mjs';
import { cardFiles } from '../src/targets/raspberry-pi/card.mjs';
import * as usb from '../src/targets/usb/index.mjs';
import * as pi from '../src/targets/raspberry-pi/index.mjs';
import { diskKey, protectedLetters } from '../src/targets/usb/flash.mjs';
import { disk, sampleDisks, fakeDrives, fakeReleases, sha } from './fakes-flash.mjs';

const piped = { skip: process.platform !== 'win32' && 'Windows named pipes' };
const temp = () => mkdtempSync(join(tmpdir(), 'mrd-flash-test-'));
const key = diskKey;

function engine({ fake = fakeDrives(), releases = fakeReleases(), health = () => false } = {}) {
  const folder = temp();
  const card = temp();
  writeFileSync(join(card, 'config.txt'), '');
  const events = [];
  const registry = createRegistry(join(folder, 'instances.json'));
  const fetchImpl = async (url, options) => (String(url).includes('/api/v1/node')
    ? (health(new URL(url)) ? new Response('{}') : Promise.reject(Object.assign(new TypeError('no'), { cause: { code: 'ECONNREFUSED' } })))
    : releases.fetchImpl(url, options));
  const made = createEngine({
    targets: [usb, pi],
    base: { run: fake.run, registry, fetch: fetchImpl, platform: 'win32', env: {}, bootRoot: () => card, settings: { get: () => ({ downloads: join(folder, 'downloads') }) }, resolve: async () => [] },
    emit: (event) => events.push(event),
  });
  return { made, events, registry, card, fake, folder };
}

async function run(world, id, values) {
  const planned = await world.made.plan(id, values);
  assert.ok(planned.ok, planned.failure && JSON.stringify(planned.failure.message));
  await world.made.deploy(planned.planId).finished;
  return { plan: planned.plan, end: world.events.at(-1) };
}

test('the image is downloaded, checked, unpacked and joined from parts', async () => {
  for (const split of [false, true]) {
    const releases = fakeReleases({ split });
    const folder = temp();
    const got = await getImage({ arch: 'x86_64', folder, fetchImpl: releases.fetchImpl });
    assert.equal(got.sha256, sha(releases.image));
    assert.equal(got.bytes, releases.image.length);
    assert.equal(got.version, 'appliance-12-0123456789ab');
    assert.ok(readFileSync(got.path).equals(releases.image));
    const arm = await getImage({ arch: 'arm64', folder, fetchImpl: releases.fetchImpl });
    assert.equal(arm.version, 'appliance-arm64-13-0123456789ab');
    assert.equal(arm.sha256, sha(releases.armImage));
  }
});

test('a damaged download is rejected and deleted', async () => {
  const releases = fakeReleases();
  for (const [url] of releases.files) if (url.endsWith('.qcow2')) releases.files.set(url, Buffer.from('not the image'));
  const folder = temp();
  await assert.rejects(getImage({ folder, fetchImpl: releases.fetchImpl }), /checksum/);
  assert.ok(!existsSync(join(folder, 'appliance-12-0123456789ab', 'material-radicle-appliance.img')));
});

test('built in and Windows disks are never listed, and the download drive is protected', async () => {
  const fake = fakeDrives();
  const list = await drives({ platform: 'win32', settings: { downloads: 'D:\\downloads' }, run: fake.run }, 12e9);
  assert.deepEqual(list.map((d) => d.number), [3, 4, 5]);
  assert.equal(list[0].tail, '7C21');
  const script = Buffer.from(fake.calls[0].args.at(-1), 'base64').toString('utf16le');
  assert.match(script, /Get-MrdReport @\((?:'[A-Z]',)*'D'/);
  assert.match(script, /\) 12000000000 \|/);
});

test('a plan needs a drive that can be used and its number typed', async () => {
  const world = engine();
  await assert.rejects(world.made.plan('usb', {}), /Drive: is needed/);
  for (const values of [{ disk: key(disk()), confirm: 'disk 4' }, { disk: key(sampleDisks()[3]), confirm: 'disk 5' }, { disk: 'nonsense', confirm: 'disk 3' }]) {
    assert.equal((await world.made.plan('usb', values)).ok, false, JSON.stringify(values));
  }
  const planned = await world.made.plan('usb', { disk: key(disk()), confirm: '  Disk   3 ' });
  assert.ok(planned.ok);
  assert.match(planned.plan.creates[0].name, /Disk 3, SanDisk Ultra, 32 GB, serial ending 7C21/);
  assert.match(planned.plan.warnings[0].en, /BACKUP \(E:\), 14 GB used/);
  assert.equal(world.fake.jobs.length, 0, 'planning writes nothing');
});

test('writing a USB drive: every step, the job the writer gets, and a record with no link yet', piped, async () => {
  const world = engine();
  const { end } = await run(world, 'usb', { disk: key(disk()), confirm: 'disk 3' });
  assert.equal(end.type, 'result', JSON.stringify(end.failure));
  const job = world.fake.jobs[0];
  assert.deepEqual(job.target, { kind: 'disk', number: 3, serial: 'AA00117C21', size: 32_000_000_000, bus: 'USB', model: 'SanDisk Ultra', table: '' });
  assert.equal(job.image.bytes, 8 * 65536);
  const last = new Map(world.events.filter((e) => e.type === 'step').map((e) => [e.step.id, e.step.state]));
  assert.deepEqual([...last], [['download', 'done'], ['check', 'done'], ['write', 'done'], ['verify', 'done']]);
  const [record] = world.registry.list();
  assert.equal(record.url, undefined);
  assert.equal(record.version, 'appliance-12-0123456789ab');
  assert.equal((await world.made.health(record.id)).pending, true);
  assert.equal((await world.made.removal(record.id)).data.length, 0);
});

test('a drive swapped between the plan and the write is refused before the writer starts', async () => {
  const world = engine();
  const planned = await world.made.plan('usb', { disk: key(disk()), confirm: 'disk 3' });
  world.fake.disks = [disk({ serial: 'SOMEONE-ELSE' })];
  await world.made.deploy(planned.planId).finished;
  assert.equal(world.events.at(-1).type, 'failure');
  assert.equal(world.fake.jobs.length, 0);
  assert.equal(world.registry.list().length, 0);
});

test('a refused Windows permission and a failed read back are reported honestly', piped, async () => {
  let world = engine({ fake: fakeDrives({ writer: 'denied' }) });
  let { end } = await run(world, 'usb', { disk: key(disk()), confirm: 'disk 3' });
  assert.equal(end.type, 'failure');
  assert.match(end.failure.message.en, /Nothing was erased/);
  assert.deepEqual(end.left, []);
  world = engine({ fake: fakeDrives({ writer: 'mismatch' }) });
  ({ end } = await run(world, 'usb', { disk: key(disk()), confirm: 'disk 3' }));
  assert.match(end.failure.message.en, /differs from the image.*erased and incomplete/);
  assert.match(end.left[0].en, /erased and incomplete/);
  assert.equal(world.registry.list().length, 0);
});

test('cancel while writing leaves a note that the drive is incomplete', piped, async () => {
  const world = engine({ fake: fakeDrives({ delay: 300 }) });
  const planned = await world.made.plan('usb', { disk: key(disk()), confirm: 'disk 3' });
  const job = world.made.deploy(planned.planId);
  while (!world.events.some((e) => e.type === 'log' && e.line === 'writer: erasing')) await new Promise((r) => setTimeout(r, 20));
  world.made.cancel(job.jobId);
  await job.finished;
  assert.equal(world.events.at(-1).type, 'cancelled');
  assert.match(world.events.at(-1).left[0].en, /incomplete/);
});

const wifi = { name: 'demo-pi', network: 'wifi', ssid: 'Home "net"', wifiPassword: 'open sesame 123' };

test('the card settings create no login and escape every value', () => {
  const files = cardFiles(wifi);
  const user = JSON.parse(files['user-data'].replace('#cloud-config\n', ''));
  assert.deepEqual(user.users, []);
  assert.equal(user.ssh_pwauth, false);
  assert.equal(user.hostname, 'demo-pi');
  assert.equal(JSON.parse(files['network-config']).wifis.wlan0['access-points']['Home "net"'].password, 'open sesame 123');
  assert.equal(JSON.parse(cardFiles({ name: 'a', network: 'cable' })['network-config']).wifis, undefined);
});

test('writing a Raspberry Pi card saves the settings on it and nowhere else', piped, async () => {
  const boot = [{ letter: 'F', label: 'system-boot', used: 1, size: 1, path: '', fs: 'FAT32' }];
  const world = engine({ fake: fakeDrives({ disks: [disk({ volumes: boot })] }) });
  const { plan, end } = await run(world, 'raspberry-pi', { ...wifi, disk: key(disk()), confirm: 'disk 3' });
  assert.equal(end.type, 'result', JSON.stringify(end.failure));
  assert.match(readFileSync(join(world.card, 'network-config'), 'utf8'), /open sesame 123/);
  const [record] = world.registry.list();
  assert.equal(record.hostName, 'demo-pi');
  assert.equal(record.version, 'appliance-arm64-13-0123456789ab');
  for (const text of [JSON.stringify(plan), JSON.stringify(world.events), JSON.stringify(record)]) assert.doesNotMatch(text, /open sesame/);
});

test('the Raspberry Pi card is off until an ARM image is published', async () => {
  const world = engine({ releases: fakeReleases({ arm64: false }) });
  const found = (await world.made.detectAll()).find((t) => t.id === 'raspberry-pi');
  assert.equal(found.available, false);
  assert.match(found.why.en, /No Raspberry Pi image/);
});

test('an address counts only when the host answers there, and only local addresses are tried', async () => {
  const world = engine({ health: (url) => url.hostname === '192.168.1.40' });
  const record = world.registry.add({ target: 'usb', name: 'x' });
  assert.equal((await world.made.call('usb', 'check', { address: '192.168.1.41', id: record.id })).ok, false);
  assert.equal(world.registry.get(record.id).url, undefined);
  assert.equal((await world.made.call('usb', 'check', { address: 'http://192.168.1.40:8080/', id: record.id })).ok, true);
  assert.equal(world.registry.get(record.id).url, 'http://192.168.1.40:8080');
  for (const address of ['8.8.8.8', 'example.com', 'a b', '192.168.1.40@evil', 'file:///x', '']) {
    await assert.rejects(checkAddress({}, { address }), /your own network/, address);
  }
});

test('only Raspberry Pi network cards are picked from the known neighbours', () => {
  const arp = `Interface: 192.168.1.10 --- 0x5\r\n  Internet Address      Physical Address      Type\r\n  192.168.1.1           aa-bb-cc-dd-ee-ff     dynamic\r\n  192.168.1.57          d8-3a-dd-01-02-03     dynamic\r\n  192.168.1.58          B8-27-EB-01-02-03     dynamic\r\n`;
  assert.deepEqual(raspberryPiNeighbours(arp), ['192.168.1.57', '192.168.1.58']);
});

test('a stick with the same serial and size but other partitions is not the chosen one', () => {
  assert.notEqual(diskKey(disk({ serial: '', table: 'a' })), diskKey(disk({ serial: '', table: 'b' })));
  assert.notEqual(diskKey(disk({ serial: '' })), diskKey(disk({ serial: '', model: 'Other' })));
});

test('the drives holding the download, the app and its data are all protected', () => {
  const letters = protectedLetters({ settings: { downloads: 'D:\\downloads' }, dataDir: 'G:\\data' });
  assert.ok(letters.includes('D') && letters.includes('G'), letters.join());
});

test('a number is never accepted as a host name, since it could point anywhere', async () => {
  const world = engine({ health: () => true });
  for (const address of ['134744072', '0x08080808', '8.8.8.8', '10.1.1', 'example.com']) {
    await assert.rejects(world.made.call('usb', 'check', { address }), /own network/, address);
  }
  for (const address of ['10.1.2.3', '172.16.0.9', 'demo-pi', 'demo-pi.local']) assert.equal((await world.made.call('usb', 'check', { address })).ok, true, address);
});
