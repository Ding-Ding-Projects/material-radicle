// Copies the published image from ghcr.io into an ECR repository by digest, using only HTTPS and
// the AWS CLI, so no Docker engine is needed.
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, open, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { L } from '../../core/text.mjs';
import { StepError, throwIfCancelled } from '../../core/errors.mjs';
import { sha256File } from '../../core/download.mjs';
import { json, run } from './aws.mjs';

export const SOURCE_REPO = 'ding-ding-projects/material-radicle';
export const PART_SIZE = 10 * 1024 * 1024; // ECR accepts parts of up to 20971520 bytes.
const ACCEPT = [
  'application/vnd.oci.image.index.v1+json',
  'application/vnd.docker.distribution.manifest.list.v2+json',
  'application/vnd.oci.image.manifest.v1+json',
  'application/vnd.docker.distribution.manifest.v2+json',
].join(', ');

const RECOVERY = [L('Check that the image is published at ghcr.io/ding-ding-projects/material-radicle and that this computer can reach it.', '確認 ghcr.io/ding-ding-projects/material-radicle 有發佈映像，而呢部電腦連得到。')];

async function get(ctx, path, headers) {
  const response = await fetch(`https://ghcr.io${path}`, { headers, signal: ctx.signal });
  if (!response.ok && response.status !== 404) throw new StepError(L(`ghcr.io answered HTTP ${response.status}.`, `ghcr.io 回應 HTTP ${response.status}。`), { recovery: RECOVERY });
  return response;
}

// Finds the manifest for the first tag that exists, choosing linux/amd64 from an index.
export async function sourceImage(ctx, tags) {
  const { token } = await (await get(ctx, `/token?scope=repository:${SOURCE_REPO}:pull`)).json();
  const auth = { authorization: `Bearer ${token}` };
  const manifest = async (reference) => {
    const response = await get(ctx, `/v2/${SOURCE_REPO}/manifests/${reference}`, { ...auth, accept: ACCEPT });
    if (response.status === 404) return null;
    const text = await response.text();
    const digest = `sha256:${createHash('sha256').update(text).digest('hex')}`;
    if (reference.startsWith('sha256:') && reference !== digest) throw new StepError(L('The image manifest does not match its digest.', '映像資訊同摘要唔吻合。'));
    return { text, digest, body: JSON.parse(text) };
  };
  for (const tag of tags) {
    let found = await manifest(tag);
    if (!found) continue;
    if (found.body.manifests) {
      const amd64 = found.body.manifests.find((m) => m.platform?.os === 'linux' && m.platform?.architecture === 'amd64');
      if (!amd64 || !(found = await manifest(amd64.digest))) throw new StepError(L(`The image ${tag} has no linux/amd64 version.`, `映像 ${tag} 冇 linux/amd64 版本。`), { recovery: RECOVERY });
    }
    const blobs = [found.body.config, ...found.body.layers];
    if (blobs.some((b) => !/^sha256:[0-9a-f]{64}$/.test(b?.digest ?? ''))) throw new StepError(L('The image manifest is not valid.', '映像資訊無效。'));
    return { tag, digest: found.digest, manifest: found.text, mediaType: found.body.mediaType, blobs, auth };
  }
  throw new StepError(L(`No published image was found for ${tags.join(' or ')}.`, `搵唔到 ${tags.join(' 或 ')} 嘅已發佈映像。`), { recovery: RECOVERY });
}

async function uploadBlob(ctx, account, repository, blob, file, folder) {
  const { uploadId } = await json(ctx, account, ['ecr', 'initiate-layer-upload', '--repository-name', repository], { silent: true });
  const handle = await open(file, 'r');
  const part = join(folder, 'part.bin');
  try {
    const buffer = Buffer.alloc(PART_SIZE);
    let first = 0;
    for (;;) {
      throwIfCancelled(ctx.signal);
      const { bytesRead } = await handle.read(buffer, 0, PART_SIZE, first);
      if (!bytesRead) break;
      await writeFile(part, buffer.subarray(0, bytesRead));
      await run(ctx, account, ['ecr', 'upload-layer-part', '--repository-name', repository, '--upload-id', uploadId,
        '--part-first-byte', String(first), '--part-last-byte', String(first + bytesRead - 1), '--layer-part-blob', `fileb://${part}`], { silent: true, timeout: 0 });
      first += bytesRead;
    }
  } finally {
    await handle.close();
  }
  const done = await run(ctx, account, ['ecr', 'complete-layer-upload', '--repository-name', repository, '--upload-id', uploadId, '--layer-digests', blob.digest], { silent: true, allowFail: true });
  if (done.code !== 0 && !/LayerAlreadyExists/.test(done.stderr)) throw new StepError(L(`ECR did not accept the layer ${blob.digest.slice(0, 19)}.`, `ECR 唔接受圖層 ${blob.digest.slice(0, 19)}。`), { code: done.code, tail: done.lines, recovery: RECOVERY });
}

export async function copyImage(ctx, account, image, repository, tag, folder) {
  await mkdir(folder, { recursive: true });
  try {
    for (const [index, blob] of image.blobs.entries()) {
      throwIfCancelled(ctx.signal);
      const have = await json(ctx, account, ['ecr', 'batch-check-layer-availability', '--repository-name', repository, '--layer-digests', blob.digest], { silent: true });
      if (have.layers?.[0]?.layerAvailability === 'AVAILABLE') continue;
      ctx.log(`Copying layer ${index + 1} of ${image.blobs.length} (${Math.ceil(blob.size / 1048576)} MB)`);
      const file = join(folder, 'blob.bin');
      const response = await get(ctx, `/v2/${SOURCE_REPO}/blobs/${blob.digest}`, image.auth);
      if (!response.ok) throw new StepError(L('A layer of the image is missing on ghcr.io.', 'ghcr.io 欠咗映像其中一層。'), { recovery: RECOVERY });
      await pipeline(Readable.fromWeb(response.body), createWriteStream(file), { signal: ctx.signal });
      if (`sha256:${await sha256File(file)}` !== blob.digest) throw new StepError(L('A downloaded layer does not match its digest.', '下載嘅圖層同摘要唔吻合。'), { recovery: RECOVERY });
      await uploadBlob(ctx, account, repository, blob, file, folder);
    }
    const manifestFile = join(folder, 'manifest.json');
    await writeFile(manifestFile, image.manifest);
    const put = await run(ctx, account, ['ecr', 'put-image', '--repository-name', repository, '--image-tag', tag,
      '--image-digest', image.digest, '--image-manifest-media-type', image.mediaType, '--image-manifest', `file://${manifestFile}`], { allowFail: true });
    if (put.code !== 0 && !/ImageAlreadyExists/.test(put.stderr)) throw new StepError(L('ECR did not accept the image.', 'ECR 唔接受個映像。'), { code: put.code, tail: put.lines, recovery: RECOVERY });
    const check = await json(ctx, account, ['ecr', 'describe-images', '--repository-name', repository, '--image-ids', `imageTag=${tag}`]);
    if (check.imageDetails?.[0]?.imageDigest !== image.digest) throw new StepError(L('The image in ECR does not have the expected digest.', 'ECR 入面嘅映像摘要唔啱。'), { recovery: RECOVERY });
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
