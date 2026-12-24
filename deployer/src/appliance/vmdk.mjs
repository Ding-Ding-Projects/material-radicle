// Writes a monolithicSparse VMDK (VMware Virtual Disk Format 5.0), which VMware and VirtualBox
// both attach directly. Only grains that are not all zero take space. No outside tool is needed.
import { open, rm, rename } from 'node:fs/promises';
import { basename } from 'node:path';
import { randomBytes } from 'node:crypto';
import { openQcow2, eachBlock } from './qcow2.mjs';

const SECTOR = 512;
const GRAIN_SECTORS = 128; // 64 KiB
export const GRAIN = GRAIN_SECTORS * SECTOR;
const ENTRIES = 512;
const TABLE_SECTORS = (ENTRIES * 4) / SECTOR;

function layout(capacity) {
  const grains = Math.ceil(capacity / GRAIN_SECTORS);
  const tables = Math.ceil(grains / ENTRIES);
  const directorySectors = Math.ceil((tables * 4) / SECTOR);
  const copySectors = directorySectors + tables * TABLE_SECTORS;
  const redundant = 21;
  const primary = redundant + copySectors;
  const overhead = Math.ceil((primary + copySectors) / GRAIN_SECTORS) * GRAIN_SECTORS;
  return { grains, tables, directorySectors, redundant, primary, overhead };
}

function descriptor(name, capacity) {
  return [
    '# Disk DescriptorFile', 'version=1', `CID=${randomBytes(4).toString('hex')}`, 'parentCID=ffffffff', 'createType="monolithicSparse"', '',
    '# Extent description', `RW ${capacity} SPARSE "${name}"`, '',
    '# The Disk Data Base', '#DDB', '', 'ddb.virtualHWVersion = "4"',
    `ddb.geometry.cylinders = "${Math.min(16383, Math.floor(capacity / (255 * 63)))}"`, 'ddb.geometry.heads = "255"', 'ddb.geometry.sectors = "63"',
    'ddb.adapterType = "lsilogic"', '',
  ].join('\n');
}

// size is in bytes. fill(write) is called with write(data, offset); offsets are multiples of 64 KiB.
export async function writeVmdk(dest, size, fill = async () => {}) {
  const capacity = Math.ceil(size / SECTOR);
  const plan = layout(capacity);
  const entries = new Uint32Array(plan.grains);
  const part = `${dest}.part`;
  const out = await open(part, 'w');
  try {
    let next = plan.overhead;
    await fill(async (data, offset) => {
      if (offset % GRAIN || data.length > GRAIN || offset / GRAIN >= plan.grains) throw new RangeError('Writes must be whole grains inside the disk.');
      let grain = data;
      if (grain.length < GRAIN) grain = Buffer.concat([data, Buffer.alloc(GRAIN - data.length)]);
      entries[offset / GRAIN] = next;
      await out.write(grain, 0, GRAIN, next * SECTOR);
      next += GRAIN_SECTORS;
    });

    const header = Buffer.alloc(SECTOR);
    header.writeUInt32LE(0x564d444b, 0);
    header.writeUInt32LE(1, 4);
    header.writeUInt32LE(3, 8);
    header.writeBigUInt64LE(BigInt(capacity), 12);
    header.writeBigUInt64LE(BigInt(GRAIN_SECTORS), 20);
    header.writeBigUInt64LE(1n, 28);
    header.writeBigUInt64LE(20n, 36);
    header.writeUInt32LE(ENTRIES, 44);
    header.writeBigUInt64LE(BigInt(plan.redundant), 48);
    header.writeBigUInt64LE(BigInt(plan.primary), 56);
    header.writeBigUInt64LE(BigInt(plan.overhead), 64);
    header.write('\n \r\n', 73, 'latin1');

    const meta = Buffer.alloc(plan.overhead * SECTOR);
    header.copy(meta, 0);
    meta.write(descriptor(basename(dest), capacity), SECTOR, 'utf8');
    for (const directoryAt of [plan.redundant, plan.primary]) {
      const firstTable = directoryAt + plan.directorySectors;
      for (let t = 0; t < plan.tables; t++) meta.writeUInt32LE(firstTable + t * TABLE_SECTORS, directoryAt * SECTOR + t * 4);
      for (let g = 0; g < plan.grains; g++) if (entries[g]) meta.writeUInt32LE(entries[g], firstTable * SECTOR + g * 4);
    }
    await out.write(meta, 0, meta.length, 0);
    await out.truncate(next * SECTOR);
    await out.close();
    await rm(dest, { force: true });
    await rename(part, dest);
    return { path: dest, bytes: next * SECTOR };
  } catch (error) {
    await out.close().catch(() => {});
    await rm(part, { force: true });
    throw error;
  }
}

export async function qcow2ToVmdk(source, dest, options = {}) {
  const image = await openQcow2(source);
  try {
    if (image.clusterSize !== GRAIN) throw new RangeError(`Expected 64 KiB clusters, got ${image.clusterSize}.`);
    return await writeVmdk(dest, image.size, (write) => eachBlock(image, write, options));
  } finally {
    await image.close();
  }
}
