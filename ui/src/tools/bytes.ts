// Base64 and its relatives, text encodings, sizes and SHA-256. Plain code with no page or worker
// in it, so the same functions run in both.

export type B64Kind = 'std' | 'url' | 'mime';
export interface B64Options { kind: B64Kind; pad: boolean; strict: boolean }
export const B64_DEFAULT: B64Options = { kind: 'std', pad: true, strict: true };

const STD = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const URL_SAFE = STD.slice(0, 62) + '-_';

/** Encodes one run of bytes. For pieces of a larger file, every piece but the last must be a multiple of 3. */
export function encodeBase64(bytes: Uint8Array, o: B64Options = B64_DEFAULT): string {
  const table = o.kind === 'url' ? URL_SAFE : STD;
  const out: string[] = [];
  let part = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const left = bytes.length - i;
    part += table[n >> 18] + table[(n >> 12) & 63] + (left > 1 ? table[(n >> 6) & 63] : '') + (left > 2 ? table[n & 63] : '');
    if (left < 3 && o.pad) part += left === 1 ? '==' : '=';
    if (part.length >= 8192) { out.push(part); part = ''; }
  }
  out.push(part);
  const text = out.join('');
  return o.kind === 'mime' ? (text.match(/.{1,76}/g)?.join('\r\n') ?? '') : text;
}

export class Base64Error extends Error {
  constructor(readonly code: 'char' | 'short' | 'padding', readonly at: number, readonly char = '') {
    super(code === 'char' ? `"${char}" is not a Base64 character (place ${at + 1})` : code === 'short' ? 'The text is cut off' : 'The = signs are wrong');
  }
}

export function decodeBase64(text: string, o: B64Options = B64_DEFAULT): Uint8Array {
  const table = o.kind === 'url' ? URL_SAFE : STD;
  const values = new Int16Array(128).fill(-1);
  for (let i = 0; i < 64; i++) values[table.charCodeAt(i)] = i;
  // Loose reading accepts either alphabet, so a web address string still opens.
  if (!o.strict) { values[43] = values[45] = 62; values[47] = values[95] = 63; }
  const out = new Uint8Array(Math.floor((text.length * 3) / 4) + 3);
  let n = 0, bits = 0, count = 0, chars = 0, pads = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 61) { pads++; continue; }
    if (c === 10 || c === 13 || (!o.strict && (c === 32 || c === 9))) continue;
    const v = c < 128 ? values[c] : -1;
    if (v < 0) {
      if (!o.strict) continue;
      throw new Base64Error('char', i, String.fromCodePoint(text.codePointAt(i)!));
    }
    if (pads && o.strict) throw new Base64Error('padding', i);
    bits = ((bits << 6) | v) & 0xffffff;
    count += 6;
    chars++;
    if (count >= 8) { count -= 8; out[n++] = (bits >> count) & 255; }
  }
  if (chars % 4 === 1) throw new Base64Error('short', text.length);
  if (o.strict) {
    const need = chars % 4 === 0 ? 0 : 4 - (chars % 4);
    if (pads > need || (o.pad && pads < need)) throw new Base64Error(pads < need ? 'short' : 'padding', text.length);
  }
  return out.slice(0, n);
}

export type TextEncodingId = 'utf-8' | 'utf-16le' | 'latin1';
export function textToBytes(text: string, encoding: TextEncodingId): Uint8Array {
  if (encoding === 'utf-8') return new TextEncoder().encode(text);
  if (encoding === 'latin1') {
    const out = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      if (c > 255) throw new RangeError(`Latin-1 has no "${String.fromCodePoint(text.codePointAt(i)!)}"`);
      out[i] = c;
    }
    return out;
  }
  const out = new Uint8Array(text.length * 2);
  for (let i = 0; i < text.length; i++) { out[i * 2] = text.charCodeAt(i) & 255; out[i * 2 + 1] = text.charCodeAt(i) >> 8; }
  return out;
}

/** Text if the bytes really are text in this encoding, otherwise null. */
export function bytesToText(bytes: Uint8Array, encoding: TextEncodingId): string | null {
  try {
    if (encoding === 'latin1') {
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return /[\x00-\x08\x0e-\x1f]/.test(s) ? null : s;
    }
    const s = new TextDecoder(encoding, { fatal: true }).decode(bytes);
    return /[\x00-\x08\x0e-\x1f]/.test(s) ? null : s;
  } catch {
    return null;
  }
}

export const toHex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export function fromHex(text: string): Uint8Array {
  const clean = text.replace(/\s+/g, '');
  if (clean.length % 2 || /[^0-9a-f]/i.test(clean)) throw new Error('This is not hex: it needs pairs of 0 to 9 and a to f.');
  return Uint8Array.from(clean.match(/../g) ?? [], (h) => parseInt(h, 16));
}

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function toBase32(b: Uint8Array): string {
  let out = '', bits = 0, count = 0;
  for (const x of b) {
    bits = ((bits << 8) | x) & 0xffff; count += 8;
    while (count >= 5) { count -= 5; out += B32[(bits >> count) & 31]; }
  }
  if (count) out += B32[(bits << (5 - count)) & 31];
  return out + '='.repeat((8 - (out.length % 8)) % 8);
}
export function fromBase32(text: string): Uint8Array {
  const clean = text.replace(/[\s=]+/g, '').toUpperCase();
  const out: number[] = [];
  let bits = 0, count = 0;
  for (const c of clean) {
    const v = B32.indexOf(c);
    if (v < 0) throw new Error(`"${c}" is not a Base32 character.`);
    bits = ((bits << 5) | v) & 0xffff; count += 5;
    if (count >= 8) { count -= 8; out.push((bits >> count) & 255); }
  }
  return Uint8Array.from(out);
}

export function toAscii85(b: Uint8Array): string {
  let out = '';
  for (let i = 0; i < b.length; i += 4) {
    const left = Math.min(4, b.length - i);
    let n = 0;
    for (let k = 0; k < 4; k++) n = n * 256 + (b[i + k] ?? 0);
    if (n === 0 && left === 4) { out += 'z'; continue; }
    let five = '';
    for (let k = 0; k < 5; k++) { five = String.fromCharCode(33 + (n % 85)) + five; n = Math.floor(n / 85); }
    out += five.slice(0, left + 1);
  }
  return `<~${out}~>`;
}
export function fromAscii85(text: string): Uint8Array {
  const clean = text.replace(/\s+/g, '').replace(/^<~/, '').replace(/~>$/, '').replace(/z/g, '!!!!!');
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 5) {
    const piece = clean.slice(i, i + 5);
    if (piece.length === 1) throw new Error('The Ascii85 text is cut off.');
    let n = 0;
    for (const c of piece.padEnd(5, 'u')) {
      const v = c.charCodeAt(0) - 33;
      if (v < 0 || v > 84) throw new Error(`"${c}" is not an Ascii85 character.`);
      n = n * 85 + v;
    }
    out.push(...[24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) & 255).slice(0, piece.length - 1));
  }
  return Uint8Array.from(out);
}

export interface DataUrl { type: string; extra: string; base64: boolean; bytes: Uint8Array }
export function parseDataUrl(url: string): DataUrl {
  const text = url.trim();
  if (!/^data:/i.test(text)) throw new Error('A data address starts with "data:".');
  const comma = text.indexOf(',');
  if (comma < 0) throw new Error('A data address needs a comma before its content.');
  const parts = text.slice(5, comma).split(';');
  const base64 = parts.at(-1)?.toLowerCase() === 'base64';
  if (base64) parts.pop();
  const body = text.slice(comma + 1);
  let bytes: Uint8Array;
  if (base64) bytes = decodeBase64(body, { kind: 'std', pad: true, strict: false });
  else {
    try { bytes = new TextEncoder().encode(decodeURIComponent(body)); }
    catch { throw new Error('A % sign in the content is not followed by two hex digits.'); }
  }
  return { type: parts[0] || 'text/plain', extra: parts.slice(1).join('; '), base64, bytes };
}

export function size(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(bytes < 10_000 ? 1 : 0)} kB`;
  return `${(bytes / 1_000_000).toFixed(bytes < 10_000_000 ? 1 : 0)} MB`;
}

// SHA-256 by hand: a host opened over plain http on a local network has no crypto.subtle.
const K = Uint32Array.from('428a2f98 71374491 b5c0fbcf e9b5dba5 3956c25b 59f111f1 923f82a4 ab1c5ed5 d807aa98 12835b01 243185be 550c7dc3 72be5d74 80deb1fe 9bdc06a7 c19bf174 e49b69c1 efbe4786 0fc19dc6 240ca1cc 2de92c6f 4a7484aa 5cb0a9dc 76f988da 983e5152 a831c66d b00327c8 bf597fc7 c6e00bf3 d5a79147 06ca6351 14292967 27b70a85 2e1b2138 4d2c6dfc 53380d13 650a7354 766a0abb 81c2c92e 92722c85 a2bfe8a1 a81a664b c24b8b70 c76c51a3 d192e819 d6990624 f40e3585 106aa070 19a4c116 1e376c08 2748774c 34b0bcb5 391c0cb3 4ed8aa4a 5b9cca4f 682e6ff3 748f82ee 78a5636f 84c87814 8cc70208 90befffa a4506ceb bef9a3f7 c67178f2'.split(' '), (h) => parseInt(h, 16));

export class Sha256 {
  private h = Uint32Array.from([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  private block = new Uint8Array(64);
  private used = 0;
  private total = 0;
  private w = new Uint32Array(64);
  update(data: Uint8Array): this {
    this.total += data.length;
    for (let i = 0; i < data.length;) {
      const take = Math.min(64 - this.used, data.length - i);
      this.block.set(data.subarray(i, i + take), this.used);
      this.used += take; i += take;
      if (this.used === 64) { this.round(); this.used = 0; }
    }
    return this;
  }
  private round(): void {
    const w = this.w, b = this.block;
    for (let i = 0; i < 16; i++) w[i] = (b[i * 4] << 24) | (b[i * 4 + 1] << 16) | (b[i * 4 + 2] << 8) | b[i * 4 + 3];
    const r = (x: number, n: number) => (x >>> n) | (x << (32 - n));
    for (let i = 16; i < 64; i++) w[i] = w[i - 16] + (r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10));
    let [a, bb, c, d, e, f, g, h] = this.h;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = bb; bb = a; a = (t1 + t2) >>> 0;
    }
    [a, bb, c, d, e, f, g, h].forEach((v, i) => { this.h[i] += v; });
  }
  hex(): string {
    const bits = this.total * 8;
    const pad = new Uint8Array(((this.used < 56 ? 56 : 120) - this.used) + 8);
    pad[0] = 0x80;
    for (let i = 0; i < 8; i++) pad[pad.length - 1 - i] = Math.floor(bits / 2 ** (8 * i)) & 255;
    this.update(pad);
    return Array.from(this.h, (x) => x.toString(16).padStart(8, '0')).join('');
  }
}
export const sha256 = (data: Uint8Array): string => new Sha256().update(data).hex();
