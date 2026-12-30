// A small archive writer: names in UTF-8, contents packed when that makes them smaller.
import { crc32, deflateRawSync } from 'node:zlib';

/** files: [{ name, data }]. The same input always gives the same bytes. */
export function zip(files) {
  const parts = [], index = [];
  let at = 0;
  for (const { name, data } of files) {
    const title = Buffer.from(name), packed = deflateRawSync(data, { level: 9 }), small = packed.length < data.length;
    const body = small ? packed : data, sum = crc32(data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x0800, 6); head.writeUInt16LE(small ? 8 : 0, 8); head.writeUInt16LE(0x21, 12);
    head.writeUInt32LE(sum, 14); head.writeUInt32LE(body.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(title.length, 26);
    const row = Buffer.alloc(46);
    row.writeUInt32LE(0x02014b50, 0); row.writeUInt16LE(20, 4); head.copy(row, 6, 4, 30); row.writeUInt32LE(at, 42);
    parts.push(head, title, body); index.push(row, title);
    at += head.length + title.length + body.length;
  }
  const list = Buffer.concat(index), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(list.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, list, end]);
}
