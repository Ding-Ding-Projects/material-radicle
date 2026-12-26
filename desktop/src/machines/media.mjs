// Installation media: only from a Microsoft address or a file the person already has, and only used
// when its SHA-256 is the one the person copied from Microsoft's download page.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, mkdir, open, rename, rm } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fullPath, needRoom } from './disks.mjs';
import { problem } from './problem.mjs';

export function microsoftAddress(link) {
  let url;
  try { url = new URL(link); } catch { url = null; }
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port || !/(^|\.)microsoft\.com$/i.test(url.hostname))
    throw problem('The download link must start with https and point to microsoft.com.', '下載連結要係 https，而且指去 microsoft.com。');
  return url;
}

export function checksum(text) {
  const hex = typeof text === 'string' ? text.trim().toLowerCase() : '';
  if (!/^[0-9a-f]{64}$/.test(hex)) throw problem("Paste the SHA-256 from Microsoft's page: 64 letters and digits.", '貼低 Microsoft 頁面俾嘅 SHA-256：64 個字母同數字。');
  return hex;
}

async function hashFile(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}
const mismatch = () => problem('The checksum does not match, so the file is not used.', 'checksum 唔啱，唔用呢個檔案。');

async function download(fetcher, link, target, expected) {
  let url = microsoftAddress(link);
  let response;
  // Redirects are followed by hand so every step stays on a Microsoft address.
  for (let hop = 0; ; hop++) {
    response = await fetcher(url, { redirect: 'manual' });
    if (response.status < 300 || response.status > 399) break;
    if (hop > 5) throw problem('The link redirects too many times.', '條連結轉嚟轉去太多次。');
    url = microsoftAddress(new URL(response.headers.get('location'), url).href);
  }
  if (!response.ok || !response.body) throw problem(`Microsoft answered ${response.status}. Get a fresh link.`, `Microsoft 回覆 ${response.status}，攞過條新連結啦。`);
  // Windows media is a few GB; a missing size is taken as 8 GB, and the download stops past 16 GB.
  const declared = Number(response.headers.get('content-length')) || 8 * 1024 ** 3;
  if (declared > 16 * 1024 ** 3) throw problem('That file is far larger than Windows media.', '嗰個檔大過 Windows 安裝檔好多。');
  await needRoom(dirname(target), declared);
  const part = `${target}.part`;
  const out = await open(part, 'w');
  const hash = createHash('sha256');
  try {
    let got = 0;
    for await (const chunk of response.body) { got += chunk.length; if (got > 16 * 1024 ** 3) throw problem('The download is far larger than Windows media, so it was stopped.', '下載大過 Windows 安裝檔好多，已經停咗。'); hash.update(chunk); await out.write(chunk); }
    await out.close();
    if (hash.digest('hex') !== expected) throw mismatch();
    await rename(part, target);
  } catch (e) {
    await out.close().catch(() => {});
    await rm(part, { force: true });
    throw e;
  }
}

/** The path of checked media. A downloaded file is kept under its checksum and checked again next time. */
export async function media({ fetcher, folder, link, path, sha256 }) {
  const expected = checksum(sha256);
  if (path) {
    if (extname(fullPath(path)).toLowerCase() !== '.iso' || /["\x00-\x1f]/.test(path)) throw problem('Choose an ISO file.', '要揀 ISO 檔。');
    if ((await hashFile(path)) !== expected) throw mismatch();
    return fullPath(path);
  }
  microsoftAddress(link);
  await mkdir(folder, { recursive: true });
  const target = join(folder, `${expected.slice(0, 16)}.iso`);
  const kept = await lstat(target).catch(() => null);
  if (kept) {
    if ((await hashFile(target)) !== expected) throw mismatch();
    return target;
  }
  await download(fetcher, link, target, expected);
  return target;
}
