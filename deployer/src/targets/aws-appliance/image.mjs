// Turns the published appliance into a private AMI: a temporary S3 bucket and import role, VM
// Import of the raw disk into a snapshot, and register-image. Also writes the seed disk snapshot.
import { createHash } from 'node:crypto';
import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { L } from '../../core/text.mjs';
import { StepError, sleep, throwIfCancelled } from '../../core/errors.mjs';
import { qcow2ToRaw } from '../../appliance/qcow2.mjs';
import { fetchImage, percentLogger } from '../../appliance/release.mjs';
import { isoImage } from '../../appliance/iso.mjs';
import { userData, metaData } from '../../appliance/seed.mjs';
import * as aws from '../aws-container/aws.mjs';

export const RAW_NAME = 'material-radicle-appliance.img';
const BLOCK = 512 * 1024;

export const tempNames = (id, account, region) => ({ bucket: `mrd-${id}-${account}-${region}`, key: RAW_NAME, role: `mrd-${id}-vmimport` });

const trust = {
  Version: '2012-10-17',
  Statement: [{ Effect: 'Allow', Principal: { Service: 'vmie.amazonaws.com' }, Action: 'sts:AssumeRole', Condition: { StringEquals: { 'sts:Externalid': 'vmimport' } } }],
};
export const importPolicy = (bucket, partition = 'aws') => ({
  Version: '2012-10-17',
  Statement: [
    { Effect: 'Allow', Action: ['s3:GetBucketLocation', 's3:GetObject', 's3:ListBucket'], Resource: [`arn:${partition}:s3:::${bucket}`, `arn:${partition}:s3:::${bucket}/*`] },
    { Effect: 'Allow', Action: ['ec2:ModifySnapshotAttribute', 'ec2:CopySnapshot', 'ec2:RegisterImage', 'ec2:Describe*'], Resource: '*' },
  ],
});

async function makeBucket(ctx, account, record, temp) {
  const config = account.region === 'us-east-1' ? [] : ['--create-bucket-configuration', `LocationConstraint=${account.region}`];
  await aws.run(ctx, account, ['s3api', 'create-bucket', '--bucket', temp.bucket, ...config]);
  record.temp = temp;
  ctx.registry.add(record);
  await aws.run(ctx, account, ['s3api', 'put-bucket-tagging', '--bucket', temp.bucket, '--tagging', JSON.stringify({ TagSet: aws.tags(record.id) })]);
}

async function makeRole(ctx, account, record, temp, folder) {
  const trustFile = join(folder, 'trust.json');
  const policyFile = join(folder, 'policy.json');
  await writeFile(trustFile, JSON.stringify(trust));
  await writeFile(policyFile, JSON.stringify(importPolicy(temp.bucket)));
  await aws.run(ctx, account, ['iam', 'create-role', '--role-name', temp.role, '--assume-role-policy-document', `file://${trustFile}`, '--tags', JSON.stringify(aws.tags(record.id))]);
  await aws.run(ctx, account, ['iam', 'put-role-policy', '--role-name', temp.role, '--policy-name', 'import', '--policy-document', `file://${policyFile}`]);
}

// A new role takes a little while to be usable, so only that refusal is retried.
async function startImport(ctx, account, record, temp) {
  const container = JSON.stringify({ Description: `mrd-${record.id}`, Format: 'RAW', UserBucket: { S3Bucket: temp.bucket, S3Key: temp.key } });
  for (let attempt = 1; ; attempt++) {
    const out = await aws.run(ctx, account, ['ec2', 'import-snapshot', '--description', `mrd-${record.id}`, '--role-name', temp.role, '--disk-container', container], { allowFail: true });
    if (out.code === 0) return JSON.parse(out.stdout).ImportTaskId;
    if (attempt >= 12 || !/role|sufficient permissions/i.test(out.stderr)) throw new StepError(L('AWS did not start the disk import.', 'AWS 冇開始匯入磁碟。'), { code: out.code, tail: out.lines, recovery: [L('Your AWS user needs iam:PassRole for the import role, and the region needs VM Import.', '你嘅 AWS 使用者要有匯入角色嘅 iam:PassRole 權限，而區域要支援 VM Import。')] });
    await sleep(aws.pollMs(ctx, 10_000), ctx.signal);
  }
}

async function waitImport(ctx, account, task) {
  const end = Date.now() + 3 * 60 * 60_000;
  let last = '';
  for (;;) {
    throwIfCancelled(ctx.signal);
    const detail = (await aws.json(ctx, account, ['ec2', 'describe-import-snapshot-tasks', '--import-task-ids', task], { silent: true })).ImportSnapshotTasks?.[0]?.SnapshotTaskDetail ?? {};
    const note = `${detail.Status ?? 'unknown'} ${detail.Progress ?? ''}% ${detail.StatusMessage ?? ''}`.trim();
    if (note !== last) ctx.log(`Import: ${note}`);
    last = note;
    if (detail.Status === 'completed' && detail.SnapshotId) return detail.SnapshotId;
    if (detail.Status === 'deleting' || detail.Status === 'deleted' || Date.now() > end) throw new StepError(L(`The disk import did not finish (${note}).`, `磁碟匯入未完成（${note}）。`));
    await sleep(aws.pollMs(ctx, 30_000), ctx.signal);
  }
}

// Downloads, converts to raw, uploads and imports. Returns the snapshot id.
export async function importImage(ctx, account, record, release, folder) {
  const temp = tempNames(record.id, record.awsAccount, record.region);
  const image = await fetchImage(ctx, release);
  const raw = join(ctx.settings.downloads, `mrd-${record.id}-${RAW_NAME}`);
  ctx.log('Writing the raw disk (about 12 GB).');
  await qcow2ToRaw(image.path, raw, { signal: ctx.signal, onProgress: percentLogger(ctx, 'Convert') });
  try {
    await makeBucket(ctx, account, record, temp);
    ctx.log('Uploading the raw disk. This can take a long time on a slow line.');
    await aws.run(ctx, account, ['s3', 'cp', raw, `s3://${temp.bucket}/${temp.key}`, '--only-show-errors'], { timeout: 0 });
  } finally {
    await rm(raw, { force: true });
  }
  await makeRole(ctx, account, record, temp, folder);
  record.importTask = await startImport(ctx, account, record, temp);
  ctx.registry.add(record);
  const snapshot = await waitImport(ctx, account, record.importTask);
  record.snapshots = [...(record.snapshots ?? []), snapshot];
  record.importTask = undefined;
  ctx.registry.add(record);
  await aws.run(ctx, account, ['ec2', 'create-tags', '--resources', snapshot, '--tags', JSON.stringify(aws.tags(record.id))]);
  return snapshot;
}

export async function registerImage(ctx, account, record, snapshot, tag) {
  const made = await aws.json(ctx, account, ['ec2', 'register-image', '--name', `mrd-${record.id}-${tag}`, '--architecture', 'x86_64', '--virtualization-type', 'hvm', '--ena-support',
    '--boot-mode', 'uefi-preferred', '--root-device-name', '/dev/sda1',
    '--block-device-mappings', JSON.stringify([{ DeviceName: '/dev/sda1', Ebs: { SnapshotId: snapshot, VolumeType: 'gp3', DeleteOnTermination: true } }]),
    '--tag-specifications', JSON.stringify([{ ResourceType: 'image', Tags: aws.tags(record.id) }])]);
  record.images = [...(record.images ?? []), made.ImageId];
  ctx.registry.add(record);
  return made.ImageId;
}

export const seedUserData = (publicKey) => `${userData()}ssh_authorized_keys:
  - ${publicKey}
runcmd:
  - [sh, -c, 'echo "MRD-HOSTKEY $(cut -d" " -f1,2 /etc/ssh/ssh_host_ed25519_key.pub)" > /dev/ttyS0']
`;

// The seed disk is tiny, so it is written straight into a snapshot with the EBS direct APIs.
export async function seedSnapshot(ctx, account, record, publicKey, folder) {
  const iso = isoImage('CIDATA', { 'meta-data': metaData(`mrd-${record.id}`, 'material-radicle'), 'user-data': seedUserData(publicKey) });
  const block = Buffer.alloc(Math.ceil(iso.length / BLOCK) * BLOCK);
  iso.copy(block);
  const made = await aws.json(ctx, account, ['ebs', 'start-snapshot', '--volume-size', '1', '--description', `mrd-${record.id} seed`, '--tags', JSON.stringify(aws.tags(record.id))]);
  record.snapshots = [...(record.snapshots ?? []), made.SnapshotId];
  ctx.registry.add(record);
  const count = block.length / BLOCK;
  for (let index = 0; index < count; index++) {
    const part = block.subarray(index * BLOCK, (index + 1) * BLOCK);
    const file = join(folder, 'seed-block.bin');
    await writeFile(file, part);
    await aws.run(ctx, account, ['ebs', 'put-snapshot-block', '--snapshot-id', made.SnapshotId, '--block-index', String(index), '--block-data', file,
      '--data-length', String(BLOCK), '--checksum', createHash('sha256').update(part).digest('base64'), '--checksum-algorithm', 'SHA256'], { silent: true });
    await rm(file, { force: true });
  }
  await aws.run(ctx, account, ['ebs', 'complete-snapshot', '--snapshot-id', made.SnapshotId, '--changed-blocks-count', String(count)]);
  const end = Date.now() + 10 * 60_000;
  for (;;) {
    const state = (await aws.json(ctx, account, ['ec2', 'describe-snapshots', '--snapshot-ids', made.SnapshotId], { silent: true })).Snapshots?.[0]?.State;
    if (state === 'completed') return made.SnapshotId;
    if (state === 'error' || Date.now() > end) throw new StepError(L('The seed disk snapshot did not finish.', '種子磁碟快照未完成。'));
    await sleep(aws.pollMs(ctx, 5000), ctx.signal);
  }
}

// Deletes the temporary upload and import role. Safe to call when parts are already gone.
export async function removeTemp(ctx, account, temp) {
  await aws.maybe(ctx, account, ['s3api', 'delete-object', '--bucket', temp.bucket, '--key', temp.key]);
  await aws.maybe(ctx, account, ['s3api', 'delete-bucket', '--bucket', temp.bucket]);
  await aws.maybe(ctx, account, ['iam', 'delete-role-policy', '--role-name', temp.role, '--policy-name', 'import']);
  await aws.maybe(ctx, account, ['iam', 'delete-role', '--role-name', temp.role]);
}

export async function askRemoveTemp(ctx, account, record) {
  if (!record.temp) return true;
  const yes = await ctx.confirm({
    title: L('Delete the temporary upload?', '刪除暫存上載？'),
    body: L('The server disk is imported, so the uploaded copy and the import role are no longer needed. Keeping them costs S3 storage.', '伺服器磁碟已經匯入，上載嘅副本同匯入角色唔再需要。留低會收 S3 儲存費。'),
    facts: [`s3://${record.temp.bucket}/${record.temp.key}`, record.temp.role],
    confirmLabel: L('Delete them', '刪除'),
  });
  if (!yes) return false;
  await removeTemp(ctx, account, record.temp);
  record.temp = undefined;
  ctx.registry.add(record);
  return true;
}
