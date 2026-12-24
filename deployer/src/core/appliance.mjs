// Finds and fetches the published appliance disk images (shared by the disk and VM targets).
import { createWriteStream, createReadStream } from 'node:fs';
import { rm, rename } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { join } from 'node:path';
import { StepError } from './errors.mjs';
import { L } from './text.mjs';
import { sha256File } from './download.mjs';
import { exclusive } from './lock.mjs';

export const RELEASES_API = 'https://api.github.com/repos/Ding-Ding-Projects/material-radicle/releases?per_page=100';
export const FILES = { qcow2: 'material-radicle-appliance.qcow2', raw: 'material-radicle-appliance.img.zst' };

export function parseSums(text) {
  return Object.fromEntries(text.split('\n').map((l) => l.trim().match(/^([0-9a-f]{64})\s+\*?(.+)$/i)).filter(Boolean).map((m) => [m[2], m[1].toLowerCase()]));
}

export function pickRelease(releases, tag = /^appliance-\d+-[0-9a-f]{12}$/) {
  return releases.find((r) => !r.draft && tag.test(r.tag_name ?? '') && r.assets?.some((a) => a.name === 'APPLIANCE-SHA256SUMS.txt'));
}

export async function latestAppliance({ fetchImpl = fetch, signal, tag } = {}) {
  const response = await fetchImpl(RELEASES_API, { signal, headers: { accept: 'application/vnd.github+json', 'user-agent': 'material-radicle-deploy' } });
  if (!response.ok) throw new StepError(L(`The release list answered HTTP ${response.status}.`, `發佈清單回應 HTTP ${response.status}。`));
  const release = pickRelease(await response.json(), tag);
  if (!release) throw new StepError(L('No appliance release was found.', '搵唔到任何裝置映像發佈。'));
  return { tag: release.tag_name, commit: release.tag_name.split('-').pop(), assets: release.assets.map((a) => ({ name: a.name, url: a.browser_download_url, size: a.size })) };
}

// Downloads one image, joining .part-NN pieces, and verifies every file against the published sums.
export async function fetchAppliance(ctx, kind, release, name = FILES[kind]) {
  const found = release ?? (await latestAppliance({ signal: ctx.signal }));
  const sumsAsset = found.assets.find((a) => a.name === 'APPLIANCE-SHA256SUMS.txt');
  const folder = join(ctx.settings.downloads, found.tag);
  // Keyed apart from the file itself, which the download below takes for its own turn.
  return exclusive(`${join(folder, name)}.release`, () => fetchParts(ctx, found, folder, name, sumsAsset), ctx.signal);
}

async function fetchParts(ctx, found, folder, name, sumsAsset) {
  const sums = parseSums(await (await (ctx.fetch ?? fetch)(sumsAsset.url, { signal: ctx.signal })).text());
  const parts = found.assets.filter((a) => a.name === name || a.name.startsWith(`${name}.part-`)).sort((a, b) => a.name.localeCompare(b.name));
  if (!parts.length || parts.some((a) => !sums[a.name])) throw new StepError(L(`Release ${found.tag} has no checked ${name}.`, `發佈 ${found.tag} 冇已校驗嘅 ${name}。`));
  const files = [];
  for (const asset of parts) files.push(await ctx.download(asset.url, { dest: join(folder, asset.name), sha256: sums[asset.name] }));
  if (parts.length === 1 && parts[0].name === name) return { path: files[0], sha256: sums[name], release: found };
  const joined = join(folder, name);
  await rm(`${joined}.joining`, { force: true });
  const out = createWriteStream(`${joined}.joining`);
  for (const file of files) await pipeline(createReadStream(file), out, { end: false, signal: ctx.signal });
  await new Promise((resolve, reject) => out.end((e) => (e ? reject(e) : resolve())));
  await rename(`${joined}.joining`, joined);
  return { path: joined, sha256: await sha256File(joined), release: found };
}
