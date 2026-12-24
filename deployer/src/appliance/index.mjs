// The appliance images, for targets that need a whole disk rather than a virtual one.
// x86_64: a raw image made from the checked qcow2, so no decompression tool is needed; its content
// is the same as the published raw image. arm64 (Raspberry Pi): the published raw image, checked
// and unpacked. Only getImage() and publishedImage() are used outside this folder.
import { join, dirname } from 'node:path';
import { stat } from 'node:fs/promises';
import { latestAppliance, fetchAppliance } from '../core/appliance.mjs';
import { download, sha256File } from '../core/download.mjs';
import { exclusive } from '../core/lock.mjs';
import { StepError } from '../core/errors.mjs';
import { L } from '../core/text.mjs';
import { qcow2ToRaw } from './qcow2.mjs';
import { unpack } from '../targets/usb/zstd.mjs';

export const IMAGES = {
  x86_64: { tag: /^appliance-\d+-[0-9a-f]{12}$/, kind: 'qcow2', file: 'material-radicle-appliance.qcow2' },
  arm64: { tag: /^appliance-arm64-\d+-[0-9a-f]{12}$/, kind: 'raw', file: 'material-radicle-appliance-arm64.img.zst' },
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
  if (kind !== 'raw') throw new Error(`No ${kind} image.`);
  if (!IMAGES[arch]) throw new StepError(L(`This build cannot fetch an appliance image for ${arch}.`, `呢個版本攞唔到 ${arch} 嘅裝置映像。`));
  const release = await publishedImage({ arch, signal, fetchImpl });
  if (!release) {
    throw new StepError(L(`No ${arch} appliance image has been published yet.`, `仲未發佈 ${arch} 嘅裝置映像。`), {
      recovery: [L('Wait for the appliance build on GitHub to publish one, then try again.', '等 GitHub 上嘅映像建置發佈之後再試。')],
    });
  }
  const stage = (name) => (done, total) => onProgress?.(done, total, name);
  const get = (url, options) => download(url, { signal, fetchImpl, onProgress: stage('download'), ...options });
  const found = await fetchAppliance({ signal, fetch: fetchImpl, settings: { downloads: folder }, download: get }, IMAGES[arch].kind, release, IMAGES[arch].file);
  if (arch === 'arm64') return { ...(await unpack(found.path, { signal, onProgress: stage('unpack') })), version: release.tag };
  const path = join(dirname(found.path), 'material-radicle-appliance.img');
  await exclusive(path, async () => {
    if (!(await stat(path).catch(() => null))) await qcow2ToRaw(found.path, path, { signal, onProgress: stage('unpack') });
  }, signal);
  return { path, sha256: await sha256File(path), bytes: (await stat(path)).size, version: release.tag };
}
