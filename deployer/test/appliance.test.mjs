// The appliance pieces on their own: disk conversion, the seed disk, addresses and downloads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { qcow2ToVmdk, writeVmdk } from '../src/appliance/vmdk.mjs';
import { qcow2ToRaw, openQcow2 } from '../src/appliance/qcow2.mjs';
import { seedImage, userData } from '../src/appliance/seed.mjs';
import { consoleAddress, consoleData, leaseAddress, arpAddress } from '../src/appliance/address.mjs';
import { getImage } from '../src/appliance/index.mjs';
import { qcow2Fixture, readVmdk, CLUSTER, PLAIN, PACKED } from './qcow2-fixture.mjs';

const folder = () => mkdtempSync(join(tmpdir(), 'mrd-app-'));
const expected = () => {
  const out = Buffer.alloc(8 * CLUSTER);
  PLAIN.copy(out, CLUSTER);
  PACKED.copy(out, 5 * CLUSTER);
  return out;
};

test('a qcow2 with plain, compressed and empty clusters becomes the same raw and VMDK disk', async () => {
  const at = folder();
  writeFileSync(join(at, 'a.qcow2'), qcow2Fixture());
  await qcow2ToRaw(join(at, 'a.qcow2'), join(at, 'a.img'));
  assert.ok(readFileSync(join(at, 'a.img')).equals(expected()));
  await qcow2ToVmdk(join(at, 'a.qcow2'), join(at, 'a.vmdk'));
  const vmdk = readFileSync(join(at, 'a.vmdk'));
  assert.equal(vmdk.toString('latin1', 0, 4), 'KDMV');
  assert.match(vmdk.toString('utf8', 512, 1536), /createType="monolithicSparse"[\s\S]*RW 1024 SPARSE "a\.vmdk"/);
  assert.ok(readVmdk(vmdk).equals(expected()));
  assert.deepEqual(readdirSync(at).sort(), ['a.img', 'a.qcow2', 'a.vmdk']);
});

test('an empty data disk takes little room, and a cancelled conversion leaves no half file', async () => {
  const at = folder();
  const made = await writeVmdk(join(at, 'data.vmdk'), 20 * 1024 ** 3);
  assert.ok(made.bytes < 4 * 1024 * 1024); // only the two grain tables
  writeFileSync(join(at, 'a.qcow2'), qcow2Fixture());
  const stop = new AbortController();
  stop.abort();
  await assert.rejects(qcow2ToVmdk(join(at, 'a.qcow2'), join(at, 'b.vmdk'), { signal: stop.signal }));
  assert.ok(!existsSync(join(at, 'b.vmdk')) && !existsSync(join(at, 'b.vmdk.part')));
});

test('a file that is not a usable qcow2 is refused', async () => {
  const at = folder();
  writeFileSync(join(at, 'x'), 'not a disk at all');
  await assert.rejects(openQcow2(join(at, 'x')), (e) => /cannot be read/.test(e.text.en));
  const backed = qcow2Fixture();
  backed.writeBigUInt64BE(512n, 8);
  writeFileSync(join(at, 'y'), backed);
  await assert.rejects(openQcow2(join(at, 'y')), (e) => /second file/.test(e.text.en));
});

test('the seed disk is a CIDATA volume holding both cloud-init files', () => {
  const iso = seedImage('abc123', 'mrd-one');
  assert.equal(iso.toString('ascii', 16 * 2048 + 1, 16 * 2048 + 6), 'CD001');
  assert.equal(iso.toString('ascii', 16 * 2048 + 40, 16 * 2048 + 46), 'CIDATA');
  assert.ok(iso.includes('META-DATA;1') && iso.includes('USER-DATA;1'));
  assert.ok(iso.includes('instance-id: abc123') && iso.includes('local-hostname: mrd-one'));
  assert.equal(iso.length % 2048, 0);
  // Only a disk without a partition table or filesystem is formatted.
  assert.match(userData(), /wc -l\)" = 1 \] \|\| continue/);
  assert.match(userData(), /blkid "\$d" >\/dev\/null 2>&1 && continue/);
});

test('addresses come from the console, the DHCP leases and the ARP table', () => {
  assert.equal(consoleAddress('boot\nMRD-ADDRESS 169.254.1.1 192.168.5.9 \nx'), '192.168.5.9');
  assert.equal(consoleAddress('MRD-ADDRESS 10.0.0.1\r\n\u001b[32mMRD-ADDRESS 10.0.0.2\r\n'), '10.0.0.2');
  assert.equal(consoleAddress('nothing yet'), undefined);
  assert.equal(consoleData('MRD-DATA mounted'), 'mounted');
  const leases = 'lease 192.168.171.128 {\n hardware ethernet 00:50:56:01:02:03;\n}\nlease 192.168.171.129 {\n hardware ethernet 00:50:56:01:02:03;\n}\nlease 192.168.171.130 {\n hardware ethernet 00:50:56:ff:ff:ff;\n}\n';
  assert.equal(leaseAddress(leases, '00:50:56:01:02:03'), '192.168.171.129');
  assert.equal(arpAddress('  192.168.1.77          00-50-56-01-02-03     dynamic\r\n', '00:50:56:01:02:03'), '192.168.1.77');
  assert.equal(arpAddress('  169.254.0.1  00-50-56-01-02-03 dynamic', '00:50:56:01:02:03'), undefined);
});

test('getImage joins the parts, checks them and gives a raw image with its real hash', async () => {
  const at = folder();
  const disk = qcow2Fixture();
  const parts = [disk.subarray(0, 100_000), disk.subarray(100_000)];
  const names = ['material-radicle-appliance.qcow2.part-00', 'material-radicle-appliance.qcow2.part-01'];
  const hash = (b) => createHash('sha256').update(b).digest('hex');
  const sums = names.map((n, i) => `${hash(parts[i])}  ${n}`).join('\n');
  const files = { 'APPLIANCE-SHA256SUMS.txt': Buffer.from(sums), [names[0]]: parts[0], [names[1]]: parts[1] };
  const release = { tag_name: 'appliance-7-0123456789ab', assets: Object.entries(files).map(([name, body]) => ({ name, size: body.length, browser_download_url: `https://example.test/${name}` })) };
  const fetchImpl = async (url) => {
    const name = String(url).split('/').pop();
    return files[name] ? new Response(files[name]) : new Response(JSON.stringify([release]));
  };
  const real = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  try {
    const image = await getImage({ folder: at, fetchImpl });
    assert.equal(image.version, 'appliance-7-0123456789ab');
    assert.equal(image.bytes, 8 * CLUSTER);
    assert.equal(image.sha256, hash(expected()));
    // A damaged part is caught.
    files[names[1]] = Buffer.from('tampered');
    await assert.rejects(getImage({ folder: folder(), fetchImpl }), (e) => /checksum/.test(e.text.en));
    await assert.rejects(getImage({ arch: 'arm64', folder: at, fetchImpl }), (e) => /arm64/.test(e.text.en));
  } finally {
    globalThis.fetch = real;
  }
});
