// The encryption of Storage. Every primitive comes from libsodium: Argon2id turns the password into
// a key, XChaCha20-Poly1305 seals names and the file key, and its secretstream seals file contents
// in pieces, so a changed, swapped, repeated or missing piece is noticed.
import sodiumModule from 'libsodium-wrappers-sumo';

type Sodium = typeof import('libsodium-wrappers-sumo');
export const sodium = ((sodiumModule as unknown as { default?: Sodium }).default ?? sodiumModule) as Sodium;
export const ready = (): Promise<void> => sodium.ready;

export const PIECE = 1024 * 1024;
export const OVERHEAD = 17; // libsodium adds this to every piece
export const STREAM_HEAD = 24;
export const KDF = { ops: 3, mem: 64 * 1024 * 1024 }; // RFC 9106, the choice for less memory
const LIMITS = { ops: 12, mem: 512 * 1024 * 1024 };

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });
export const bytes = (s: string): Uint8Array => enc.encode(s);
export const b64 = (b: Uint8Array): string => sodium.to_base64(b, sodium.base64_variants.ORIGINAL);
export const unb64 = (s: string): Uint8Array => sodium.from_base64(s, sodium.base64_variants.ORIGINAL);
export const newId = (): string => sodium.to_hex(sodium.randombytes_buf(16));

export class WrongPassword extends Error { constructor() { super('That is not the password. Nothing was changed.'); } }
export class Damaged extends Error { constructor(what: string) { super(what); } }

/** What `vault.key` holds. Nothing in it is secret by itself: the key inside is sealed with the password. */
export interface KeyFile { v: 1; id: string; kdf: { alg: 'argon2id13'; ops: number; mem: number; salt: string }; nonce: string; box: string; proof: string; check: string }
export type Derive = (password: string, salt: Uint8Array, ops: number, mem: number) => Promise<Uint8Array>;

/** The same word typed on two keyboards can arrive as different characters, so it is normalised first. */
export const derive: Derive = async (password, salt, ops, mem) => {
  await ready();
  return sodium.crypto_pwhash(32, bytes(password.normalize('NFC')), salt, ops, mem, sodium.crypto_pwhash_ALG_ARGON2ID13);
};

const sub = (key: Uint8Array, n: number) => sodium.crypto_kdf_derive_from_key(32, n, 'mrstore1', key);
/** The four keys made from the one random key of a Storage. */
export interface Keys { master: Uint8Array; data: Uint8Array; meta: Uint8Array; proof: Uint8Array; copy: Uint8Array }
export const keysFrom = (master: Uint8Array): Keys => ({ master, data: sub(master, 1), meta: sub(master, 2), proof: sub(master, 3), copy: sub(master, 4) });
export const forget = (k: Keys): void => { for (const x of Object.values(k)) (x as Uint8Array).fill(0); };

const checkOf = (k: Omit<KeyFile, 'check'>): string => b64(sodium.crypto_generichash(16, bytes([k.v, k.id, k.kdf.alg, k.kdf.ops, k.kdf.mem, k.kdf.salt, k.nonce, k.box, k.proof].join('|')), null));
const aadOf = (id: string) => bytes(`key:${id}`);

export async function sealKey(master: Uint8Array, password: string, id: string, how: Derive, kdf = KDF): Promise<KeyFile> {
  const salt = sodium.randombytes_buf(sodium.crypto_pwhash_SALTBYTES);
  const wrap = await how(password, salt, kdf.ops, kdf.mem);
  const nonce = sodium.randombytes_buf(sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES);
  const box = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(master, aadOf(id), null, nonce, wrap);
  wrap.fill(0);
  const body = { v: 1 as const, id, kdf: { alg: 'argon2id13' as const, ops: kdf.ops, mem: kdf.mem, salt: b64(salt) }, nonce: b64(nonce), box: b64(box), proof: b64(sodium.crypto_auth(bytes(id), sub(master, 3))) };
  return { ...body, check: checkOf(body) };
}

/** Reads a key file. The check only tells a damaged file from a wrong password; it protects nothing. */
export function parseKeyFile(raw: Uint8Array | null): KeyFile | null {
  if (!raw) return null;
  try {
    const k = JSON.parse(dec.decode(raw)) as KeyFile;
    if (k.v !== 1 || !/^[0-9a-f]{32}$/.test(k.id) || k.kdf.alg !== 'argon2id13' || k.check !== checkOf(k)) return null;
    if (!(k.kdf.ops >= 1 && k.kdf.ops <= LIMITS.ops && k.kdf.mem >= 8192 && k.kdf.mem <= LIMITS.mem)) return null;
    return k;
  } catch { return null; }
}

export async function openKey(file: KeyFile, password: string, how: Derive): Promise<Uint8Array> {
  const wrap = await how(password, unb64(file.kdf.salt), file.kdf.ops, file.kdf.mem);
  try { return sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(null, unb64(file.box), aadOf(file.id), unb64(file.nonce), wrap); }
  catch { throw new WrongPassword(); }
  finally { wrap.fill(0); }
}

/** Whether a key kept by the phone belongs to this Storage. */
export function fits(file: KeyFile, master: Uint8Array): boolean {
  try { return master.length === 32 && sodium.crypto_auth_verify(unb64(file.proof), bytes(file.id), sub(master, 3)); } catch { return false; }
}

/** Seals the name, size and picture of a file. Padding hides how long the name is. */
export function sealMeta(meta: object, id: string, keys: Keys): Uint8Array {
  const nonce = sodium.randombytes_buf(sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES);
  const box = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(sodium.pad(bytes(JSON.stringify(meta)), 512), bytes(`meta:${id}`), null, nonce, keys.meta);
  const out = new Uint8Array(nonce.length + box.length);
  out.set(nonce); out.set(box, nonce.length);
  return out;
}
export function openMeta<T>(raw: Uint8Array, id: string, keys: Keys): T {
  const n = sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES;
  try { return JSON.parse(dec.decode(sodium.unpad(sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(null, raw.subarray(n), bytes(`meta:${id}`), raw.subarray(0, n), keys.meta), 512))) as T; }
  catch { throw new Damaged('The name of this file cannot be read.'); }
}

/** Seals a file piece by piece. The last piece is marked, so a file that was cut off cannot pass for a whole one. */
export function sealer(id: string, keys: Keys): { head: Uint8Array; seal(piece: Uint8Array, last: boolean): Uint8Array } {
  const { state, header } = sodium.crypto_secretstream_xchacha20poly1305_init_push(keys.data);
  const aad = bytes(`data:${id}`);
  return { head: header, seal: (piece, last) => sodium.crypto_secretstream_xchacha20poly1305_push(state, piece, aad, last ? sodium.crypto_secretstream_xchacha20poly1305_TAG_FINAL : sodium.crypto_secretstream_xchacha20poly1305_TAG_MESSAGE) };
}
export function opener(id: string, head: Uint8Array, keys: Keys): (piece: Uint8Array) => { data: Uint8Array; last: boolean } {
  const state = sodium.crypto_secretstream_xchacha20poly1305_init_pull(head, keys.data);
  const aad = bytes(`data:${id}`);
  return (piece) => {
    type Got = { message: Uint8Array; tag: number } | false;
    let r = false as Got;
    try { r = sodium.crypto_secretstream_xchacha20poly1305_pull(state, piece, aad) as unknown as Got; } catch { /* too short to be a piece */ }
    if (!r) throw new Damaged('This file was changed or damaged, so it was not opened.');
    return { data: r.message, last: r.tag === sodium.crypto_secretstream_xchacha20poly1305_TAG_FINAL };
  };
}
/** How many bytes a file of this size takes once it is sealed. */
export const sealedSize = (size: number): number => STREAM_HEAD + size + Math.max(1, Math.ceil(size / PIECE)) * OVERHEAD;
