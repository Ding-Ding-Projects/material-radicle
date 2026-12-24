// Reads a qcow2 disk (version 2 or 3) with plain or zlib-compressed clusters, which is what
// `qemu-img convert -c` writes. Backing files, encryption and other compression types are refused.
// The published appliance is converted here, so nothing has to be installed by hand.
import { open, rm, rename } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { throwIfCancelled, StepError } from '../core/errors.mjs';
import { L } from '../core/text.mjs';

const MAGIC = 0x514649fb;
const OFFSET_MASK = 0x00fffffffffffe00n;

const bad = (why) => new StepError(L(`The disk image cannot be read: ${why}.`, `讀唔到磁碟映像：${why}。`), { recovery: [L('Delete the downloaded image and try again.', '刪除下載咗嘅映像，再試一次。')] });

async function readAt(handle, position, length) {
  const out = Buffer.alloc(length);
  let done = 0;
  while (done < length) {
    const { bytesRead } = await handle.read(out, done, length - done, position + done);
    if (!bytesRead) break;
    done += bytesRead;
  }
  return out;
}

export async function openQcow2(file) {
  const handle = await open(file, 'r');
  try {
    const head = await readAt(handle, 0, 112);
    if (head.readUInt32BE(0) !== MAGIC) throw bad('it is not a qcow2 file');
    const version = head.readUInt32BE(4);
    if (version !== 2 && version !== 3) throw bad(`qcow2 version ${version} is not supported`);
    if (head.readBigUInt64BE(8) !== 0n) throw bad('it depends on a second file');
    if (head.readUInt32BE(32) !== 0) throw bad('it is encrypted');
    if (version === 3) {
      // Bit 0 (dirty) only concerns writers. Any other incompatible feature changes the layout.
      if (head.readBigUInt64BE(72) & ~1n) throw bad('it uses features this app does not know');
      if (head.readUInt32BE(100) > 104 && head[104] !== 0) throw bad('it uses a compression this app does not know');
    }
    const clusterBits = head.readUInt32BE(20);
    if (clusterBits < 9 || clusterBits > 21) throw bad('its cluster size is not valid');
    const clusterSize = 2 ** clusterBits;
    const size = Number(head.readBigUInt64BE(24));
    const l1Size = head.readUInt32BE(36);
    const l1 = await readAt(handle, Number(head.readBigUInt64BE(40)), l1Size * 8);
    const perTable = clusterSize / 8;
    const sizeShift = BigInt(62 - (clusterBits - 8));
    let cached = { index: -1, table: null };

    async function cluster(number) {
      const l1Index = Math.floor(number / perTable);
      if (l1Index >= l1Size) return null;
      const l2At = Number(l1.readBigUInt64BE(l1Index * 8) & OFFSET_MASK);
      if (!l2At) return null;
      if (cached.index !== l1Index) cached = { index: l1Index, table: await readAt(handle, l2At, clusterSize) };
      const entry = cached.table.readBigUInt64BE((number % perTable) * 8);
      if (entry & (1n << 62n)) {
        const at = Number(entry & ((1n << sizeShift) - 1n));
        const sectors = Number((entry >> sizeShift) & ((1n << (62n - sizeShift)) - 1n));
        const length = (sectors + 1) * 512 - (at % 512);
        const data = inflateRawSync(await readAt(handle, at, length), { finishFlush: 2 /* Z_SYNC_FLUSH */ });
        if (data.length < clusterSize) throw bad('a compressed block is short');
        return data.subarray(0, clusterSize);
      }
      if (entry & 1n) return null; // reads as zero
      const at = Number(entry & OFFSET_MASK);
      return at ? readAt(handle, at, clusterSize) : null;
    }

    return { size, clusterSize, cluster, close: () => handle.close() };
  } catch (error) {
    await handle.close();
    throw error;
  }
}

const ZEROES = Buffer.alloc(2 ** 21); // the largest cluster qcow2 allows
const isZero = (buffer) => buffer.equals(ZEROES.subarray(0, buffer.length));

// Calls write(data, offset) for every block that is not all zero.
export async function eachBlock(image, write, { signal, onProgress } = {}) {
  const count = Math.ceil(image.size / image.clusterSize);
  for (let i = 0; i < count; i++) {
    throwIfCancelled(signal);
    const data = await image.cluster(i);
    const offset = i * image.clusterSize;
    if (data && !isZero(data)) await write(data.subarray(0, Math.min(data.length, image.size - offset)), offset);
    onProgress?.(i + 1, count);
  }
}

// The whole disk as a raw image, for writing to a USB drive or card.
export async function qcow2ToRaw(source, dest, options = {}) {
  const image = await openQcow2(source);
  const part = `${dest}.part`;
  try {
    const out = await open(part, 'w');
    try {
      await out.truncate(image.size);
      await eachBlock(image, (data, offset) => out.write(data, 0, data.length, offset), options);
    } finally {
      await out.close();
    }
    await rename(part, dest);
    return { path: dest, size: image.size };
  } catch (error) {
    await rm(part, { force: true });
    throw error;
  } finally {
    await image.close();
  }
}
