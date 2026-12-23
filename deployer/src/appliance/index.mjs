// The appliance images, for targets that need a whole disk rather than a virtual one.
// getImage() gives a raw image made from the checked qcow2, so no decompression tool is needed;
// its content is the same as the published raw image.
import { join, dirname } from 'node:path';
import { stat } from 'node:fs/promises';
import { latestAppliance, fetchAppliance } from '../core/appliance.mjs';
import { download, sha256File } from '../core/download.mjs';
import { StepError } from '../core/errors.mjs';
import { L } from '../core/text.mjs';
import { qcow2ToRaw } from './qcow2.mjs';

export async function getImage({ arch = 'x86_64', kind = 'raw', folder, onProgress, signal, fetchImpl = fetch } = {}) {
  if (kind !== 'raw') throw new Error(`No ${kind} image.`);
  if (arch !== 'x86_64') throw new StepError(L(`This build cannot fetch an appliance image for ${arch}.`, `呢個版本攞唔到 ${arch} 嘅裝置映像。`));
  const release = await latestAppliance({ signal, fetchImpl });
  const get = (url, options) => download(url, { signal, onProgress, fetchImpl, ...options });
  const found = await fetchAppliance({ signal, settings: { downloads: folder }, download: get }, 'qcow2', release);
  const path = join(dirname(found.path), 'material-radicle-appliance.img');
  if (!(await stat(path).catch(() => null))) await qcow2ToRaw(found.path, path, { signal, onProgress });
  return { path, sha256: await sha256File(path), bytes: (await stat(path)).size, version: release.tag };
}
