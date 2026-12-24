// ZIP, TAR and GZIP. TAR is written by hand because it is only a list of 512-byte blocks.
import { zipSync, unzipSync, gzipSync, gunzipSync, Zippable } from 'fflate';

export type Entries = Record<string, Uint8Array>;
/** What an archive may grow to when unpacked, so a tiny hostile file cannot fill memory. */
export const UNPACK_LIMIT = 500_000_000;

/** Names that would climb out of a folder are refused rather than quietly renamed. */
function safe(name: string): string {
  const clean = name.replace(/\\/g, '/').replace(/^\/+/, '');
  if (clean.split('/').includes('..') || /^[a-z]:/i.test(clean)) throw new Error(`The archive holds an unsafe name: ${name}`);
  return clean;
}

export function readZip(bytes: Uint8Array): Entries {
  let total = 0;
  const files = unzipSync(bytes, { filter: (f) => { total += f.originalSize; if (total > UNPACK_LIMIT) throw new Error('Unpacked, this archive is over the 500 MB limit.'); return true; } });
  return Object.fromEntries(Object.entries(files).filter(([n]) => !n.endsWith('/')).map(([n, v]) => [safe(n), v]));
}
export const writeZip = (entries: Entries): Uint8Array => zipSync(entries as Zippable);

export const pack = (bytes: Uint8Array): Uint8Array => gzipSync(bytes);
export function unpack(bytes: Uint8Array): Uint8Array {
  // The last four bytes of a gzip file say how large the content is.
  const n = bytes.length;
  const claimed = n > 4 ? bytes[n - 4] + bytes[n - 3] * 256 + bytes[n - 2] * 65536 + bytes[n - 1] * 16777216 : 0;
  if (claimed > UNPACK_LIMIT) throw new Error('Unpacked, this file is over the 500 MB limit.');
  return gunzipSync(bytes);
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
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export function readTar(bytes: Uint8Array): Entries {
  const out: Entries = {};
  const str = (from: number, len: number) => dec.decode(bytes.subarray(from, from + len)).replace(/\0.*$/s, '');
  let longName = '';
  for (let at = 0; at + 512 <= bytes.length;) {
    if (!bytes[at]) break;
    const length = parseInt(str(at + 124, 12).trim() || '0', 8);
    if (!Number.isFinite(length) || at + 512 + length > bytes.length) throw new Error('The TAR file ends too early.');
    const type = str(at + 156, 1);
    const data = bytes.slice(at + 512, at + 512 + length);
    if (type === 'L') longName = dec.decode(data).replace(/\0.*$/s, '');
    else {
      if (type === '' || type === '0') {
        const prefix = str(at + 345, 155);
        out[safe(longName || (prefix ? `${prefix}/` : '') + str(at, 100))] = data;
      }
      longName = '';
    }
    at += 512 + Math.ceil(length / 512) * 512;
  }
  return out;
}
