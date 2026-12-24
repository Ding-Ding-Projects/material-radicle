// The encrypted container format shared with Material File Encryptor, written here from its
// published layout so files made by either app open in the other. This is an independent
// implementation of the format; no code was taken from that project.
//
//   header (36 bytes) = "HUISRC1\n" (8) | salt (16) | PBKDF2 iterations (u32 BE)
//                       | chunk size (u32 BE) | nonce prefix (4)
//   then for each chunk: plaintext length (u32 BE) | ciphertext | GCM tag (16)
//
//   key     = PBKDF2-HMAC-SHA256(password as UTF-8, salt, iterations), 32 bytes, for AES-256-GCM
//   nonce i = nonce prefix (4) || i as u64 BE (8)
//   AAD i   = header (36) || i as u64 BE (8) || final flag (1 byte: 1 on the last chunk, else 0)
//
// Because the final flag is in the AAD, cutting chunks off the end, adding chunks, or swapping
// chunks all fail the tag check. Every chunk is authenticated before any of it is used, and a
// file is only written out (renamed into place) after the last chunk checked out.
//
// What a container shows without the password: that it is this format, the salt, the iteration
// count, the chunk size, the nonce prefix, and the length of the plaintext (from the number and
// size of the chunks). Nothing else.
import { createCipheriv, createDecipheriv, pbkdf2, randomBytes } from 'node:crypto';
import { open, rename, rm } from 'node:fs/promises';

export const MAGIC = Buffer.from('HUISRC1\n', 'latin1');
export const HEADER_BYTES = 36;
export const TAG_BYTES = 16;
export const DEFAULT_CHUNK = 1024 * 1024;
export const DEFAULT_ITERATIONS = 600_000;
// Bounds for headers read from a file: a hostile header must not make us spin for hours or
// allocate gigabytes.
export const MIN_ITERATIONS = 1_000;
export const MAX_ITERATIONS = 10_000_000;
export const MIN_CHUNK = 1024;
export const MAX_CHUNK = 64 * 1024 * 1024;

export class ContainerError extends Error {}

/** The 32-byte key for a password and salt. The password is only ever held in memory. */
export function deriveKey(password, salt, iterations) {
  if (typeof password !== 'string' || !password) return Promise.reject(new ContainerError('No password was given.'));
  return new Promise((resolve, reject) => pbkdf2(Buffer.from(password, 'utf8'), salt, iterations, 32, 'sha256', (e, key) => (e ? reject(e) : resolve(key))));
}

export function makeHeader({ salt = randomBytes(16), iterations = DEFAULT_ITERATIONS, chunkSize = DEFAULT_CHUNK, prefix = randomBytes(4) } = {}) {
  if (salt.length !== 16 || prefix.length !== 4) throw new ContainerError('The salt must be 16 bytes and the nonce prefix 4 bytes.');
  const h = Buffer.alloc(HEADER_BYTES);
  MAGIC.copy(h, 0);
  Buffer.from(salt).copy(h, 8);
  h.writeUInt32BE(iterations, 24);
  h.writeUInt32BE(chunkSize, 28);
  Buffer.from(prefix).copy(h, 32);
  return h;
}

export function parseHeader(buf) {
  if (!buf || buf.length < HEADER_BYTES || !buf.subarray(0, 8).equals(MAGIC)) throw new ContainerError('This is not an encrypted container of the expected format.');
  const header = Buffer.from(buf.subarray(0, HEADER_BYTES));
  const iterations = header.readUInt32BE(24);
  const chunkSize = header.readUInt32BE(28);
  if (iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) throw new ContainerError('The container asks for an iteration count outside the accepted range.');
  if (chunkSize < MIN_CHUNK || chunkSize > MAX_CHUNK) throw new ContainerError('The container asks for a chunk size outside the accepted range.');
  return { header, salt: header.subarray(8, 24), iterations, chunkSize, prefix: header.subarray(32, 36) };
}

const u64 = (i) => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(i)); return b; };
const nonce = (prefix, i) => Buffer.concat([prefix, u64(i)]);
const aad = (header, i, final) => Buffer.concat([header, u64(i), Buffer.from([final ? 1 : 0])]);

/** One chunk record: length | ciphertext | tag. */
export function sealChunk(key, header, index, plain, final) {
  const prefix = header.subarray(32, 36);
  const c = createCipheriv('aes-256-gcm', key, nonce(prefix, index));
  c.setAAD(aad(header, index, final));
  const body = Buffer.concat([c.update(plain), c.final()]);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(plain.length);
  return Buffer.concat([len, body, c.getAuthTag()]);
}

/** Opens one chunk's ciphertext and tag. Throws when the password, the order or the data is wrong. */
export function openChunk(key, header, index, ciphertext, tag, final) {
  const d = createDecipheriv('aes-256-gcm', key, nonce(header.subarray(32, 36), index));
  d.setAAD(aad(header, index, final));
  d.setAuthTag(tag);
  try { return Buffer.concat([d.update(ciphertext), d.final()]); } catch { throw new ContainerError('Wrong password, or the encrypted data was changed or is incomplete.'); }
}

/** Size of a container holding `size` plaintext bytes. */
export function sealedSize(size, chunkSize = DEFAULT_CHUNK) {
  const chunks = Math.max(1, Math.ceil(size / chunkSize));
  return HEADER_BYTES + size + chunks * (4 + TAG_BYTES);
}

/** Encrypts a whole buffer. Meant for small things such as a manifest or an index. */
export async function sealBuffer(plain, { password, key, salt, iterations = DEFAULT_ITERATIONS, chunkSize = DEFAULT_CHUNK, prefix } = {}) {
  salt ??= randomBytes(16);
  const header = makeHeader({ salt, iterations, chunkSize, prefix });
  key ??= await deriveKey(password, salt, iterations);
  const out = [header];
  const count = Math.max(1, Math.ceil(plain.length / chunkSize));
  for (let i = 0; i < count; i++) out.push(sealChunk(key, header, i, plain.subarray(i * chunkSize, (i + 1) * chunkSize), i === count - 1));
  return Buffer.concat(out);
}

/** Walks the chunk records of a container held in memory. */
export async function openBuffer(sealed, { password, keyFor } = {}) {
  const h = parseHeader(sealed);
  const key = keyFor ? await keyFor(h.salt, h.iterations) : await deriveKey(password, h.salt, h.iterations);
  const out = [];
  let at = HEADER_BYTES;
  for (let i = 0; ; i++) {
    if (at + 4 > sealed.length) throw new ContainerError('The encrypted data is incomplete.');
    const len = sealed.readUInt32BE(at);
    if (len > h.chunkSize) throw new ContainerError('A chunk is larger than the container allows.');
    const end = at + 4 + len + TAG_BYTES;
    if (end > sealed.length) throw new ContainerError('The encrypted data is incomplete.');
    const final = end === sealed.length;
    out.push(openChunk(key, h.header, i, sealed.subarray(at + 4, at + 4 + len), sealed.subarray(at + 4 + len, end), final));
    if (final) return Buffer.concat(out);
    at = end;
  }
}

async function readExactly(fh, length, position) {
  const buf = Buffer.alloc(length);
  let got = 0;
  while (got < length) {
    const { bytesRead } = await fh.read(buf, got, length - got, position + got);
    if (!bytesRead) break;
    got += bytesRead;
  }
  return got === length ? buf : buf.subarray(0, got);
}

/**
 * Writes a container chunk by chunk as plaintext arrives, for data whose total size is known in
 * advance (an upload). Plaintext is held in memory only until a whole chunk is there; nothing in
 * clear is written to disk. After a crash, `resume` keeps the complete chunks and reports where
 * the plaintext has to continue from.
 */
export async function chunkWriter(path, { key, header, size }) {
  const { chunkSize } = parseHeader(header);
  const record = 4 + chunkSize + TAG_BYTES;
  const count = Math.max(1, Math.ceil(size / chunkSize));
  // Made if missing, then opened for positioned writes. Append mode would not allow truncating on
  // Windows, and on Linux it would ignore the write positions.
  await (await open(path, 'a')).close();
  const fh = await open(path, 'r+');
  let st = await fh.stat();
  if (st.size === 0) { await fh.write(header, 0, header.length, 0); st = await fh.stat(); }
  const onDisk = await readExactly(fh, HEADER_BYTES, 0);
  if (!onDisk.equals(header)) { await fh.close(); throw new ContainerError('The partly written container does not belong to this upload.'); }
  // Whole chunks already written. A chunk cut off by a crash is dropped and written again.
  const done = st.size === sealedSize(size, chunkSize) ? count : Math.max(0, Math.min(Math.floor((st.size - HEADER_BYTES) / record), count - 1));
  await fh.truncate(HEADER_BYTES + done * record);
  let pending = [];
  let pendingBytes = 0;
  let index = done;
  const flushOne = async (plain) => {
    const final = index === count - 1;
    // `key` may be a function, so a writer whose key was taken away (a locked disk) stops at once.
    const rec = sealChunk(typeof key === 'function' ? key() : key, header, index, plain, final);
    await fh.write(rec, 0, rec.length, HEADER_BYTES + index * record);
    index++;
  };
  return {
    /** Plaintext bytes already safely written, so the sender continues from here. */
    get received() { return Math.min(size, index * chunkSize + pendingBytes); },
    get committed() { return Math.min(size, index * chunkSize); },
    async push(buf) {
      if (index * chunkSize + pendingBytes + buf.length > size) throw new ContainerError('More data arrived than was announced.');
      let all = Buffer.concat([...pending, buf]);
      while (all.length >= chunkSize || (all.length > 0 && index * chunkSize + all.length === size)) {
        const take = Math.min(chunkSize, all.length);
        await flushOne(all.subarray(0, take));
        all = all.subarray(take);
      }
      pending = all.length ? [Buffer.from(all)] : [];
      pendingBytes = all.length;
    },
    /** For an empty file, the single empty final chunk. */
    async finishEmpty() { if (size === 0 && index === 0) await flushOne(Buffer.alloc(0)); },
    get complete() { return index === count; },
    async sync() { await fh.sync(); },
    async close() { await fh.close(); },
  };
}

/**
 * Encrypts a file into a container. `key` with `salt` and `iterations` skips the slow key step
 * when the caller already holds the key for that salt. The result appears at `dest` only when
 * it is complete.
 */
export async function sealFile(src, dest, { password, key, salt, iterations = DEFAULT_ITERATIONS, chunkSize = DEFAULT_CHUNK, prefix } = {}) {
  salt ??= randomBytes(16);
  const header = makeHeader({ salt, iterations, chunkSize, prefix });
  key ??= await deriveKey(password, salt, iterations);
  const tmp = `${dest}.part-${randomBytes(4).toString('hex')}`;
  const input = await open(src, 'r');
  const out = await open(tmp, 'wx');
  try {
    const size = (await input.stat()).size;
    const count = Math.max(1, Math.ceil(size / chunkSize));
    await out.write(header);
    for (let i = 0; i < count; i++) {
      const plain = await readExactly(input, Math.min(chunkSize, size - i * chunkSize), i * chunkSize);
      await out.write(sealChunk(key, header, i, plain, i === count - 1));
    }
    await out.sync();
  } catch (e) {
    await out.close().catch(() => {}); await input.close().catch(() => {});
    await rm(tmp, { force: true });
    throw e;
  }
  await out.close(); await input.close();
  await rename(tmp, dest);
  return { header };
}

/**
 * Decrypts a container file. Every chunk is checked; on any failure nothing is left at `dest`.
 * `keyFor(salt, iterations)` lets the caller supply keys it already holds.
 */
export async function openFile(src, dest, { password, keyFor } = {}) {
  const input = await open(src, 'r');
  const tmp = `${dest}.part-${randomBytes(4).toString('hex')}`;
  let out;
  try {
    const total = (await input.stat()).size;
    const h = parseHeader(await readExactly(input, HEADER_BYTES, 0));
    const key = keyFor ? await keyFor(h.salt, h.iterations) : await deriveKey(password, h.salt, h.iterations);
    out = await open(tmp, 'wx');
    let at = HEADER_BYTES;
    for (let i = 0; ; i++) {
      const lenBuf = await readExactly(input, 4, at);
      if (lenBuf.length < 4) throw new ContainerError('The encrypted data is incomplete.');
      const len = lenBuf.readUInt32BE(0);
      if (len > h.chunkSize) throw new ContainerError('A chunk is larger than the container allows.');
      const end = at + 4 + len + TAG_BYTES;
      if (end > total) throw new ContainerError('The encrypted data is incomplete.');
      const body = await readExactly(input, len + TAG_BYTES, at + 4);
      const final = end === total;
      await out.write(openChunk(key, h.header, i, body.subarray(0, len), body.subarray(len), final));
      if (final) break;
      at = end;
    }
    await out.sync();
    await out.close(); out = null;
    await input.close();
    await rename(tmp, dest);
  } catch (e) {
    await out?.close().catch(() => {});
    await input.close().catch(() => {});
    await rm(tmp, { force: true });
    throw e;
  }
}

/** Reads the header of a container file without the password. */
export async function readHeader(path) {
  const fh = await open(path, 'r');
  try { return parseHeader(await readExactly(fh, HEADER_BYTES, 0)); } finally { await fh.close(); }
}
