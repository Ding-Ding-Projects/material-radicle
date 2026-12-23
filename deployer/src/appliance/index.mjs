// The appliance image for the disk targets: the newest published release for one processor,
// downloaded, checked against APPLIANCE-SHA256SUMS.txt and unpacked. Only getImage() and
// publishedImage() are used outside this folder.
import { latestAppliance, fetchAppliance } from '../core/appliance.mjs';
import { download } from '../core/download.mjs';
import { StepError } from '../core/errors.mjs';
import { L } from '../core/text.mjs';
import { unpack } from '../targets/usb/zstd.mjs';

export const IMAGES = {
  x86_64: { tag: /^appliance-\d+-[0-9a-f]{12}$/, file: 'material-radicle-appliance.img.zst' },
  arm64: { tag: /^appliance-arm64-\d+-[0-9a-f]{12}$/, file: 'material-radicle-appliance-arm64.img.zst' },
};

// The newest release for this processor, or null when none has been published.
export async function publishedImage({ arch = 'x86_64', signal, fetchImpl = fetch } = {}) {
  try {
    return await latestAppliance({ signal, fetchImpl, tag: IMAGES[arch].tag });
  } catch (error) {
    if (error.message === 'No appliance release was found.') return null;
    throw error;
  }
}

// Returns { path, sha256, bytes, version }. onProgress(done, total, 'download' | 'unpack').
export async function getImage({ arch = 'x86_64', kind = 'raw', folder, onProgress, signal, fetchImpl = fetch } = {}) {
  if (!IMAGES[arch] || kind !== 'raw') throw new Error(`No ${kind} image for ${arch}.`);
  const release = await publishedImage({ arch, signal, fetchImpl });
  if (!release) {
    throw new StepError(L(`No ${arch} appliance image has been published yet.`, `仲未發佈 ${arch} 嘅裝置映像。`), {
      recovery: [L('Wait for the appliance build on GitHub to publish one, then try again.', '等 GitHub 上嘅映像建置發佈之後再試。')],
    });
  }
  const get = (url, options) => download(url, { signal, fetchImpl, onProgress: (done, total) => onProgress?.(done, total, 'download'), ...options });
  const packed = await fetchAppliance({ signal, fetch: fetchImpl, settings: { downloads: folder }, download: get }, 'raw', release, IMAGES[arch].file);
  return { ...(await unpack(packed.path, { signal, onProgress: (done, total) => onProgress?.(done, total, 'unpack') })), version: release.tag };
}
