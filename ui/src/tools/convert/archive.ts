// ZIP, TAR and GZIP. TAR is written by hand because it is only a list of 512-byte blocks.
import { zipSync, unzipSync, gzipSync, Gunzip, Zippable } from 'fflate';

export type Entries = Record<string, Uint8Array>;
/** What an archive may grow to when unpacked, so a tiny hostile file cannot fill memory. */
export const UNPACK_LIMIT = 500_000_000;

/** Names that would climb out of a folder are refused rather than quietly renamed. */
function safe(name: string): string {
  const clean = name.replace(/\\/g, '/').replace(/^\/+/, '');
  if (clean.split('/').includes('..') || /^[a-z]:/i.test(clean)) throw new Error(`The archive holds an unsafe name: ${name}`);
  return clean;
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = (b: Uint8Array, c: number) => { for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return c; };
const DAMAGED = 'The compressed data is damaged: its checksum does not match.';
const twice = (name: string) => new Error(`The archive holds two files called ${name}, so one would be lost.`);

/** The checksum the ZIP's own list gives for each file. The unpacker does not look at it. */
function zipSums(b: Uint8Array): Map<string, number> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = b.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('invalid zip data');
  let count = v.getUint16(end + 10, true), at = v.getUint32(end + 16, true);
  if (end >= 20 && v.getUint32(end - 20, true) === 0x07064b50) {
    const big = Number(v.getBigUint64(end - 12, true));
    count = Number(v.getBigUint64(big + 32, true));
    at = Number(v.getBigUint64(big + 48, true));
  }
  const sums = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    if (at + 46 > b.length || v.getUint32(at, true) !== 0x02014b50) throw new Error('invalid zip data');
    const flags = v.getUint16(at + 8, true), n = v.getUint16(at + 28, true);
    const raw = b.subarray(at + 46, at + 46 + n);
    const name = flags & 0x800 ? new TextDecoder().decode(raw) : Array.from(raw, (c) => String.fromCharCode(c)).join('');
    if (flags & 1) throw new Error('This archive is locked with a password, so it cannot be read.');
    if (!name.endsWith('/')) {
      if (sums.has(name)) throw twice(name);
      sums.set(name, v.getUint32(at + 16, true));
    }
    at += 46 + n + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return sums;
}

export function readZip(bytes: Uint8Array): Entries {
  const sums = zipSums(bytes);
  let total = 0;
  const files = unzipSync(bytes, { filter: (f) => { total += f.originalSize; if (total > UNPACK_LIMIT) throw new Error('Unpacked, this archive is over the 500 MB limit.'); return true; } });
  const out: Entries = {};
  for (const [name, data] of Object.entries(files)) {
    if (name.endsWith('/')) continue;
    if ((crc(data, -1) ^ -1) >>> 0 !== sums.get(name)) throw new Error(DAMAGED);
    const clean = safe(name);
    if (Object.prototype.hasOwnProperty.call(out, clean)) throw twice(clean);
    out[clean] = data;
  }
  return out;
}
export const writeZip = (entries: Entries): Uint8Array => zipSync(entries as Zippable);

export const pack = (bytes: Uint8Array): Uint8Array => gzipSync(bytes);
/** Every member of a GZIP file, each checked against its own checksum and length. */
export function unpack(bytes: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [];
  let total = 0, sum = -1, length = 0;
  const close = (end: number) => {
    const at = end - 8;
    const word = (i: number) => (bytes[at + i] | (bytes[at + i + 1] << 8) | (bytes[at + i + 2] << 16) | (bytes[at + i + 3] << 24)) >>> 0;
    if (at < 10 || word(0) !== (sum ^ -1) >>> 0 || word(4) !== length >>> 0) throw new Error(DAMAGED);
    sum = -1; length = 0;
  };
  const stream = new Gunzip((chunk) => {
    total += chunk.length; length += chunk.length;
    if (total > UNPACK_LIMIT) throw new Error('Unpacked, this file is over the 500 MB limit.');
    sum = crc(chunk, sum);
    parts.push(chunk.slice());
  });
  stream.onmember = close;
  // Fed in small pieces so a tiny hostile file is stopped before it fills memory.
  for (let at = 0; at === 0 || at < bytes.length; at += 65536) stream.push(bytes.subarray(at, at + 65536), at + 65536 >= bytes.length);
  close(bytes.length);
  return join(parts);
}

function join(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

const enc = new TextEncoder();
const dec = new TextDecoder();
export function writeTar(entries: Entries): Uint8Array {
  const parts: Uint8Array[] = [];
  const header = (name: string, length: number, type: string) => {
    const h = new Uint8Array(512);
    const put = (at: number, s: string | Uint8Array) => h.set(typeof s === 'string' ? enc.encode(s) : s, at);
    put(0, enc.encode(name).subarray(0, 100));
    put(100, '0000644\0'); put(108, '0000000\0'); put(116, '0000000\0');
    put(124, length.toString(8).padStart(11, '0') + '\0');
    put(136, '00000000000\0'); put(148, '        '); put(156, type); put(257, 'ustar\0' + '00');
    put(148, h.reduce((a, b) => a + b, 0).toString(8).padStart(6, '0') + '\0 ');
    return h;
  };
  const body = (data: Uint8Array) => { parts.push(data, new Uint8Array((512 - (data.length % 512)) % 512)); };
  for (const [name, data] of Object.entries(entries)) {
    const long = enc.encode(name);
    if (long.length > 100) { parts.push(header('././@LongLink', long.length + 1, 'L')); body(Uint8Array.from([...long, 0])); }
    parts.push(header(name, data.length, '0'));
    body(data);
  }
  parts.push(new Uint8Array(1024));
  return join(parts);
}

/** The `path` record of a PAX header, which replaces the short name in the next header. */
function paxPath(data: Uint8Array): string {
  for (let at = 0; at < data.length;) {
    const space = data.indexOf(32, at);
    const n = space < 0 ? 0 : Number(dec.decode(data.subarray(at, space)));
    if (!(n > 0)) break;
    const line = dec.decode(data.subarray(space + 1, at + n - 1));
    if (line.startsWith('path=')) return line.slice(5);
    at += n;
  }
  return '';
}

export function readTar(bytes: Uint8Array): Entries {
  const out: Entries = {};
  const str = (from: number, len: number) => dec.decode(bytes.subarray(from, from + len)).replace(/\0.*$/s, '');
  let longName = '', ended = false;
  for (let at = 0; at + 512 <= bytes.length;) {
    if (!bytes[at]) { ended = true; break; }
    let sum = 8 * 32;
    for (let i = 0; i < 512; i++) if (i < 148 || i >= 156) sum += bytes[at + i];
    if (parseInt(str(at + 148, 8).trim(), 8) !== sum) throw new Error('The TAR file is damaged: a header does not add up.');
    const length = parseInt(str(at + 124, 12).trim() || '0', 8);
    if (!Number.isFinite(length) || at + 512 + length > bytes.length) throw new Error('The TAR file ends too early.');
    const type = str(at + 156, 1);
    const data = bytes.slice(at + 512, at + 512 + length);
    if (type === 'L') longName = dec.decode(data).replace(/\0.*$/s, '');
    else if (type === 'x') longName = paxPath(data) || longName;
    else if (type !== 'g' && type !== 'K') {
      const prefix = str(at + 345, 155);
      const name = longName || (prefix ? `${prefix}/` : '') + str(at, 100);
      if (type === '' || type === '0' || type === '7') out[safe(name)] = data;
      else if (type !== '5') throw new Error(`The archive holds a link or a special file, which cannot be carried over: ${name}`);
      longName = '';
    }
    at += 512 + Math.ceil(length / 512) * 512;
  }
  if (!ended) throw new Error('The TAR file ends too early.');
  return out;
}
