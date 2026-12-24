// Resumable HTTPS download with a SHA-256 check.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, rename, rm, stat } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { StepError, throwIfCancelled, CancelledError } from './errors.mjs';
import { L } from './text.mjs';
import { exclusive } from './lock.mjs';

export async function sha256File(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

export async function download(url, options = {}) {
  const address = new URL(url);
  if (address.protocol !== 'https:') throw new StepError(L('Only https downloads are allowed.', '只准用 https 下載。'));
  const file = options.dest ?? join(options.folder, basename(address.pathname));
  return exclusive(file, () => fetchFile(url, address, file, options), options.signal);
}

async function fetchFile(url, address, file, { sha256, resume = true, signal, onProgress, fetchImpl = fetch }) {
  await mkdir(dirname(file), { recursive: true });
  if (sha256 && (await stat(file).catch(() => null)) && (await sha256File(file)) === sha256.toLowerCase()) return file;
  const part = `${file}.part`;
  let have = resume ? (await stat(part).catch(() => null))?.size ?? 0 : 0;
  try {
    const response = await fetchImpl(address, { signal, headers: have ? { range: `bytes=${have}-` } : {} });
    if (response.status !== 416) {
      if (!response.ok) throw new StepError(L(`The download answered HTTP ${response.status}.`, `下載回應 HTTP ${response.status}。`), { recovery: [L(`Check the address and your connection: ${url}`, `檢查網址同網絡：${url}`)] });
      if (response.status !== 206) have = 0;
      const total = have + Number(response.headers.get('content-length') ?? 0);
      const handle = await open(part, have ? 'a' : 'w');
      try {
        for await (const chunk of response.body) {
          throwIfCancelled(signal);
          await handle.write(chunk);
          have += chunk.length;
          onProgress?.(have, total);
        }
      } finally {
        await handle.close();
      }
    }
  } catch (error) {
    if (signal?.aborted) throw new CancelledError();
    if (error instanceof StepError) throw error;
    throw new StepError(L(`The download stopped: ${error.message}`, `下載中斷：${error.message}`), { recovery: [L('Run it again. The part already downloaded is kept and resumed.', '再試一次，已下載嘅部分會保留並繼續。')], cause: error });
  }
  if (sha256) {
    const actual = await sha256File(part);
    if (actual !== sha256.toLowerCase()) {
      await rm(part, { force: true });
      throw new StepError(L(`The downloaded file does not match its checksum (got ${actual}).`, `下載嘅檔案同校驗碼唔吻合（實際係 ${actual}）。`), { recovery: [L('The bad file was deleted. Try the download again.', '壞咗嘅檔案已刪除，請重新下載。')] });
    }
  }
  await rm(file, { force: true });
  await rename(part, file);
  return file;
}
