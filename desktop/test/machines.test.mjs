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
  const made = await machines({ op: 'disk-create', path, gigabytes: 4 });
  assert.equal(made.ok, true, made.error);
  assert.deepEqual([made.value.kind, made.value.size, made.value.grows], ['VHD', 4 * 1024 ** 3, true]);
  const bytes = await readFile(path);
  for (const [start, length, at] of [[0, 512, 64], [512, 1024, 36], [bytes.length - 512, 512, 64]]) {
    const part = Buffer.from(bytes.subarray(start, start + length));
    const stated = part.readUInt32BE(at);
    part.writeUInt32BE(0, at);
    assert.equal(~part.reduce((n, x) => n + x, 0) >>> 0, stated);
  }
  assert.equal((await machines({ op: 'disk-create', path, gigabytes: 4 })).error, 'A file with that name is already there.');
  assert.equal((await machines({ op: 'disk-create', path: join(dir, 'big.vhd'), gigabytes: 3000 })).ok, false);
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
  await machines({ op: 'disk-create', path, gigabytes: 1 });
  const r = await machines({ op: 'disk-attach', path });
  assert.equal(r.value.ok, false);
  assert.equal(r.value.attached, false);
  assert.match(calls[0], /-Verb RunAs/);
  assert.match(attachCommand(path, true).shown, /it''s here\.vhd'/);
  assert.equal(attachCommand('D:\\x.iso', true).elevated, false);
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
