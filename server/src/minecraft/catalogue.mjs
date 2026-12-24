// The publisher's version list and server downloads. Only Mojang addresses are asked, and a file is
// kept only when its size and checksum match what the publisher says.
import { createHash } from 'node:crypto';
import { writeFile, rename, rm } from 'node:fs/promises';
import { refuse } from './say.mjs';

export const MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const HOSTS = new Set(['piston-meta.mojang.com', 'piston-data.mojang.com', 'launcher.mojang.com', 'launchermeta.mojang.com']);
const LIMIT = 300 * 1024 * 1024;

async function get(fetcher, address) {
  const url = new URL(address);
  if (url.protocol !== 'https:' || !HOSTS.has(url.hostname)) refuse('The publisher list points somewhere else, so nothing was fetched.', '發行商張清單指去第二度，所以乜都冇攞。');
  let res;
  try { res = await fetcher(url.href, { redirect: 'error', signal: AbortSignal.timeout(120_000) }); }
  catch { refuse('The publisher could not be reached. Check the connection and try again.', '聯絡唔到發行商，睇下網絡再試。'); }
  if (!res.ok) refuse(`The publisher answered ${res.status}.`, `發行商回咗 ${res.status}。`);
  return res;
}

export async function versions(fetcher = fetch) {
  const all = await (await get(fetcher, MANIFEST)).json();
  return all.versions.map((v) => ({ id: v.id, type: v.type, released: v.releaseTime, url: v.url, sha1: v.sha1 }));
}

/** What the publisher says about one version: the server file, and the Java it needs. */
export async function details(version, fetcher = fetch) {
  const entry = (await versions(fetcher)).find((v) => v.id === version);
  if (!entry) refuse('The publisher does not list that version.', '發行商冇列呢個版本。');
  const body = Buffer.from(await (await get(fetcher, entry.url)).arrayBuffer());
  if (entry.sha1 && createHash('sha1').update(body).digest('hex') !== entry.sha1) refuse('The version description does not match its checksum.', '版本說明對唔上校驗碼。');
  const info = JSON.parse(body.toString('utf8'));
  return { server: info.downloads?.server, java: info.javaVersion?.majorVersion ?? 8 };
}

/** Fetches the server file of a version to `path`. Nothing is left there unless it checks out. */
export async function download(version, path, fetcher = fetch) {
  const { server, java } = await details(version, fetcher);
  if (!server?.url || !server.sha1) refuse('The publisher offers no server file for this version.', '發行商冇提供呢個版本嘅伺服器檔。');
  if (!(server.size > 0 && server.size <= LIMIT)) refuse('The server file has an unexpected size.', '伺服器檔嘅大小唔對路。');
  const bytes = Buffer.from(await (await get(fetcher, server.url)).arrayBuffer());
  if (bytes.length !== server.size || createHash('sha1').update(bytes).digest('hex') !== server.sha1) refuse('The downloaded file does not match the publisher checksum, so it was thrown away.', '下載返嚟嘅檔對唔上發行商校驗碼，已經掉咗。');
  const part = `${path}.part`;
  try { await writeFile(part, bytes); await rename(part, path); } finally { await rm(part, { force: true }); }
  return { java, size: server.size, sha1: server.sha1 };
}
