// Just enough ZIP for worlds: write a folder to one file, and unpack one into a new folder. Nothing
// is unpacked outside that folder, links are refused, and every file is checked against its sum.
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, open, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { crc32, createDeflateRaw, createInflateRaw } from 'node:zlib';
import { refuse } from './say.mjs';

const LOCAL = 0x04034b50, CENTRAL = 0x02014b50, END = 0x06054b50;
const FULL = 0xffffffff;
export const LIMITS = { entries: 200_000, bytes: 20 * 1024 ** 3 };
const bad = () => refuse('That is not a ZIP file this host can read.', '呢個唔係部主機讀到嘅 ZIP 檔。');

/** Counts and sums what flows through, and stops once it is longer than it claimed. */
function counted(limit) {
  const t = new Transform({
    transform(chunk, _e, done) {
      t.bytes += chunk.length;
      t.crc = crc32(chunk, t.crc);
      if (t.bytes > limit) return done(new Error('too long'));
      done(null, chunk);
    },
  });
  t.bytes = 0;
  t.crc = 0;
  return t;
}

/** A name from a ZIP as path parts, or a refusal when it could land anywhere but under the folder. */
export function safeParts(name) {
  const parts = name.replace(/\/$/, '').split('/');
  const wrong = (p) => !p || p === '.' || p === '..' || /[\\:*?"<>|\0-\x1f]/.test(p) || /[. ]$/.test(p) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(p);
  if (parts.some(wrong)) refuse(`The ZIP holds a name that is not safe to unpack: ${name.slice(0, 120)}`, `個 ZIP 有個名唔安全，唔可以解壓：${name.slice(0, 120)}`);
  return parts;
}

/** The files a ZIP says it holds. */
export async function entries(file, limits = LIMITS) {
  const fh = await open(file, 'r');
  try {
    const { size } = await fh.stat();
    const tail = Buffer.alloc(Math.min(size, 65_557));
    await fh.read(tail, 0, tail.length, size - tail.length);
    let end = tail.length - 22;
    while (end >= 0 && tail.readUInt32LE(end) !== END) end--;
    if (end < 0) bad();
    const count = tail.readUInt16LE(end + 10);
    const length = tail.readUInt32LE(end + 12);
    const start = tail.readUInt32LE(end + 16);
    if (count === 0xffff || start === FULL) refuse('This ZIP is larger than 4 GB or holds over 65,000 files, which is not supported yet.', '呢個 ZIP 大過 4 GB 或者超過 65,000 個檔，暫時未得。');
    if (count > limits.entries || start + length > size || length > 64 * 1024 * 1024 || length > count * (46 + 65535 * 3)) bad();
    const dir = Buffer.alloc(length);
    await fh.read(dir, 0, length, start);
    const out = [];
    let at = 0, total = 0;
    for (let i = 0; i < count; i++) {
      if (at + 46 > length || dir.readUInt32LE(at) !== CENTRAL) bad();
      const flags = dir.readUInt16LE(at + 8), method = dir.readUInt16LE(at + 10);
      const nameLength = dir.readUInt16LE(at + 28);
      const e = { name: dir.toString('utf8', at + 46, at + 46 + nameLength), method, crc: dir.readUInt32LE(at + 16), packed: dir.readUInt32LE(at + 20), size: dir.readUInt32LE(at + 24), at: dir.readUInt32LE(at + 42) };
      // The upper half of the outside attributes holds the Unix file type.
      const type = (dir.readUInt32LE(at + 38) >>> 16) & 0o170000;
      at += 46 + nameLength + dir.readUInt16LE(at + 30) + dir.readUInt16LE(at + 32);
      if (flags & 1) refuse('This ZIP is locked with a password.', '呢個 ZIP 有密碼。');
      if (type === 0o120000) refuse('This ZIP holds a link, so it was not unpacked.', '呢個 ZIP 有連結檔，所以冇解壓。');
      if (e.size === FULL || e.packed === FULL || e.at === FULL || (method !== 0 && method !== 8)) bad();
      safeParts(e.name);
      total += e.size;
      if (total > limits.bytes) refuse('Unpacked, this ZIP is too large.', '呢個 ZIP 解壓之後太大。');
      out.push(e);
    }
    return out;
  } finally { await fh.close(); }
}

/** Unpacks the chosen entries into `to`; `name` of each is a path below it. */
export async function unpack(file, chosen, to) {
  const fh = await open(file, 'r');
  try {
    for (const e of chosen) {
      const path = join(to, ...safeParts(e.name));
      if (e.name.endsWith('/')) { await mkdir(path, { recursive: true }); continue; }
      const head = Buffer.alloc(30);
      await fh.read(head, 0, 30, e.at);
      if (head.readUInt32LE(0) !== LOCAL) bad();
      const from = e.at + 30 + head.readUInt16LE(26) + head.readUInt16LE(28);
      await mkdir(dirname(path), { recursive: true });
      const count = counted(e.size);
      const source = e.packed ? createReadStream(file, { start: from, end: from + e.packed - 1 }) : [];
      try {
        await pipeline(source, ...(e.method === 8 ? [createInflateRaw()] : []), count, createWriteStream(path, { flags: 'wx' }));
      } catch { refuse(`${e.name.slice(0, 120)} in the ZIP is damaged.`, `ZIP 入面嘅 ${e.name.slice(0, 120)} 壞咗。`); }
      if (count.bytes !== e.size || count.crc !== e.crc) refuse(`${e.name.slice(0, 120)} in the ZIP is damaged.`, `ZIP 入面嘅 ${e.name.slice(0, 120)} 壞咗。`);
    }
  } finally { await fh.close(); }
}

/** Writes the folders `roots` (paths inside `base`) to the ZIP file `target`. */
export async function pack(base, roots, target, skip = () => false) {
  const names = [];
  async function walk(rel) {
    for (const e of await readdir(join(base, rel), { withFileTypes: true })) {
      const next = `${rel}/${e.name}`;
      if (skip(e.name)) continue;
      if (e.isSymbolicLink()) refuse(`${next} is a link to somewhere else, so it cannot be packed.`, `${next} 係連結，打唔到包。`);
      if (e.isDirectory()) await walk(next);
      else if (e.isFile()) names.push(next);
    }
  }
  for (const root of roots) await walk(root);
  const out = await open(target, 'w');
  try {
    const central = [];
    let at = 0;
    const put = async (buffer, position = at) => { await out.write(buffer, 0, buffer.length, position); if (position === at) at += buffer.length; };
    for (const name of names) {
      const label = Buffer.from(name, 'utf8');
      const head = Buffer.alloc(30);
      head.writeUInt32LE(LOCAL, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x800, 6); head.writeUInt16LE(8, 8); head.writeUInt16LE(0x21, 12); head.writeUInt16LE(label.length, 26);
      const start = at;
      await put(head); await put(label);
      const plain = counted(Infinity);
      let packed = 0;
      for await (const chunk of createReadStream(join(base, name)).pipe(plain).pipe(createDeflateRaw())) { packed += chunk.length; await put(chunk); }
      if (plain.bytes >= FULL || at >= FULL) refuse('This world is larger than 4 GB, which cannot be packed yet.', '呢個世界大過 4 GB，暫時打唔到包。');
      head.writeUInt32LE(plain.crc, 14); head.writeUInt32LE(packed, 18); head.writeUInt32LE(plain.bytes, 22);
      await put(head, start);
      const c = Buffer.alloc(46);
      c.writeUInt32LE(CENTRAL, 0); c.writeUInt16LE(20, 4); head.copy(c, 6, 4, 30); c.writeUInt32LE(start, 42);
      central.push(c, label);
    }
    if (names.length >= 0xffff) refuse('This world holds too many files to pack.', '呢個世界太多檔，打唔到包。');
    const dir = Buffer.concat(central);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(END, 0); end.writeUInt16LE(names.length, 8); end.writeUInt16LE(names.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
    await put(dir); await put(end);
    return names.length;
  } finally { await out.close(); }
}
