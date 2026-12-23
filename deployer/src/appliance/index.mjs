// A minimal appliance image source: the newest published release for one processor, downloaded,
// checked against APPLIANCE-SHA256SUMS.txt and unpacked. The disk targets only use getImage().
import { join } from 'node:path';
import { download } from '../core/download.mjs';
import { parseSums, RELEASES_API } from '../core/appliance.mjs';
import { StepError } from '../core/errors.mjs';
import { L } from '../core/text.mjs';
import { unpack } from '../targets/usb/zstd.mjs';

export const IMAGES = {
  x86_64: { tag: /^appliance-\d+-[0-9a-f]{12}$/, file: 'material-radicle-appliance.img.zst' },
  arm64: { tag: /^appliance-arm64-\d+-[0-9a-f]{12}$/, file: 'material-radicle-appliance-arm64.img.zst' },
};

export async function getImage({ arch = 'x86_64', kind = 'raw', folder, onProgress, signal, fetchImpl = fetch } = {}) {
  const image = IMAGES[arch];
  if (!image || kind !== 'raw') throw new Error(`No ${kind} image for ${arch}.`);
  const response = await fetchImpl(RELEASES_API, { signal, headers: { accept: 'application/vnd.github+json', 'user-agent': 'material-radicle-deploy' } });
  if (!response.ok) throw new StepError(L(`The release list answered HTTP ${response.status}.`, `發佈清單回應 HTTP ${response.status}。`));
  const release = (await response.json()).find((r) => !r.draft && image.tag.test(r.tag_name ?? '') && r.assets?.some((a) => a.name === 'APPLIANCE-SHA256SUMS.txt'));
  if (!release) throw new StepError(L(`No ${arch} appliance image has been published yet.`, `仲未發佈 ${arch} 嘅裝置映像。`), {
    recovery: [L('Wait for the appliance build on GitHub to publish one, then try again.', '等 GitHub 上嘅映像建置發佈之後再試。')],
  });
  const asset = (name) => release.assets.find((a) => a.name === name);
  const sums = parseSums(await (await fetchImpl(asset('APPLIANCE-SHA256SUMS.txt').browser_download_url, { signal })).text());
  const file = asset(image.file);
  if (!file || !sums[image.file]) throw new StepError(L(`Release ${release.tag_name} has no checked ${image.file}.`, `發佈 ${release.tag_name} 冇已校驗嘅 ${image.file}。`));
  const packed = await download(file.browser_download_url, { dest: join(folder, release.tag_name, image.file), sha256: sums[image.file], signal, onProgress, fetchImpl });
  return { ...(await unpack(packed, { signal })), version: release.tag_name };
}
