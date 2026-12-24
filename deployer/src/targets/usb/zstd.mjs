// Unpacks a .zst disk image (Node 20 has no built-in zstd) and hashes what comes out.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { open, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { Decompress } from './vendor/fzstd.mjs';
import { StepError, throwIfCancelled } from '../../core/errors.mjs';
import { L } from '../../core/text.mjs';
import { exclusive } from '../../core/lock.mjs';

async function hashFile(path, signal) {
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of createReadStream(path, { highWaterMark: 1 << 22 })) {
    throwIfCancelled(signal);
    hash.update(chunk);
    bytes += chunk.length;
  }
  return { path, sha256: hash.digest('hex'), bytes };
}

// Returns { path, sha256, bytes } of the unpacked image; a file that is not .zst is used as it is.
export async function unpack(path, options = {}) {
  if (!path.endsWith('.zst')) return hashFile(path, options.signal);
  return exclusive(path.slice(0, -4), () => unpackZst(path, options), options.signal);
}

async function unpackZst(path, { signal, onProgress }) {
  const raw = path.slice(0, -4);
  const note = `${raw}.json`;
  const source = await stat(path);
  const stamp = `${source.size}-${Math.round(source.mtimeMs)}`;
  const known = await readFile(note, 'utf8').then(JSON.parse).catch(() => null);
  // The writer hashes the image again before it erases anything, so a changed file is caught.
  if (known?.stamp === stamp && (await stat(raw).catch(() => null))?.size === known.bytes) return { path: raw, sha256: known.sha256, bytes: known.bytes };

  const temp = `${raw}.unpacking`;
  const hash = createHash('sha256');
  let pending = [];
  let bytes = 0;
  let read = 0;
  let finished = false;
  const stream = new Decompress((chunk, final) => {
    pending.push(Buffer.from(chunk));
    finished ||= !!final;
  });
  const out = await open(temp, 'w');
  try {
    const flush = async () => {
      for (const chunk of pending) {
        hash.update(chunk);
        await out.write(chunk, 0, chunk.length, bytes);
        bytes += chunk.length;
      }
      pending = [];
    };
    for await (const chunk of createReadStream(path, { highWaterMark: 1 << 20 })) {
      throwIfCancelled(signal);
      // Small pieces keep the memory bounded even where the image is mostly zeros.
      for (let at = 0; at < chunk.length; at += 4096) {
        stream.push(chunk.subarray(at, at + 4096));
        if (pending.length > 64) await flush();
      }
      await flush();
      read += chunk.length;
      onProgress?.(read, source.size);
    }
    stream.push(new Uint8Array(0), true);
    await flush();
    await out.close();
  } catch (error) {
    await out.close().catch(() => {});
    await rm(temp, { force: true });
    if (error.name === 'CancelledError') throw error;
    throw new StepError(L(`The image could not be unpacked: ${error.message}`, `映像解壓唔到：${error.message}`), {
      recovery: [L(`Delete ${path} and try again. Check there is at least 15 GB of free space.`, `刪除 ${path} 再試。確保有最少 15 GB 空間。`)],
    });
  }
  if (!bytes) throw new StepError(L('The unpacked image is empty.', '解壓出嚟嘅映像係空嘅。'));
  await rm(raw, { force: true });
  await rename(temp, raw);
  const sha256 = hash.digest('hex');
  await writeFile(note, JSON.stringify({ stamp, sha256, bytes }));
  return { path: raw, sha256, bytes };
}
