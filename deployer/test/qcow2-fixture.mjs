// A tiny qcow2 (version 3, 64 KiB clusters) built by hand, with one plain cluster, one compressed
// cluster and everything else empty.
import { deflateRawSync } from 'node:zlib';

export const CLUSTER = 65536;
export const PLAIN = Buffer.alloc(CLUSTER, 'plain cluster ');
export const PACKED = Buffer.alloc(CLUSTER, 'packed cluster ');

export function qcow2Fixture(clusters = 8) {
  const out = Buffer.alloc(5 * CLUSTER);
  out.writeUInt32BE(0x514649fb, 0);
  out.writeUInt32BE(3, 4);
  out.writeUInt32BE(16, 20);
  out.writeBigUInt64BE(BigInt(clusters * CLUSTER), 24);
  out.writeUInt32BE(1, 36); // one L1 entry
  out.writeBigUInt64BE(BigInt(CLUSTER), 40); // L1 table
  out.writeUInt32BE(104, 100);
  out.writeBigUInt64BE(BigInt(2 * CLUSTER) | (1n << 63n), CLUSTER); // L2 table
  const l2 = 2 * CLUSTER;
  // cluster 1: stored as it is
  out.writeBigUInt64BE(BigInt(3 * CLUSTER) | (1n << 63n), l2 + 8);
  PLAIN.copy(out, 3 * CLUSTER);
  // cluster 5: compressed; offset in the low 54 bits, extra sector count above it
  const packed = deflateRawSync(PACKED);
  const at = 4 * CLUSTER;
  packed.copy(out, at);
  const sectors = BigInt(Math.ceil(packed.length / 512) - 1);
  out.writeBigUInt64BE((1n << 62n) | (sectors << 54n) | BigInt(at), l2 + 40);
  return out;
}

// Reads a sparse VMDK back into a plain buffer, following its grain directory.
export function readVmdk(file) {
  const capacity = Number(file.readBigUInt64LE(12)) * 512;
  const directory = Number(file.readBigUInt64LE(56)) * 512;
  const out = Buffer.alloc(capacity);
  for (let grain = 0; grain * CLUSTER < capacity; grain++) {
    const table = file.readUInt32LE(directory + Math.floor(grain / 512) * 4) * 512;
    const sector = file.readUInt32LE(table + (grain % 512) * 4);
    if (sector) file.copy(out, grain * CLUSTER, sector * 512, sector * 512 + Math.min(CLUSTER, capacity - grain * CLUSTER));
  }
  return out;
}
