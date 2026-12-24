// Splitting data that is too big for one Radicle fetch into parts, and joining it back.
//
// A Radicle node refuses to receive more than limits.fetchPackReceive in one fetch (500 MiB by
// default). Data bigger than that is cut into parts that each stay comfortably under the limit
// (480 MiB by default). Each part later goes into a Radicle repository of its own, and one master
// repository holds the manifest that says which part repositories exist, in which order, and the
// size and SHA-256 of each. Joining checks every part against the manifest before a single byte
// is written, so a missing, changed, swapped or reordered part is refused, never half-used.
//
// This module only works with files on disk; split-radicle.mjs puts parts into repositories.
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, readFile, rename, rm, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { sealBuffer, openBuffer, DEFAULT_ITERATIONS } from './encrypted-container.mjs';

export const KiB = 1024;
export const MiB = 1024 * KiB;
export const GiB = 1024 * MiB;
/** Radicle's default for limits.fetchPackReceive. */
export const DEFAULT_FETCH_LIMIT = 500 * MiB;
/** The default part size: 20 MiB below the default limit, for Git's own pack overhead. */
export const DEFAULT_PART_SIZE = 480 * MiB;
export const FORMAT = 'material-radicle/split/v1';
const RID = /^rad:z[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const SHA = /^[0-9a-f]{64}$/;

/** Room left under the limit for what Git and Radicle add around a part: 3%, at least 64 KiB. */
export const headroom = (limit) => Math.max(64 * KiB, Math.ceil(limit * 0.03));

/** Reads a size such as 500, "500 MiB", "1.5GiB" or "480MB" into bytes, or null. */
export function parseSize(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? value : null;
  const m = /^\s*(\d+(?:\.\d+)?)\s*(B|KB|KiB|MB|MiB|GB|GiB)?\s*$/i.exec(String(value ?? ''));
  if (!m) return null;
  const unit = (m[2] ?? 'B').toLowerCase();
  const mult = { b: 1, kb: 1000, kib: KiB, mb: 1000 ** 2, mib: MiB, gb: 1000 ** 3, gib: GiB }[unit];
  const n = Math.floor(Number(m[1]) * mult);
  return n > 0 && Number.isSafeInteger(n) ? n : null;
}

/**
 * The fetch limit in use: SPLIT_FETCH_LIMIT when set (tests and the live check lower it), else
 * the node's own node.limits.fetchPackReceive from its config, else Radicle's default of 500 MiB.
 */
export async function fetchLimit({ env = process.env, configPath } = {}) {
  const forced = parseSize(env.SPLIT_FETCH_LIMIT);
  if (forced) return forced;
  try {
    const path = configPath ?? join(env.RAD_HOME ?? join(homedir(), '.radicle'), 'config.json');
    const config = JSON.parse(await readFile(path, 'utf8'));
    const set = parseSize(config?.node?.limits?.fetchPackReceive);
    if (set) return set;
  } catch { /* no config: the default applies */ }
  return DEFAULT_FETCH_LIMIT;
}

/** The part size for a limit: the wanted size when it fits under the limit with room, else refused. */
export function partSizeFor(limit = DEFAULT_FETCH_LIMIT, wanted) {
  const max = limit - headroom(limit);
  const size = wanted ?? (limit === DEFAULT_FETCH_LIMIT ? DEFAULT_PART_SIZE : max);
  if (!Number.isSafeInteger(size) || size < 1) throw new Error('The part size must be a whole number of bytes.');
  if (size > max) throw new Error(`A part of ${size} bytes would not fit in one fetch of at most ${limit} bytes with room for Git's own data. Use ${max} bytes or less.`);
  return size;
}

/** Byte ranges [start, end) for cutting `total` bytes into parts. Empty data still has one part. */
export function partRanges(total, partSize) {
  if (total === 0) return [[0, 0]];
  const out = [];
  for (let s = 0; s < total; s += partSize) out.push([s, Math.min(total, s + partSize)]);
  return out;
}

/** Reads the bytes [start, end) of several files laid end to end. */
export async function* readRange(segments, start, end) {
  let base = 0;
  for (const seg of segments) {
    const segEnd = base + seg.length;
    if (segEnd > start && base < end) {
      const from = Math.max(start, base) - base;
      const to = Math.min(end, segEnd) - base;
      if (to > from) yield* createReadStream(seg.path, { start: (seg.offset ?? 0) + from, end: (seg.offset ?? 0) + to - 1 });
    }
    base = segEnd;
    if (base >= end) break;
  }
}

export async function hashFile(path) {
  const h = createHash('sha256');
  let size = 0;
  for await (const chunk of createReadStream(path)) { h.update(chunk); size += chunk.length; }
  return { size, sha256: h.digest('hex') };
}

/** Writes the bytes [start, end) of `segments` to `dest`, returning its size and SHA-256. */
export async function writeRange(segments, start, end, dest) {
  const tmp = `${dest}.tmp-${randomBytes(4).toString('hex')}`;
  const fh = await open(tmp, 'wx');
  const h = createHash('sha256');
  let size = 0;
  try {
    for await (const chunk of readRange(segments, start, end)) { h.update(chunk); size += chunk.length; await fh.write(chunk); }
    await fh.sync();
  } finally { await fh.close(); }
  if (size !== end - start) { await rm(tmp, { force: true }); throw new Error('A source file got shorter while it was being split.'); }
  await rename(tmp, dest);
  return { size, sha256: h.digest('hex') };
}

export const partName = (i) => `part-${String(i + 1).padStart(5, '0')}.bin`;

/**
 * Cuts files laid end to end (`segments`: [{ path, length, offset? }]) into part files in `outDir`.
 * `done` holds parts finished before a crash ({ index, size, sha256 }); a part whose file is still
 * there with that size and hash is kept, anything else is cut again. `onPart` is told of each
 * finished part, so the caller can write its journal before the next one starts.
 */
export async function splitToParts(segments, outDir, { partSize = DEFAULT_PART_SIZE, done = [], onPart } = {}) {
  await mkdir(outDir, { recursive: true });
  const total = segments.reduce((n, s) => n + s.length, 0);
  const parts = [];
  for (const [i, [start, end]] of partRanges(total, partSize).entries()) {
    const file = join(outDir, partName(i));
    const before = done.find((d) => d.index === i);
    if (before) {
      const s = await stat(file).catch(() => null);
      if (s?.size === before.size && s.size === end - start && (await hashFile(file)).sha256 === before.sha256) { parts.push({ index: i, size: before.size, sha256: before.sha256, file }); continue; }
    }
    const { size, sha256 } = await writeRange(segments, start, end, file);
    const part = { index: i, size, sha256, file };
    parts.push(part);
    await onPart?.(part);
  }
  return { total, parts };
}

/** SHA-256 and size of files laid end to end. */
export async function hashSegments(segments) {
  const h = createHash('sha256');
  let size = 0;
  for (const seg of segments) for await (const c of readRange([seg], 0, seg.length)) { h.update(c); size += c.length; }
  return { size, sha256: h.digest('hex') };
}

/** Builds a manifest and checks that it is well formed. */
export function makeManifest({ kind, name, partSize, total, parts, extra }) {
  const m = { format: FORMAT, kind, name: String(name ?? '').slice(0, 200), partSize, total: { size: total.size, sha256: total.sha256 }, parts: parts.map((p, index) => ({ index, rid: p.rid, size: p.size, sha256: p.sha256 })), ...(extra ? { extra } : {}) };
  checkManifest(m);
  return m;
}

export function checkManifest(m) {
  const bad = (why) => { throw new Error(`The manifest is not usable: ${why}.`); };
  if (!m || m.format !== FORMAT) bad('it is not a manifest of this format');
  if (!['file', 'disk', 'git-history'].includes(m.kind)) bad('it names an unknown kind of data');
  if (!Array.isArray(m.parts) || m.parts.length < 1 || m.parts.length > 100_000) bad('it lists no parts or too many');
  let sum = 0;
  m.parts.forEach((p, i) => {
    if (p.index !== i) bad('the parts are not in order');
    if (p.rid !== undefined && !RID.test(p.rid)) bad(`part ${i + 1} has no usable repository id`);
    if (!Number.isSafeInteger(p.size) || p.size < 0) bad(`part ${i + 1} has no usable size`);
    if (!SHA.test(p.sha256 ?? '')) bad(`part ${i + 1} has no usable SHA-256`);
    sum += p.size;
  });
  if (!m.total || m.total.size !== sum || !SHA.test(m.total.sha256 ?? '')) bad('the total does not add up');
  return m;
}

// The master repository holds master.json. For data that is not encrypted it carries the whole
// manifest. For encrypted data it carries only what any copy needs before the password is typed:
//   format, "encrypted": true, and the ordered list of part repository ids (so the parts can be
//   fetched). The manifest itself (names, sizes, hashes, file list) is in manifest.sealed, a
//   container encrypted with the same password. Someone without the password therefore sees: the
//   format name, the number of parts and their ids, the length of manifest.sealed, and what Radicle
//   shows of any repository (its name, description, delegate and the size of what it holds).
export async function masterFiles(manifest, { password, key, salt, iterations = DEFAULT_ITERATIONS, prefix } = {}) {
  checkManifest(manifest);
  if (!password && !key) return { 'master.json': Buffer.from(`${JSON.stringify({ format: FORMAT, encrypted: false, manifest }, null, 2)}\n`) };
  const sealed = await sealBuffer(Buffer.from(JSON.stringify(manifest)), { password, key, salt, iterations, prefix });
  const header = { format: FORMAT, encrypted: true, parts: manifest.parts.map((p) => p.rid) };
  return { 'master.json': Buffer.from(`${JSON.stringify(header, null, 2)}\n`), 'manifest.sealed': sealed };
}

/** Reads a master repository's files back into a manifest. Encrypted ones need the password. */
export async function readMaster(dir, { password, keyFor } = {}) {
  const head = JSON.parse(await readFile(join(dir, 'master.json'), 'utf8'));
  if (head?.format !== FORMAT) throw new Error('That repository is not a master repository of this format.');
  if (!head.encrypted) return { encrypted: false, manifest: checkManifest(head.manifest), parts: head.manifest.parts.map((p) => p.rid) };
  const parts = Array.isArray(head.parts) ? head.parts : [];
  if (!parts.every((r) => RID.test(r))) throw new Error('The master repository lists a part that is not a repository id.');
  if (!password && !keyFor) return { encrypted: true, manifest: null, parts };
  const manifest = checkManifest(JSON.parse((await openBuffer(await readFile(join(dir, 'manifest.sealed')), { password, keyFor })).toString('utf8')));
  if (manifest.parts.map((p) => p.rid).join() !== parts.join()) throw new Error('The clear list of parts does not match the encrypted manifest.');
  return { encrypted: true, manifest, parts };
}

/**
 * Checks parts against the manifest: same count, and each file's size and SHA-256 at its place.
 * Returns the list of problems; an empty list means every part is right.
 */
export async function checkParts(manifest, files) {
  checkManifest(manifest);
  const problems = [];
  if (files.length !== manifest.parts.length) problems.push(`The manifest lists ${manifest.parts.length} parts, but ${files.length} were given.`);
  for (const [i, p] of manifest.parts.entries()) {
    const file = files[i];
    if (!file) { problems.push(`Part ${i + 1} is missing.`); continue; }
    const s = await stat(file).catch(() => null);
    if (!s?.isFile()) { problems.push(`Part ${i + 1} is missing.`); continue; }
    if (s.size !== p.size) { problems.push(`Part ${i + 1} has ${s.size} bytes, the manifest says ${p.size}.`); continue; }
    if ((await hashFile(file)).sha256 !== p.sha256) problems.push(`Part ${i + 1} does not match its SHA-256: it was changed, damaged or is in the wrong place.`);
  }
  return problems;
}

/**
 * Joins parts into `dest`. Every part is checked first; with any problem nothing is written. The
 * joined data is checked against the total SHA-256 before it is moved into place.
 */
export async function rejoin(manifest, files, dest) {
  const problems = await checkParts(manifest, files);
  if (problems.length) { const e = new Error(problems.join(' ')); e.problems = problems; throw e; }
  const tmp = `${dest}.joining-${randomBytes(4).toString('hex')}`;
  const fh = await open(tmp, 'wx');
  const h = createHash('sha256');
  try {
    for (const f of files) for await (const c of createReadStream(f)) { h.update(c); await fh.write(c); }
    await fh.sync();
  } finally { await fh.close(); }
  if (h.digest('hex') !== manifest.total.sha256) { await rm(tmp, { force: true }); throw new Error('The joined data does not match the total SHA-256.'); }
  await rename(tmp, dest);
  return { size: manifest.total.size, sha256: manifest.total.sha256 };
}
