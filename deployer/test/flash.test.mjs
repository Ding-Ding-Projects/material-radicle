// The elevated drive writer, run for real by PowerShell but against ordinary files standing in
// for disks, and without administrator rights. No physical disk is ever opened.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, writeFileSync, readFileSync, appendFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { flash, elevation, encode } from '../src/targets/usb/flash.mjs';
import { createRun } from '../src/core/runner.mjs';
import { sha } from './fakes-flash.mjs';

const windows = process.platform === 'win32';
const powershell = (script) => execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encode(script)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const admin = windows && powershell("([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole('Administrators')") === 'True';
const skip = !windows ? 'Windows only' : admin ? 'the writer refuses file targets with administrator rights' : false;

const rules = fileURLToPath(new URL('../src/targets/usb/disks.ps1', import.meta.url));

test('the disk rules allow only removable USB or SD disks that hold nothing needed', { skip: !windows && 'Windows only' }, () => {
  const base = { number: 3, bus: 'USB', removable: true, isBoot: false, isSystem: false, readOnly: false, size: 32e9, volumes: [{ letter: 'E' }] };
  const cases = [
    [{}, ''], [{ bus: 'SD' }, ''], [{ bus: 'SD', removable: false }, 'fixed'], [{ bus: 'MMC', removable: false }, 'fixed'], [{ bus: 'NVMe' }, 'built-in'], [{ bus: 'SATA' }, 'built-in'], [{ isBoot: true }, 'system'], [{ isSystem: true }, 'system'],
    [{ removable: false }, 'fixed'], [{ volumes: [{ letter: 'c' }] }, 'protected'], [{ volumes: [{ letter: 'D' }] }, 'protected'], [{ readOnly: true }, 'read-only'], [{ size: 8e9 }, 'too-small'],
  ];
  const disks = cases.map(([over]) => ({ ...base, ...over }));
  const out = powershell(`${readFileSync(rules, 'utf8')}
$disks = '${JSON.stringify(disks)}' | ConvertFrom-Json
(@(foreach ($d in $disks) { [string](Get-MrdRefusal $d @('C','D') 12e9) }) -join ',')`);
  assert.deepEqual(out.split(','), cases.map(([, want]) => want));
});

function setup({ faults, facts = {}, bytes = 3 * 1024 * 1024 + 777, size = 8 * 1024 * 1024 } = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'mrd-writer-test-'));
  const image = randomBytes(bytes);
  const imagePath = join(folder, 'image.img');
  const target = join(folder, 'disk.bin');
  writeFileSync(imagePath, image);
  writeFileSync(target, Buffer.alloc(size, 0xaa));
  writeFileSync(`${target}.disk.json`, JSON.stringify({ number: 3, serial: 'S1', size, bus: 'USB', model: 'Test', table: '{t1}', removable: true, isBoot: false, isSystem: false, readOnly: false, volumes: [], faults: { chunk: 1 << 20, head: 65536, ...faults }, ...facts }));
  const job = { image: { path: imagePath, sha256: sha(image), bytes }, target: { kind: 'file', path: target, number: 3, serial: 'S1', size, bus: 'USB', model: 'Test', table: '{t1}' } };
  return { folder, image, target, job, untouched: () => readFileSync(target).every((b) => b === 0xaa), done: () => rmSync(folder, { recursive: true, force: true }) };
}

const context = (signal) => ({ signal, run: createRun({ signal }) });
// Starts the writer exactly as the app would, but without asking for administrator rights.
const plain = (tamper) => (ctx, boot, signal) => {
  tamper?.(Buffer.from(boot, 'base64').toString('utf16le'));
  return ctx.run('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', boot], { signal, timeout: 0, allowFail: true, quiet: true });
};

async function write(options, { job = (j) => j, tamper, signal, onMessage } = {}) {
  const disk = setup(options);
  const out = await flash(context(signal), job(disk.job), { launch: plain(tamper), onMessage });
  return { out, disk };
}

test('writes, reads back and reports done', { skip }, async () => {
  const stages = [];
  const { out, disk } = await write({}, { onMessage: (m) => m.type === 'stage' && stages.push(m.name) });
  assert.equal(out.status, 'done', out.message);
  const after = readFileSync(disk.target);
  assert.ok(after.subarray(0, disk.image.length).equals(disk.image), 'the image is on the disk');
  assert.ok(after.subarray(after.length - 65536).every((b) => b === 0), 'the old backup table is cleared');
  assert.deepEqual(stages, ['checking', 'image', 'erasing', 'writing', 'verifying']);
  disk.done();
});

for (const [name, options, code, erased] of [
  ['a byte that reads back differently', { faults: { corruptAt: 2_000_000 } }, 'mismatch', true],
  ['writes that silently stop part way', { faults: { dropAfter: 2 << 20 } }, 'mismatch', true],
  ['a drive pulled out while writing', { faults: { removeAfter: 2 << 20 } }, 'write', true],
  ['a disk swapped just before writing', { faults: { swapBeforeWrite: true } }, 'changed', false],
  ['a disk that now has another serial number', { facts: { serial: 'S2' } }, 'changed', false],
  ['another model on the same number', { facts: { model: 'Other' } }, 'changed', false],
  ['the same stick serial with other partitions', { facts: { table: '{t2}' } }, 'changed', false],
  ['a system disk', { facts: { isSystem: true } }, 'refused', false],
  ['a built in disk', { facts: { bus: 'SATA' }, }, 'changed', false],
  ['a disk too small for the image', { size: 2 << 20 }, 'refused', false],
]) {
  test(`stops on ${name}`, { skip }, async () => {
    const { out, disk } = await write(options);
    assert.equal(out.status, 'failed', out.message);
    assert.equal(out.code, code, out.message);
    assert.equal(!!out.erased, erased);
    if (!erased) assert.ok(disk.untouched(), 'nothing was written');
    disk.done();
  });
}

test('refuses an image that does not match its checksum', { skip }, async () => {
  const { out, disk } = await write({}, { job: (j) => ({ ...j, image: { ...j.image, sha256: '0'.repeat(64) } }) });
  assert.equal(out.code, 'image');
  assert.ok(disk.untouched());
  disk.done();
});

test('a job file or script changed after the app wrote it is never run', { skip }, async () => {
  for (const name of ['job.json', 'writer.ps1']) {
    const { out, disk } = await write({}, {
      tamper: (boot) => {
        const jobFile = /\$MrdJob = '([^']+)'/.exec(boot)[1];
        appendFileSync(jobFile.replace('job.json', name), ' ');
      },
    });
    assert.equal(out.status, 'failed');
    assert.equal(out.exit, 9);
    assert.ok(disk.untouched());
    disk.done();
  }
});

test('cancel while writing says the disk is incomplete', { skip }, async () => {
  const abort = new AbortController();
  const { out, disk } = await write({ faults: { slowMs: 700 } }, { signal: abort.signal, onMessage: (m) => m.type === 'progress' && m.stage === 'writing' && abort.abort() });
  assert.equal(out.status, 'cancelled', out.message);
  assert.equal(out.erased, true);
  disk.done();
});

test('a refused permission question changes nothing and leaves no temporary files', { skip: !windows && 'Windows only' }, async (t) => {
  // Its own temporary folder: another run of these tests may be using the shared one.
  const own = mkdtempSync(join(tmpdir(), 'mrd-test-'));
  const saved = { TEMP: process.env.TEMP, TMP: process.env.TMP };
  Object.assign(process.env, { TEMP: own, TMP: own });
  t.after(() => { Object.assign(process.env, saved); rmSync(own, { recursive: true, force: true }); });
  const out = await flash(context(), { image: { path: 'x', sha256: '0', bytes: 1 }, target: { kind: 'disk', number: 9 } }, { launch: async () => ({ code: 1223, stdout: 'The operation was canceled by the user.', stderr: '' }) });
  assert.equal(out.status, 'denied');
  assert.equal(out.erased, false);
  assert.equal(tmpdir(), own);
  assert.deepEqual(readdirSync(own), []);
});

test('permission is asked through the Windows prompt only', () => {
  const script = elevation('QUJD');
  assert.match(script, /Start-Process .*-Verb RunAs/);
  assert.match(script, /exit 1223/);
});
