// Version lists and server downloads from the three publishers: Mojang, PaperMC and FabricMC. Only
// their addresses are asked, and a file is kept only when its checksum matches what they say.
import { createHash } from 'node:crypto';
import { writeFile, rename, rm, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { refuse } from './say.mjs';

export const MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const PAPER = 'https://fill.papermc.io/v3/projects/paper';
const FABRIC = 'https://meta.fabricmc.net/v2/versions';
const MAVEN = 'https://maven.fabricmc.net/';
const HOSTS = new Set(['piston-meta.mojang.com', 'piston-data.mojang.com', 'launcher.mojang.com', 'launchermeta.mojang.com', 'fill.papermc.io', 'fill-data.papermc.io', 'meta.fabricmc.net', 'maven.fabricmc.net', 'api.modrinth.com', 'cdn.modrinth.com']);
// PaperMC asks every client to say what it is.
const AGENT = 'material-radicle (https://github.com/Ding-Ding-Projects/material-radicle)';
export const KINDS = ['vanilla', 'paper', 'fabric'];
export const FABRIC_MAIN = 'net.fabricmc.loader.impl.launch.knot.KnotServer';
const LIMIT = 300 * 1024 * 1024;

export async function get(fetcher, address) {
  const url = new URL(address);
  if (url.protocol !== 'https:' || !HOSTS.has(url.hostname)) refuse('The publisher list points somewhere else, so nothing was fetched.', '發行商張清單指去第二度，所以乜都冇攞。');
  let res;
  try { res = await fetcher(url.href, { redirect: 'error', headers: { 'user-agent': AGENT }, signal: AbortSignal.timeout(120_000) }); }
  catch { refuse('The publisher could not be reached. Check the connection and try again.', '聯絡唔到發行商，睇下網絡再試。'); }
  if (!res.ok) refuse(`The publisher answered ${res.status}.`, `發行商回咗 ${res.status}。`);
  return res;
}

/** Reads a response, at most `limit` bytes, and refuses one that is longer. */
export async function bytesOf(res, limit = LIMIT) {
  const declared = Number(res.headers?.get?.('content-length'));
  if (declared > limit) refuse('A file from the publisher is larger than expected, so it was not fetched.', '發行商個檔大過預期，所以冇攞。');
  if (!res.body?.getReader) { const b = Buffer.from(await res.arrayBuffer()); if (b.length > limit) refuse('A file from the publisher is larger than expected, so it was thrown away.', '發行商個檔大過預期，已經掉咗。'); return b; }
  const reader = res.body.getReader();
  const parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > limit) { await reader.cancel().catch(() => {}); refuse('A file from the publisher is larger than expected, so it was thrown away.', '發行商個檔大過預期，已經掉咗。'); }
    parts.push(value);
  }
  return Buffer.concat(parts.map((p) => Buffer.from(p)));
}

const json = async (fetcher, address) => JSON.parse((await bytesOf(await get(fetcher, address), 32 * 1024 * 1024)).toString('utf8'));

/** The versions one kind of server can be made with, newest first. */
export async function listed(kind, fetcher = fetch) {
  if (kind === 'paper') {
    const all = Object.values((await json(fetcher, PAPER)).versions).flat();
    return all.map((id) => ({ id, type: id.includes('-') ? 'snapshot' : 'release' }));
  }
  if (kind === 'fabric') return (await json(fetcher, `${FABRIC}/game`)).map((v) => ({ id: v.version, type: v.stable ? 'release' : 'snapshot' }));
  return (await versions(fetcher)).map(({ id, type, released }) => ({ id, type, released }));
}

export async function versions(fetcher = fetch) {
  const all = await json(fetcher, MANIFEST);
  return all.versions.map((v) => ({ id: v.id, type: v.type, released: v.releaseTime, url: v.url, sha1: v.sha1 }));
}

/** What the publisher says about one version: the server file, and the Java it needs. */
export async function details(version, fetcher = fetch) {
  const entry = (await versions(fetcher)).find((v) => v.id === version);
  if (!entry) refuse('The publisher does not list that version.', '發行商冇列呢個版本。');
  const body = await bytesOf(await get(fetcher, entry.url), 32 * 1024 * 1024);
  if (createHash('sha1').update(body).digest('hex') !== entry.sha1) refuse('The version description does not match its checksum.', '版本說明對唔上校驗碼。');
  const info = JSON.parse(body.toString('utf8'));
  return { server: info.downloads?.server, java: info.javaVersion?.majorVersion ?? 8 };
}

/** Fetches `url` to `path`. Nothing is left there unless its size and checksum are what was said. */
export async function keep(fetcher, { url, size, algorithm, sum }, path) {
  if (size !== undefined && !(size > 0 && size <= LIMIT)) refuse('A server file has an unexpected size.', '伺服器檔嘅大小唔對路。');
  const bytes = await bytesOf(await get(fetcher, url), LIMIT);
  if ((size !== undefined && bytes.length !== size) || bytes.length > LIMIT || createHash(algorithm).update(bytes).digest('hex') !== sum) refuse('The downloaded file does not match the publisher checksum, so it was thrown away.', '下載返嚟嘅檔對唔上發行商校驗碼，已經掉咗。');
  const part = `${path}.part`;
  try { await mkdir(dirname(path), { recursive: true }); await writeFile(part, bytes); await rename(part, path); } finally { await rm(part, { force: true }); }
  return bytes.length;
}

/** Fetches the server file of a version to `path`. */
export async function download(version, path, fetcher = fetch) {
  const { server, java } = await details(version, fetcher);
  if (!server?.url || !server.sha1) refuse('The publisher offers no server file for this version.', '發行商冇提供呢個版本嘅伺服器檔。');
  const size = await keep(fetcher, { url: server.url, size: server.size, algorithm: 'sha1', sum: server.sha1 }, path);
  return { java, size, sha1: server.sha1 };
}

/** The newest stable Paper build of a version. */
export async function paper(version, path, fetcher = fetch) {
  const at = `${PAPER}/versions/${encodeURIComponent(version)}`;
  const info = await json(fetcher, at);
  const build = (await json(fetcher, `${at}/builds`)).filter((b) => b.channel === 'STABLE').sort((a, b) => b.id - a.id)[0];
  const file = build?.downloads?.['server:default'];
  if (!file?.checksums?.sha256) refuse('PaperMC has no stable build for this version yet.', 'PaperMC 暫時未有呢個版本嘅穩定版。');
  await keep(fetcher, { url: file.url, size: file.size, algorithm: 'sha256', sum: file.checksums.sha256 }, path);
  return { java: info.version?.java?.version?.minimum ?? 21, build: build.id };
}

/**
 * Fabric: Mojang's server file plus the newest stable Fabric Loader and its libraries. FabricMC's
 * ready-made launcher has no published checksum, so each library is fetched and checked instead.
 */
export async function fabric(version, path, libraries, fetcher = fetch) {
  const loader = (await json(fetcher, `${FABRIC}/loader`)).find((l) => l.stable)?.version;
  if (!loader || !/^[0-9][0-9A-Za-z.+-]*$/.test(loader)) refuse('FabricMC lists no stable loader.', 'FabricMC 冇列穩定版載入器。');
  const profile = await json(fetcher, `${FABRIC}/loader/${encodeURIComponent(version)}/${loader}/server/json`);
  if (profile.mainClass !== FABRIC_MAIN || !Array.isArray(profile.libraries)) refuse('FabricMC described the loader in a way this app does not know.', 'FabricMC 講載入器嘅方式，呢個程式唔識。');
  const { java } = await download(version, path, fetcher);
  const next = `${libraries}.next`;
  await rm(next, { recursive: true, force: true });
  const classpath = [];
  try {
    for (const lib of profile.libraries) {
      const [group, artifact, release, ...more] = String(lib.name).split(':');
      if (more.length || ![group, artifact, release].every((x) => /^[A-Za-z0-9_+-][A-Za-z0-9_.+-]*$/.test(x ?? ''))) refuse('FabricMC named a library in a way this app does not know.', 'FabricMC 嘅程式庫名，呢個程式唔識。');
      const file = `${artifact}-${release}.jar`;
      const url = `${MAVEN}${group.replaceAll('.', '/')}/${artifact}/${release}/${file}`;
      const sum = lib.sha256 ?? (await (await get(fetcher, `${url}.sha256`)).text()).trim();
      await keep(fetcher, { url, size: lib.size, algorithm: 'sha256', sum }, join(next, file));
      classpath.push(file);
    }
    await rm(libraries, { recursive: true, force: true });
    await rename(next, libraries);
  } finally { await rm(next, { recursive: true, force: true }); }
  return { java, loader, classpath };
}
