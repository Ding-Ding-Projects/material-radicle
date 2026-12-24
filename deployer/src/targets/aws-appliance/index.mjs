// Material Radicle on one EC2 server, made from the published appliance disk image.
import { mkdir, rm, statfs, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { L } from '../../core/text.mjs';
import { StepError, sleep, throwIfCancelled } from '../../core/errors.mjs';
import { matchingAppliance } from '../../appliance/release.mjs';
import * as aws from '../aws-container/aws.mjs';
import { applianceTemplate } from './template.mjs';
import { importImage, registerImage, seedSnapshot, removeTemp, askRemoveTemp, tempNames } from './image.mjs';
import * as ssh from './ssh.mjs';

export const id = 'aws-appliance';
export const title = L('AWS virtual machine', 'AWS 虛擬機');
export const summary = L('One server on AWS made from the appliance disk, with SSH access. Costs money while it exists.', '喺 AWS 用裝置磁碟開一部伺服器，有 SSH 存取。只要存在就會收費。');
export const detect = aws.detect;
export const calls = aws.calls;

const folderOf = (ctx, instance) => join(ctx.dataDir, 'aws', instance);

export const fields = () => [
  ...aws.accountFields(),
  {
    name: 'access', type: 'select', label: L('Who can open it', '邊個開得到'), required: true, default: 'tunnel',
    help: L('The safest choice keeps the web port closed.', '最穩陣嘅揀法係唔開網頁連接埠。'),
    options: [
      { value: 'tunnel', label: L('Only me, through a private SSH tunnel (safest)', '只限我，經私人 SSH 通道（最穩陣）') },
      { value: 'my-address', label: L('Only my internet address, not encrypted', '只限我嘅上網位址，冇加密') },
      { value: 'public', label: L('Anyone on the internet, not encrypted', '互聯網上任何人，冇加密') },
    ],
  },
  {
    name: 'publicOk', type: 'checkbox', required: true, showIf: { name: 'access', equals: 'public' },
    label: L('I understand that anyone can find it, and that the first person to register becomes the owner.', '我明白任何人都搵到佢，而第一個註冊嘅人會成為擁有者。'),
  },
  { name: 'size', type: 'select', label: L('Server size', '伺服器大細'), required: true, default: 't3.small', options: [
    { value: 't3.small', label: L('t3.small: 2 processors, 2 GB', 't3.small：2 個處理器、2 GB') },
    { value: 't3.medium', label: L('t3.medium: 2 processors, 4 GB', 't3.medium：2 個處理器、4 GB') },
    { value: 't3.large', label: L('t3.large: 2 processors, 8 GB', 't3.large：2 個處理器、8 GB') },
  ] },
  { name: 'dataGb', type: 'number', label: L('Data disk (GB)', '資料磁碟（GB）'), default: 20, min: 8, max: 1000, required: true },
];

export async function plan(ctx, values) {
  aws.uniqueName(ctx, values.name);
  const account = await aws.confirmedAccount(ctx, values);
  await aws.defaultNetwork(ctx, account);
  const address = await aws.myAddress(ctx);
  const release = await matchingAppliance(ctx);
  const item = (kind, name, url) => ({ kind, name, cost: url ? L(`billed, see ${url}`, `收費，見 ${url}`) : L('no charge of its own', '本身唔收費') });
  const free = await statfs(ctx.settings.downloads).then((s) => s.bavail * s.bsize, () => statfs(dirname(ctx.settings.downloads)).then((s) => s.bavail * s.bsize, () => null));
  const temp = tempNames('<id>', values.account, values.region);
  const warnings = [
    L(`Account ${values.account}, region ${values.region}. AWS charges until you remove the instance. A stopped server still costs money for its disks.`, `帳戶 ${values.account}，區域 ${values.region}。移除之前 AWS 會一直收費。停咗機，磁碟照收錢。`),
    L(`This computer downloads the appliance, writes a raw copy of about 12 GB and uploads it to S3. That can take hours on a slow line.`, `呢部電腦會下載裝置映像、寫出大約 12 GB 嘅原始磁碟，再上載去 S3。網速慢嘅話可能要幾個鐘。`),
    L(`SSH (port 22) is open only to ${address}. If your address changes, SSH stops working until you change the firewall rule.`, `SSH（埠 22）只開畀 ${address}。位址一變，要改防火牆規則先再用得。`),
    L('Other Radicle nodes cannot connect in: port 8776 stays closed. The node still connects out to peers.', '其他 Radicle 節點連唔入嚟：埠 8776 唔開。節點仍然可以連出去。'),
  ];
  if (free !== null && free < 16e9) warnings.push(L(`The download drive has only ${(free / 1e9).toFixed(0)} GB free; about 16 GB is needed.`, `下載磁碟得 ${(free / 1e9).toFixed(0)} GB 剩；大約要 16 GB。`));
  if (values.access === 'tunnel') warnings.push(L('Private tunnel: the link works on this computer while this app is open. It is encrypted by SSH.', '私人通道：條連結只喺呢部電腦、呢個程式開住嗰陣用得，由 SSH 加密。'));
  else warnings.push(L('The web page is plain HTTP, so sign-in details cross the internet unencrypted.', '網頁係明文 HTTP，登入資料喺互聯網上冇加密。'));
  if (values.access === 'my-address') warnings.push(L(`Only ${address} may open the page. Everyone behind that address can.`, `只有 ${address} 開得到，同一位址後面嘅人都開得到。`));
  if (values.access === 'public') warnings.push(L('Public: anyone who finds the address before you register can take ownership. Register at once.', '公開：喺你註冊之前搵到網址嘅人可以搶做擁有者。請即刻註冊。'));
  return {
    data: { address, release },
    warnings,
    creates: [
      item(L('Temporary S3 bucket and disk copy (deleted after you confirm)', '暫存 S3 儲存貯體同磁碟副本（你確認後刪除）'), `s3://${temp.bucket}/${temp.key}`, aws.PRICING.storage),
      item(L('Temporary import role (deleted with the copy)', '暫存匯入角色（同副本一齊刪）'), temp.role),
      item(L('Disk snapshots and private server image (AMI)', '磁碟快照同私人伺服器映像（AMI）'), release.tag, aws.PRICING.disk),
      item(L('Server (EC2)', '伺服器（EC2）'), values.size, aws.PRICING.server),
      item(L('System disk, data disk and settings disk (EBS)', '系統碟、資料碟同設定碟（EBS）'), L(`about 12 GB + ${values.dataGb} GB + 1 GB; the data disk is kept on removal unless you choose otherwise`, `大約 12 GB + ${values.dataGb} GB + 1 GB；資料碟移除時預設保留`), aws.PRICING.disk),
      item(L('Public IPv4 address', '公開 IPv4 位址'), L('one, changes when the server is stopped and started', '一個，停機再開會轉'), aws.PRICING.address),
      item(L('Firewall group and CloudFormation stack', '防火牆群組同 CloudFormation 堆疊'), 'mrd-<id>'),
      item(L('SSH key pair', 'SSH 金鑰對'), L('made on this computer; only the public half is sent', '喺呢部電腦產生，只送公鑰上去')),
    ],
    steps: [
      { id: 'confirm', title: L('Confirm the charges', '確認收費'), detail: L('Nothing is created before you say yes.', '你答應之前唔會建立任何嘢。') },
      { id: 'key', title: L('Make a new SSH key', '整一條新 SSH 金鑰'), detail: L('Kept in a folder only you can read.', '放喺得你睇到嘅資料夾。') },
      { id: 'image', title: L('Upload and import the appliance disk', '上載並匯入裝置磁碟'), detail: release.tag },
      { id: 'stack', title: L('Create the server', '建立伺服器'), detail: L('A failure rolls back.', '失敗會自動還原。') },
      { id: 'login', title: L('Log in over SSH', '經 SSH 登入'), detail: L('The host key is read from the server console first.', '先喺伺服器主控台讀主機金鑰。') },
      { id: 'health', title: L('Wait until it answers', '等佢回應'), detail: '/api/v1/node' },
    ],
  };
}

async function addressOf(ctx, account, instanceId) {
  const found = await aws.json(ctx, account, ['ec2', 'describe-instances', '--instance-ids', instanceId], { silent: true });
  const server = found.Reservations?.[0]?.Instances?.[0];
  return { ip: server?.PublicIpAddress, state: server?.State?.Name, disks: server?.BlockDeviceMappings ?? [] };
}

// A real answer from the node: through the tunnel, or straight to the address.
async function answer(ctx, record, { wait } = {}) {
  if (record.access === 'tunnel') {
    const tunnel = ssh.openTunnel(ctx, record);
    const url = ssh.tunnelUrl(record);
    const found = await (wait ? ctx.health.wait(url, { timeout: 10 * 60_000, interval: aws.pollMs(ctx, 5000), alive: () => tunnel.running }) : ctx.health.wait(url, { timeout: 10_000, interval: 1000, alive: () => tunnel.running }));
    return { ...found, url, tail: tunnel.lines };
  }
  const url = `http://${record.ip}:8080`;
  const found = await (wait ? ctx.health.wait(url, { timeout: 10 * 60_000, interval: aws.pollMs(ctx, 5000) }) : ctx.health.check(url));
  return { ...found, url };
}

const noAnswer = (found) => new StepError(L(`The server runs, but ${found.url} did not answer (${found.detail}).`, `伺服器開咗，但 ${found.url} 冇回應（${found.detail}）。`), { tail: found.tail, recovery: [L('Open Logs for this instance, or Remove it.', '喺呢個執行個體開「記錄」，或者「移除」。')] });

export async function deploy(ctx, thePlan, values) {
  const account = aws.accountOf(values);
  const instance = ctx.newId();
  const folder = folderOf(ctx, instance);
  const { release, address } = thePlan.data ?? {};
  if (!release || !address) throw new StepError(L('Review the plan again.', '請再檢視計劃。'));

  ctx.step('confirm', 'running');
  await aws.requireAccount(ctx, account, values.account);
  const yes = await ctx.confirm({
    title: L('Create these AWS resources?', '建立呢啲 AWS 資源？'),
    body: L('They cost money until you remove the instance. Prices are on the AWS pricing pages.', '移除執行個體之前會一直收費。價錢見 AWS 收費頁。'),
    facts: aws.costFacts(values, thePlan.creates),
    confirmLabel: L('Create and pay AWS', '建立並向 AWS 付款'),
  });
  if (!yes) throw new StepError(L('Not confirmed, so nothing was created.', '冇確認，所以乜都冇建立。'));
  ctx.step('confirm', 'done');

  const record = {
    id: instance, target: id, name: values.name, status: 'incomplete', awsAccount: values.account, profile: values.profile, region: values.region,
    stack: `mrd-${instance}`, access: values.access, size: values.size, dataGb: values.dataGb, folder, resources: {},
  };
  if (values.access === 'tunnel') record.tunnelPort = await ctx.ports.free(18080, { taken: ctx.registry.list().map((r) => r.tunnelPort).filter(Boolean) });

  ctx.step('key', 'running');
  const publicKey = await ssh.makeKey(ctx, folder, `mrd-${instance}`);
  ctx.step('key', 'done');

  ctx.step('image', 'running');
  ctx.registry.add(record);
  ctx.left('aws', L(`Some AWS resources of "${values.name}" may exist and cost money. Open Instances and remove it.`, `「${values.name}」可能已經有部分 AWS 資源並收緊費。請喺「執行個體」移除。`));
  const snapshot = await importImage(ctx, account, record, release, folder);
  const image = await registerImage(ctx, account, record, snapshot, release.tag);
  const seed = await seedSnapshot(ctx, account, record, publicKey, folder);
  record.version = release.tag;
  ctx.step('image', 'done');

  ctx.step('stack', 'running');
  const network = await aws.defaultNetwork(ctx, account);
  const web = values.access !== 'tunnel';
  const template = join(folder, 'template.json');
  await writeFile(template, JSON.stringify(applianceTemplate({ id: instance, web }), null, 2));
  const parameters = {
    VpcId: network.vpc, SubnetId: network.subnets[0], ImageId: image, InstanceType: values.size, SeedSnapshot: seed, DataGb: String(values.dataGb),
    SshCidr: `${address}/32`, ...(web ? { WebCidr: values.access === 'public' ? '0.0.0.0/0' : `${address}/32` } : {}),
  };
  await aws.run(ctx, account, ['cloudformation', 'create-stack', '--stack-name', record.stack, '--template-body', `file://${template}`,
    '--parameters', JSON.stringify(Object.entries(parameters).map(([ParameterKey, ParameterValue]) => ({ ParameterKey, ParameterValue }))),
    '--on-failure', 'ROLLBACK', '--tags', JSON.stringify(aws.tags(instance))]);
  record.resources.Stack = record.stack;
  ctx.registry.add(record);
  const made = await aws.waitStack(ctx, account, record.stack, 'CREATE_COMPLETE');
  record.instanceId = made.outputs.InstanceId;
  Object.assign(record.resources, { Instance: record.instanceId, SecurityGroup: made.outputs.SecurityGroupId });
  ctx.registry.add(record);
  // From here the data disk outlives the server unless the user deletes it.
  await aws.run(ctx, account, ['ec2', 'modify-instance-attribute', '--instance-id', record.instanceId, '--block-device-mappings', JSON.stringify([{ DeviceName: '/dev/sdf', Ebs: { DeleteOnTermination: false } }])]);
  const server = await addressOf(ctx, account, record.instanceId);
  record.dataVolume = server.disks.find((d) => d.DeviceName === '/dev/sdf')?.Ebs?.VolumeId;
  if (!server.ip) throw new StepError(L('The server has no public address.', '伺服器冇公開位址。'));
  record.ip = server.ip;
  ctx.registry.add(record);
  ctx.step('stack', 'done');

  ctx.step('login', 'running');
  record.sshHostKey = await ssh.readHostKey(ctx, account, record.instanceId);
  await ssh.trustHost(record);
  await ssh.waitLogin(ctx, record);
  record.sshVerified = true;
  ctx.registry.add(record);
  ctx.step('login', 'done');

  ctx.step('health', 'running');
  const found = await answer(ctx, record, { wait: true });
  if (!found.ok) throw noAnswer(found);
  record.url = found.url;
  ctx.step('health', 'done');

  const notes = [aws.OWNER_NOTE];
  if (record.access === 'tunnel') notes.push(L('The link goes through an SSH tunnel that stays open while this app is open. Without the app, run the command below and leave it running.', '呢條連結經 SSH 通道，呢個程式開住先通。冇開程式嘅話，行下面嘅指令，唔好關。'));
  if (!(await askRemoveTemp(ctx, account, record))) notes.push(L(`The temporary upload s3://${record.temp.bucket}/${record.temp.key} was kept and is billed. Remove deletes it.`, `暫存上載 s3://${record.temp.bucket}/${record.temp.key} 保留咗，會收費。「移除」會刪佢。`));
  ctx.left('aws', null);
  record.status = 'ready';
  return { url: record.url, ssh: { command: ssh.sshCommand(record, record.access === 'tunnel'), then: record.url }, notes, record };
}

async function open(ctx, record) {
  const account = { profile: record.profile, region: record.region };
  await aws.requireAccount(ctx, account, record.awsAccount);
  return account;
}

const needServer = (record) => {
  if (!record.instanceId) throw new StepError(L('This instance was not fully created. Remove it and deploy again.', '呢個執行個體冇建立完整，請移除再部署。'));
};

// The public address changes after a stop and start, so it is read again and the host key re-pinned.
async function refresh(ctx, account, record) {
  const server = await addressOf(ctx, account, record.instanceId);
  if (server.ip && record.sshHostKey) {
    record.ip = server.ip;
    await ssh.trustHost(record);
    ctx.registry.add(record);
  }
  return server;
}

async function power(ctx, record, command) {
  needServer(record);
  const account = await open(ctx, record);
  if (command !== 'start-instances') ssh.closeTunnel(record.id);
  await aws.run(ctx, account, ['ec2', command, '--instance-ids', record.instanceId]);
}

async function replaceDisk(ctx, account, record, image, oldKey) {
  const task = (await aws.json(ctx, account, ['ec2', 'create-replace-root-volume-task', '--instance-id', record.instanceId, '--image-id', image, '--delete-replaced-root-volume'])).ReplaceRootVolumeTask.ReplaceRootVolumeTaskId;
  const end = Date.now() + 30 * 60_000;
  for (;;) {
    const state = (await aws.json(ctx, account, ['ec2', 'describe-replace-root-volume-tasks', '--replace-root-volume-task-ids', task], { silent: true })).ReplaceRootVolumeTasks?.[0]?.TaskState;
    if (state === 'succeeded') break;
    if (/^fail/.test(state ?? '') || Date.now() > end) throw new StepError(L(`Replacing the system disk did not finish (${state}).`, `換系統碟未完成（${state}）。`));
    await sleep(aws.pollMs(ctx, 10_000), ctx.signal);
  }
  ssh.closeTunnel(record.id);
  record.sshHostKey = await ssh.readHostKey(ctx, account, record.instanceId, { old: oldKey });
  await ssh.trustHost(record);
  ctx.registry.add(record);
  await ssh.waitLogin(ctx, record);
}

async function dropImage(ctx, account, record, image) {
  const found = await aws.maybe(ctx, account, ['ec2', 'describe-images', '--image-ids', image]);
  const snapshot = found?.Images?.[0]?.BlockDeviceMappings?.find((m) => m.Ebs?.SnapshotId)?.Ebs.SnapshotId;
  await aws.maybe(ctx, account, ['ec2', 'deregister-image', '--image-id', image]);
  if (snapshot) {
    await aws.maybe(ctx, account, ['ec2', 'delete-snapshot', '--snapshot-id', snapshot]);
    record.snapshots = (record.snapshots ?? []).filter((s) => s !== snapshot);
  }
  record.images = (record.images ?? []).filter((i) => i !== image);
  ctx.registry.add(record);
}

export const actions = {
  async health(ctx, record) {
    const account = await open(ctx, record);
    if (!record.instanceId) return { ok: false, detail: L('Not fully created.', '未建立完整。') };
    const server = await refresh(ctx, account, record);
    if (server.state !== 'running') return { ok: false, detail: L(`Server is ${server.state ?? 'gone'}.`, `伺服器狀態：${server.state ?? '冇咗'}。`) };
    if (!record.sshHostKey) return { ok: false, detail: L('Never logged in.', '未登入過。') };
    const found = await answer(ctx, record);
    return { ok: found.ok, detail: found.detail, url: found.ok ? found.url : undefined };
  },
  async start(ctx, record) {
    await power(ctx, record, 'start-instances');
    return { detail: L('Starting. Its address may change; press Refresh in a few minutes.', '開緊機，位址可能會變，幾分鐘後按重新整理。') };
  },
  async stop(ctx, record) {
    await power(ctx, record, 'stop-instances');
    return { detail: L('Stopping. The disks are still billed.', '停緊機。磁碟照收費。') };
  },
  async restart(ctx, record) {
    await power(ctx, record, 'reboot-instances');
    return { detail: L('Restarting.', '重啟緊。') };
  },
  async logs(ctx, record) {
    needServer(record);
    const account = await open(ctx, record);
    await refresh(ctx, account, record);
    if (record.sshHostKey) {
      const out = await ssh.sshRun(ctx, record, 'journalctl -u material-radicle -n 200 --no-pager', { allowFail: true, timeout: 60_000 });
      if (out.code === 0) return { text: out.stdout.trim() || 'No log lines yet.' };
    }
    const console = await aws.json(ctx, account, ['ec2', 'get-console-output', '--instance-id', record.instanceId, '--latest']);
    return { text: String(console.Output ?? '').slice(-20_000) || 'No console output yet.' };
  },
  // Only offered after a real SSH login has worked.
  async terminal(ctx, record) {
    needServer(record);
    if (ctx.platform !== 'win32') throw new StepError(L('Opening a terminal works on Windows only. Copy the command instead.', '只有 Windows 開得到終端機，請抄指令。'));
    if (!record.sshVerified) throw new StepError(L('SSH login has not been checked for this server.', '呢部伺服器未驗證過 SSH 登入。'));
    await refresh(ctx, await open(ctx, record), record);
    const file = join(record.folder, 'terminal.cmd');
    await writeFile(file, `@echo off\r\n${ssh.sshCommand(record).replaceAll('%', '%%')}\r\npause\r\n`);
    // "start" gives the script its own window.
    await ctx.run('cmd.exe', ['/c', 'start', 'Material Radicle SSH', file], { quiet: true });
    return { detail: L('A terminal window was opened.', '已經開咗終端機視窗。') };
  },
  async update(ctx, record) {
    needServer(record);
    const account = await open(ctx, record);
    const release = await matchingAppliance(ctx);
    if (release.tag === record.version) return { detail: L('Already on this version.', '已經係呢個版本。') };
    const server = await refresh(ctx, account, record);
    if (server.state !== 'running') throw new StepError(L('Start the server first.', '請先開機。'));
    const yes = await ctx.confirm({
      title: L('Upload a new system disk to AWS?', '上載新嘅系統碟去 AWS？'),
      body: L('This adds a temporary S3 copy and a new snapshot that AWS bills, then restarts the server. The data disk is kept.', '會加一份暫存 S3 副本同一個新快照（AWS 收費），之後重啟伺服器。資料碟保留。'),
      facts: [`${record.awsAccount} / ${record.region}`, release.tag, L(`Storage prices: ${aws.PRICING.storage}`, `儲存收費：${aws.PRICING.storage}`), L(`Snapshot prices: ${aws.PRICING.disk}`, `快照收費：${aws.PRICING.disk}`)],
      confirmLabel: L('Update and pay AWS', '更新並向 AWS 付款'),
    });
    if (!yes) return { detail: L('Not confirmed, so nothing was changed.', '冇確認，所以乜都冇改。') };
    const old = record.images.at(-1);
    await mkdir(record.folder, { recursive: true });
    const snapshot = await importImage(ctx, account, record, release, record.folder);
    const image = await registerImage(ctx, account, record, snapshot, release.tag);
    const oldKey = record.sshHostKey;
    let found;
    try {
      await replaceDisk(ctx, account, record, image, oldKey);
      found = await answer(ctx, record, { wait: true });
      if (!found.ok) throw noAnswer(found);
    } catch (error) {
      ctx.log('The update failed; putting the previous system disk back.');
      await replaceDisk(ctx, account, record, old, record.sshHostKey);
      await dropImage(ctx, account, record, image);
      throw error;
    }
    await dropImage(ctx, account, record, old);
    record.version = release.tag;
    record.url = found.url;
    await askRemoveTemp(ctx, account, record);
    return { record, detail: L('Updated; the data disk was kept and the node answered.', '已更新；資料碟保留，節點有回應。') };
  },
  async duplicate(ctx, record) {
    return { values: { profile: record.profile, account: record.awsAccount, region: record.region, name: `${record.name}-2`.slice(0, 31), size: record.size, dataGb: record.dataGb, access: record.access === 'public' ? 'tunnel' : record.access } };
  },
  async remove(ctx, record, { deleteData }) {
    const account = await open(ctx, record);
    ssh.closeTunnel(record.id);
    // An import that already finished cannot be cancelled; its snapshot is billed, so it is collected.
    if (record.importTask) {
      await aws.run(ctx, account, ['ec2', 'cancel-import-task', '--import-task-id', record.importTask], { allowFail: true });
      const task = await aws.maybe(ctx, account, ['ec2', 'describe-import-snapshot-tasks', '--import-task-ids', record.importTask]);
      const made = task?.ImportSnapshotTasks?.[0]?.SnapshotTaskDetail?.SnapshotId;
      if (made && !record.snapshots?.includes(made)) record.snapshots = [...(record.snapshots ?? []), made];
    }
    await aws.deleteStack(ctx, account, record.stack, record.id);
    for (const image of [...(record.images ?? [])]) await dropImage(ctx, account, record, image);
    for (const snapshot of record.snapshots ?? []) await aws.maybe(ctx, account, ['ec2', 'delete-snapshot', '--snapshot-id', snapshot]);
    if (record.temp) await removeTemp(ctx, account, record.temp);
    // Found by tag, so a disk left by a cancelled run is not missed.
    const volumes = (await aws.json(ctx, account, ['ec2', 'describe-volumes', '--filters', `Name=tag:mrd-instance,Values=${record.id}`])).Volumes ?? [];
    const kept = volumes.filter((v) => v.State !== 'deleting').map((v) => v.VolumeId);
    if (record.folder === folderOf(ctx, record.id)) await rm(record.folder, { recursive: true, force: true });
    if (kept.length && !deleteData) {
      return { forget: false, record: { ...record, status: 'data-kept', url: undefined, instanceId: undefined, images: [], snapshots: [], temp: undefined, importTask: undefined, sshVerified: false, dataVolume: kept[0], resources: { DataVolume: kept.join(', ') } }, detail: L(`Removed. The data is kept on disk ${kept.join(', ')} and still billed.`, `已移除。資料保留喺磁碟 ${kept.join(', ')}，仍然收費。`) };
    }
    for (const volume of kept) await aws.maybe(ctx, account, ['ec2', 'delete-volume', '--volume-id', volume]);
    return { detail: L('Removed, including the data.', '已移除，包括資料。') };
  },
};

export function removal(ctx, record) {
  const gone = record.status === 'data-kept';
  return {
    removes: gone ? [] : [
      { kind: 'CloudFormation stack (server and firewall)', name: record.stack },
      ...(record.images ?? []).map((name) => ({ kind: 'Server image (AMI)', name })),
      ...(record.snapshots ?? []).map((name) => ({ kind: 'Disk snapshot', name })),
      ...(record.temp ? [{ kind: 'Temporary upload and import role', name: record.temp.bucket }] : []),
      { kind: 'SSH key on this computer', name: record.folder },
    ],
    data: [{ kind: 'Data disk', name: record.dataVolume ?? 'found by its tag' }],
  };
}
export const preview = (ctx, values) => aws.awsPreview(values, L('One new server', '一部新伺服器'));
