// The machine tools: real files in a temporary folder, and a stand-in for every outside program,
// so no machine is started, nothing is attached and no permission prompt appears.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMachines } from '../src/machines/index.mjs';
import { attachCommand } from '../src/machines/disks.mjs';

async function folder(t) {
  const dir = await mkdtemp(join(tmpdir(), 'mr-machines-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
const decode = (args) => Buffer.from(args.at(-1), 'base64').toString('utf16le');

test('a new VHD is written with valid checksums and reads back', async (t) => {
  const dir = await folder(t);
  const machines = createMachines({ platform: 'win32', appData: dir, documents: dir });
  const path = join(dir, 'demo.vhd');
  const made = await machines({ op: 'disk-create', folder: dir, name: 'demo', gigabytes: 4 });
  assert.equal(made.ok, true, made.error);
  assert.deepEqual([made.value.kind, made.value.size, made.value.grows], ['VHD', 4 * 1024 ** 3, true]);
  const bytes = await readFile(path);
  for (const [start, length, at] of [[0, 512, 64], [512, 1024, 36], [bytes.length - 512, 512, 64]]) {
    const part = Buffer.from(bytes.subarray(start, start + length));
    const stated = part.readUInt32BE(at);
    part.writeUInt32BE(0, at);
    assert.equal(~part.reduce((n, x) => n + x, 0) >>> 0, stated);
  }
  assert.equal((await machines({ op: 'disk-create', folder: dir, name: 'demo.vhd', gigabytes: 4 })).error, 'A file with that name is already there.');
  assert.equal((await machines({ op: 'disk-create', folder: dir, name: 'big', gigabytes: 3000 })).ok, false);
  assert.equal((await machines({ op: 'disk-list', folder: dir })).value.length, 1);
});

test('files that only look like images are called unknown', async (t) => {
  const dir = await folder(t);
  await writeFile(join(dir, 'a.iso'), 'not an image');
  await writeFile(join(dir, 'b.vhdx'), 'not an image');
  await writeFile(join(dir, 'c.txt'), 'x');
  const machines = createMachines({ platform: 'win32', appData: dir, documents: dir });
  assert.deepEqual((await machines({ op: 'disk-list', folder: dir })).value.map((d) => d.kind), ['unknown', 'unknown']);
});

test('attaching a VHD goes through the Windows prompt and a refusal is not success', async (t) => {
  const dir = await folder(t);
  const calls = [];
  const run = async (file, args) => {
    calls.push(decode(args));
    return calls.at(-1).includes('Get-DiskImage') ? { ok: true, output: 'False\r\n' } : { ok: false, output: '', error: 'canceled' };
  };
  const machines = createMachines({ run, platform: 'win32', appData: dir, documents: dir });
  const path = join(dir, "it's here.vhd");
  await machines({ op: 'disk-create', folder: dir, name: "it's here", gigabytes: 1 });
  const r = await machines({ op: 'disk-attach', path });
  assert.equal(r.value.ok, false);
  assert.equal(r.value.attached, false);
  assert.match(calls[0], /-Verb RunAs/);
  assert.match(attachCommand(path, true).shown, /it''s here\.vhd'/);
  assert.equal(attachCommand('D:\\x.iso', true).elevated, false);
});

test('a new disk stays in its folder, and nothing but an ordinary full path is touched', async (t) => {
  const dir = await folder(t);
  const calls = [];
  const machines = createMachines({ run: async (...a) => { calls.push(a); return { ok: true, output: '' }; }, platform: 'win32', appData: dir, documents: dir });
  for (const name of ['..\\up', '../up', 'a:stream', 'NUL', 'com1.x', 'end.', '', 'a|b']) {
    const r = await machines({ op: 'disk-create', folder: dir, name, gigabytes: 1 });
    assert.equal(r.ok, false, name);
    assert.ok(r.errorZh, name);
  }
  for (const bad of ['demo', '\\\\.\\PhysicalDrive0', '\\\\?\\C:\\x']) {
    assert.equal((await machines({ op: 'disk-create', folder: bad, name: 'd', gigabytes: 1 })).ok, false, bad);
  }
  for (const path of ['relative.vhd', '\\\\.\\x.vhd']) {
    assert.equal((await machines({ op: 'disk-attach', path })).ok, false, path);
    assert.equal((await machines({ op: 'disk-detach', path })).ok, false, path);
  }
  assert.equal(calls.length, 0);
  assert.equal((await machines({ op: 'disk-list', folder: dir })).value.length, 0);
});

test('a damaged header is unknown, not a crash', async (t) => {
  const dir = await folder(t);
  const bytes = Buffer.alloc(0x30000 + 12);
  bytes.write('vhdxfile');
  bytes.write('regi', 0x30000);
  bytes.writeUInt32LE(50, 0x30008);
  await writeFile(join(dir, 'cut.vhdx'), bytes);
  const machines = createMachines({ platform: 'win32', appData: dir, documents: dir });
  assert.equal((await machines({ op: 'disk-inspect', path: join(dir, 'cut.vhdx') })).value.kind, 'unknown');
});

test('only machines found on this computer are driven, with argument lists', async (t) => {
  const dir = await folder(t);
  await mkdir(join(dir, 'Virtual Machines', 'demo'), { recursive: true });
  const vmx = join(dir, 'Virtual Machines', 'demo', 'demo.vmx');
  await writeFile(vmx, 'displayName = "demo-one"\r\nmemsize = "4096"\r\nnumvcpus = "2"\r\n');
  const calls = [];
  const run = async (file, args) => { calls.push(args); return { ok: true, output: args[2] === 'list' ? `Total running VMs: 1\r\n${vmx}\r\n` : '' }; };
  const machines = createMachines({ run, platform: 'win32', appData: dir, documents: dir, vmrun: () => 'vmrun.exe' });
  const list = (await machines({ op: 'vm-list' })).value;
  assert.deepEqual(list.map((m) => [m.name, m.running, m.cores, m.memoryMb]), [['demo-one', true, 2, 4096]]);
  await machines({ op: 'vm-stop', path: vmx });
  assert.deepEqual(calls.at(-1), ['-T', 'ws', 'stop', vmx, 'soft']);
  const before = calls.length;
  assert.equal((await machines({ op: 'vm-start', path: join(dir, 'other.vmx') })).ok, false);
  assert.equal((await machines({ op: 'vm-snapshot', path: vmx, name: '-bad"' })).ok, false);
  assert.equal(calls.length, before);
});

test('away from Windows, or without VMware, it says what is missing', async (t) => {
  const dir = await folder(t);
  assert.deepEqual((await createMachines({ platform: 'linux' })({ op: 'check' })).value, { supported: false });
  assert.match((await createMachines({ platform: 'linux' })({ op: 'vm-list' })).error, /Windows only/);
  const none = createMachines({ platform: 'win32', appData: dir, documents: dir, vmrun: () => null });
  assert.match((await none({ op: 'vm-list' })).error, /not installed/);
  assert.equal((await none({ op: '__proto__' })).ok, false);
});

test('a snapshot is restored or deleted only when VMware lists exactly that name', async (t) => {
  const dir = await folder(t);
  await mkdir(join(dir, 'Virtual Machines', 'demo'), { recursive: true });
  const vmx = join(dir, 'Virtual Machines', 'demo', 'demo.vmx');
  await writeFile(vmx, 'displayName = "demo"\n');
  let names = ['Clean install', 'twin', 'twin'];
  const calls = [];
  const run = async (file, args) => {
    calls.push(args);
    if (args[2] === 'deleteSnapshot') names = names.filter((n) => n !== args[4]);
    return { ok: true, output: args[2] === 'listSnapshots' ? `Total snapshots: ${names.length}\n${names.join('\n')}\n` : '' };
  };
  const machines = createMachines({ run, platform: 'win32', appData: dir, documents: dir, vmrun: () => 'vmrun.exe' });
  const changes = () => calls.filter((c) => c[2] !== 'listSnapshots');
  for (const op of ['vm-restore', 'vm-delete-snapshot']) {
    for (const name of ['missing', 'twin', undefined]) assert.equal((await machines({ op, path: vmx, name })).ok, false, `${op} ${name}`);
    assert.equal((await machines({ op, path: join(dir, 'other.vmx'), name: 'Clean install' })).ok, false, op);
  }
  assert.equal(changes().length, 0);
  assert.equal((await machines({ op: 'vm-restore', path: vmx, name: 'Clean install' })).ok, true);
  assert.deepEqual(calls.at(-1), ['-T', 'ws', 'revertToSnapshot', vmx, 'Clean install']);
  assert.equal((await machines({ op: 'vm-delete-snapshot', path: vmx, name: 'Clean install' })).ok, true);
  assert.deepEqual(changes().at(-1), ['-T', 'ws', 'deleteSnapshot', vmx, 'Clean install']);
});
