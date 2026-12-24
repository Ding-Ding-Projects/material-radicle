// Whole files to Base64 text and back, read in pieces, and checked by turning the result round
// again. Runs in the worker.
import { B64Options, B64_DEFAULT, Sha256, decodeBase64, encodeBase64, sha256 } from './bytes';

/** The largest file either direction takes: the result is held in memory until it is saved. */
export const FILE_LIMIT = 200_000_000;
const PIECE = 57 * 1024 * 16; // a multiple of 3 and of 57, so 76-character lines join up

export interface Coded { data: Uint8Array; sha: string; checked: boolean }
export type Progress = (done: number) => void;

function join(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export function encodeFile(input: Uint8Array, o: B64Options = B64_DEFAULT, progress?: Progress): Coded {
  if (input.length > FILE_LIMIT) throw new Error('This file is over the 200 MB limit.');
  const parts: Uint8Array[] = [];
  const before = new Sha256(), after = new Sha256();
  const ascii = new TextEncoder();
  for (let i = 0; i < input.length; i += PIECE) {
    const piece = input.subarray(i, i + PIECE);
    let text = encodeBase64(piece, o);
    if (o.kind === 'mime' && i + PIECE < input.length) text += '\r\n';
    before.update(piece);
    after.update(decodeBase64(text, { ...o, strict: false }));
    parts.push(ascii.encode(text));
    progress?.(Math.min(1, (i + PIECE) / input.length));
  }
  const sha = before.hex();
  return { data: join(parts), sha, checked: sha === after.hex() };
}

/** Decodes Base64 text held as bytes. Line breaks and either alphabet are fine; anything else stops
 *  it, because skipping a stray character would hand back a damaged file as a good one. */
export function decodeFile(input: Uint8Array, _o: B64Options = B64_DEFAULT, progress?: Progress): Coded {
  if (input.length > FILE_LIMIT) throw new Error('This file is over the 200 MB limit.');
  const bom = input[0] === 0xef && input[1] === 0xbb && input[2] === 0xbf ? 3 : 0;
  const text = new TextDecoder('latin1').decode(input.subarray(bom)).replace(/\s+/g, '');
  const comma = text.startsWith('data:') ? text.indexOf(',') : -1;
  const body = (comma >= 0 ? text.slice(comma + 1) : text).replace(/-/g, '+').replace(/_/g, '/');
  const data = decodeBase64(body, { kind: 'std', pad: false, strict: true });
  progress?.(1);
  const again = decodeBase64(encodeBase64(data), B64_DEFAULT);
  const sha = sha256(data);
  return { data, sha, checked: sha === sha256(again) };
}
