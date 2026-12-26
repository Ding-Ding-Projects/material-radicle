// Checks added by the audit of the machine tools: questions asked by the app itself, Windows'
// own folders, whole user folders, and answers that stop on a real PC.
import test from 'node:test';
import assert from 'node:assert/strict';
import { homedir } from 'node:os';
import { createMachines } from '../src/machines/index.mjs';
import { systemFolder } from '../src/machines/disks.mjs';
import { plan } from '../src/machines/pack.mjs';
import { answerFile } from '../src/machines/answer.mjs';

test('a risky request is asked about by the app, and a no changes nothing', async () => {
  const asked = [];
  const ran = [];
  const m = createMachines({ platform: 'win32', appData: '/x', documents: '/y', run: async (...a) => { ran.push(a); return { ok: true, output: '' }; }, vmrun: () => 'vmrun', confirm: async (q) => { asked.push(q); return false; } });
  for (const op of ['vm-restore', 'vm-delete-snapshot', 'vm-stop', 'disk-attach', 'disk-detach', 'disk-resize', 'disk-compact', 'disk-convert', 'vm-create']) {
    const r = await m({ op, path: 'C:\\VMs\\demo.vmx', name: 'snap', gigabytes: 10, format: 'vhdx' });
    assert.equal(r.ok, false, op);
    assert.equal(r.cancelled, true, op);
  }
  assert.equal(asked.length, 9);
  assert.equal(ran.length, 0);
});

test("Windows' own folders are never a place for a new disk", () => {
  const env = { SystemRoot: 'C:\\Windows', ProgramFiles: 'C:\\Program Files', ProgramData: 'C:\\ProgramData' };
  for (const p of ['C:\\Windows', 'C:\\Windows\\System32', 'C:\\Program Files\\App', 'C:\\ProgramData\\x']) assert.equal(systemFolder(p, env), true, p);
  for (const p of ['C:\\Users\\me\\VMs', 'D:\\Disks', 'C:\\WindowsStuff']) assert.equal(systemFolder(p, env), false, p);
});

test('a whole user folder is never packed', async () => {
  await assert.rejects(plan(homedir()), /whole user folder/);
});

test('the answers stop Windows Setup on anything that is not a VMware machine, before any disk is erased', () => {
  for (const system of ['win11', 'server2025']) {
    const t = answerFile({ system, computer: 'demo', account: 'tester' });
    const pe = t.slice(t.indexOf('pass="windowsPE"'), t.indexOf('pass="specialize"'));
    assert.match(pe, /<Order>1<\/Order><Path>cmd \/c reg query HKLM\\HARDWARE\\DESCRIPTION\\System\\BIOS \/v SystemManufacturer \| find \/i &quot;VMware&quot; \|\| wpeutil shutdown<\/Path>/);
  }
});
