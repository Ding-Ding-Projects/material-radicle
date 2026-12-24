// Writes a plain zip file from files on disk, one at a time, without outside packages.
import { open, readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { deflateRaw } from 'node:zlib';

const deflate = promisify(deflateRaw);
const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function record(signature, size, fields) {
  const b = Buffer.alloc(size);
  b.writeUInt32LE(signature, 0);
  for (const [at, value, width = 2] of fields) width === 2 ? b.writeUInt16LE(value, at) : b.writeUInt32LE(value, at);
  return b;
}
const stamp = (d) => [(d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), (Math.max(0, d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()];

/** `files` are { from, name, modified }. The target must not exist yet. */
export async function writeZip(target, files) {
  const out = await open(target, 'wx');
  const central = [];
  let offset = 0;
  const put = async (b) => { await out.write(b); offset += b.length; };
  try {
    for (const f of files) {
      const data = await readFile(f.from);
      const small = await deflate(data);
      const [method, body] = small.length < data.length ? [8, small] : [0, data];
      const name = Buffer.from(f.name, 'utf8');
      const [time, date] = stamp(f.modified);
      const shared = [[4, 20], [6, 0x800], [8, method], [10, time], [12, date], [14, crc32(data), 4], [18, body.length, 4], [22, data.length, 4], [26, name.length]];
      central.push(record(0x02014b50, 46, [[4, 20], ...shared.map(([at, v, w]) => [at + 2, v, w]), [42, offset, 4]]), name);
      await put(record(0x04034b50, 30, shared));
      await put(name);
      await put(body);
    }
    const start = offset;
    for (const b of central) await put(b);
    await put(record(0x06054b50, 22, [[8, files.length], [10, files.length], [12, offset - start, 4], [16, start, 4]]));
  } finally { await out.close(); }
}
