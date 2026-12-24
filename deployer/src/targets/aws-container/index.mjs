// Material Radicle on AWS: ECR, ECS on Fargate, an Application Load Balancer and EFS, made and
// removed as one CloudFormation stack per instance.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { L } from '../../core/text.mjs';
import { StepError, sleep, throwIfCancelled } from '../../core/errors.mjs';
import * as aws from './aws.mjs';
import { containerTemplate } from './template.mjs';
import { sourceImage, copyImage } from './ecr.mjs';
import { workflowFiles } from './workflow.mjs';

export const id = 'aws-container';
export const title = L('AWS container', 'AWS 容器');
export const summary = L('Run the image on AWS (Fargate) behind a load balancer. Costs money while it exists.', '喺 AWS（Fargate）加負載平衡器執行映像。只要存在就會收費。');
export const detect = aws.detect;
export const calls = aws.calls;

const CERT = 'arn:aws[a-z-]*:acm:[a-z0-9-]+:\\d{12}:certificate/[A-Za-z0-9-]+';
const DOMAIN = '(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,63}';

export const fields = () => [
  ...aws.accountFields(),
  {
    name: 'access', type: 'select', label: L('Who can reach it', '邊個連得到'), required: true,
    help: L('Choose one. Nothing is public unless you pick it.', '請揀一項。唔揀就唔會公開。'),
    options: [
      { value: 'internal', label: L('Only my AWS network (internal load balancer)', '只限我嘅 AWS 網絡（內部負載平衡器）') },
      { value: 'my-address', label: L('Only my internet address', '只限我嘅上網位址') },
      { value: 'public', label: L('Anyone on the internet', '互聯網上任何人') },
    ],
  },
  {
    name: 'publicOk', type: 'checkbox', required: true, showIf: { name: 'access', equals: 'public' },
    label: L('I understand that anyone can find it, and that the first person to register becomes the owner.', '我明白任何人都搵到佢，而第一個註冊嘅人會成為擁有者。'),
  },
  { name: 'certificate', type: 'text', label: L('ACM certificate ARN (optional)', 'ACM 憑證 ARN（可留空）'), help: L('Gives https. Without one, traffic is plain HTTP, including passwords.', '有憑證先有 https。冇嘅話，連密碼都係明文 HTTP。'), pattern: CERT },
  { name: 'domain', type: 'text', label: L('Domain name on the certificate', '憑證上嘅網域名稱'), help: L('Needed with a certificate. You point it at the load balancer in your DNS.', '有憑證就要填。你要喺 DNS 將佢指去負載平衡器。'), pattern: DOMAIN },
];

const names = (instance) => ({ stack: `mrd-${instance}`, repository: `material-radicle-${instance}` });

const commitTags = (ctx) => {
  const commit = ctx.source.info()?.commit;
  return /^[0-9a-f]{12,40}$/.test(commit ?? '') ? [commit.slice(0, 12), 'latest'] : ['latest'];
};
const ecrTag = (image) => (image.tag === 'latest' ? `latest-${image.digest.slice(7, 19)}` : image.tag);

export async function plan(ctx, values) {
  aws.uniqueName(ctx, values.name);
  if (!!values.certificate !== !!values.domain) throw new StepError(L('Give both a certificate and its domain name, or neither.', '憑證同網域名稱要一齊填，或者兩樣都唔填。'));
  if (values.certificate && values.certificate.split(':')[3] !== values.region) throw new StepError(L(`The certificate must be in ${values.region}.`, `憑證要喺 ${values.region}。`));
  const account = await aws.confirmedAccount(ctx, values);
  await aws.defaultNetwork(ctx, account);
  const address = values.access === 'my-address' ? await aws.myAddress(ctx) : undefined;
  const item = (kind, name, url) => ({ kind, name, cost: url ? L(`billed, see ${url}`, `收費，見 ${url}`) : L('no charge of its own', '本身唔收費') });
  const warnings = [
    L(`Account ${values.account}, region ${values.region}. AWS charges until you remove the instance.`, `帳戶 ${values.account}，區域 ${values.region}。移除之前 AWS 會一直收費。`),
    L('Internet-facing addresses, data sent out and logs can add charges.', '公開位址、傳出數據同記錄都可能另外收費。'),
    L('Radicle keeps its databases on a network drive (EFS), so exactly one copy runs. Updates and restarts are offline for a few minutes.', 'Radicle 嘅資料庫放喺網絡磁碟（EFS），所以只會行一份。更新同重啟期間會停幾分鐘。'),
    L('Other Radicle nodes cannot connect in: a load balancer cannot carry the peer port 8776. This node still connects out to peers.', '其他 Radicle 節點連唔入嚟：負載平衡器傳唔到節點連接埠 8776。呢個節點仍然可以連出去。'),
  ];
  if (values.access === 'public') warnings.push(L('Public: anyone who finds the address before you register can take ownership. Register at once.', '公開：喺你註冊之前搵到網址嘅人可以搶做擁有者。請即刻註冊。'));
  if (!values.certificate) warnings.push(L('No certificate: the link is plain HTTP. Passwords and pages cross the network unencrypted.', '冇憑證：連結係明文 HTTP，密碼同網頁傳輸時唔加密。'));
  if (values.access === 'my-address') warnings.push(L(`Only ${address} may connect. Everyone behind that address can. If your address changes, access stops.`, `只有 ${address} 連得到，同一位址後面嘅人都連得到。位址一變就連唔到。`));
  if (values.access === 'internal') warnings.push(L('Internal: this computer cannot open the link unless it is connected to that AWS network (for example by VPN). Success then rests on the load balancer\'s own health check.', '內部：除非呢部電腦連住嗰個 AWS 網絡（例如 VPN），否則開唔到連結。成功與否以負載平衡器自己嘅健康檢查為準。'));
  return {
    data: { address },
    warnings,
    creates: [
      item(L('CloudFormation stack', 'CloudFormation 堆疊'), 'mrd-<id>'),
      item(L('Container registry (ECR)', '容器登錄庫（ECR）'), 'material-radicle-<id>', aws.PRICING.registry),
      item(L('Container task (Fargate, 0.5 vCPU, 1 GB)', '容器工作（Fargate，0.5 vCPU、1 GB）'), values.name, aws.PRICING.fargate),
      item(L('Load balancer, target group, listener', '負載平衡器、目標群組、接聽程式'), values.access === 'internal' ? 'internal' : 'internet-facing', aws.PRICING.balancer),
      item(L('Public IPv4 addresses', '公開 IPv4 位址'), values.access === 'internal' ? L('one for the task', '工作一個') : L('one per load balancer zone and one for the task', '負載平衡器每區一個，工作一個'), aws.PRICING.address),
      item(L('Encrypted file system (EFS) for /radicle', '/radicle 用嘅加密檔案系統（EFS）'), L('kept on removal unless you choose otherwise', '移除時預設保留'), aws.PRICING.files),
      item(L('Logs (CloudWatch), 30 days', '記錄（CloudWatch），保留 30 日'), '/material-radicle/<id>', aws.PRICING.logs),
      item(L('Security groups, task role, cluster, service', '安全群組、工作角色、叢集、服務'), L('for this instance only', '只屬呢個執行個體')),
    ],
    steps: [
      { id: 'confirm', title: L('Confirm the charges', '確認收費'), detail: L('Nothing is created before you say yes.', '你答應之前唔會建立任何嘢。') },
      { id: 'image', title: L('Copy the image into your registry', '將映像抄入你嘅登錄庫'), detail: L('Copied by digest and checked.', '按摘要抄寫並核對。') },
      { id: 'stack', title: L('Create the AWS resources', '建立 AWS 資源'), detail: L('Usually 5 to 10 minutes. A failure rolls back.', '通常 5 至 10 分鐘，失敗會自動還原。') },
      { id: 'health', title: L('Wait until it answers', '等佢回應'), detail: '/api/v1/node' },
    ],
  };
}

async function targetHealth(ctx, account, arn) {
  const found = await aws.json(ctx, account, ['elbv2', 'describe-target-health', '--target-group-arn', arn], { silent: true });
  const states = (found.TargetHealthDescriptions ?? []).map((t) => t.TargetHealth?.State);
  return { ok: states.includes('healthy'), detail: states.join(', ') || 'no target yet' };
}

async function waitTarget(ctx, account, arn) {
  const end = Date.now() + 10 * 60_000;
  for (;;) {
    throwIfCancelled(ctx.signal);
    const state = await targetHealth(ctx, account, arn);
    if (state.ok || Date.now() > end) return state;
    await sleep(aws.pollMs(ctx, 10_000), ctx.signal);
  }
}

export async function deploy(ctx, thePlan, values) {
  const account = aws.accountOf(values);
  const instance = ctx.newId();
  const { stack, repository } = names(instance);
  const https = !!values.certificate;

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
    stack, repository, access: values.access, certificate: values.certificate || undefined, resources: {},
  };

  ctx.step('image', 'running');
  const image = await sourceImage(ctx, commitTags(ctx));
  if (image.tag === 'latest') ctx.log('No image for the included commit; using the latest published image.');
  ctx.registry.add(record);
  ctx.left('aws', L(`Some AWS resources of "${values.name}" may exist and cost money. Open Instances and remove it.`, `「${values.name}」可能已經有部分 AWS 資源並收緊費。請喺「執行個體」移除。`));
  await aws.run(ctx, account, ['ecr', 'create-repository', '--repository-name', repository, '--tags', JSON.stringify(aws.tags(instance))]);
  record.resources.Repository = repository;
  ctx.registry.add(record);
  const tag = ecrTag(image);
  await copyImage(ctx, account, image, repository, tag, join(ctx.dataDir, 'aws', instance, 'copy'));
  const suffix = values.region.startsWith('cn-') ? 'amazonaws.com.cn' : 'amazonaws.com';
  record.image = `${values.account}.dkr.ecr.${values.region}.${suffix}/${repository}@${image.digest}`;
  record.version = `${tag} (${image.digest.slice(7, 19)})`;
  ctx.step('image', 'done');

  ctx.step('stack', 'running');
  const network = await aws.defaultNetwork(ctx, account);
  const folder = join(ctx.dataDir, 'aws', instance);
  await mkdir(folder, { recursive: true });
  const template = join(folder, 'template.json');
  await writeFile(template, JSON.stringify(containerTemplate({ id: instance, https }), null, 2));
  const address = thePlan.data?.address;
  if (values.access === 'my-address' && !address) throw new StepError(L('Your address is unknown. Review the plan again.', '唔知你嘅位址，請再檢視計劃。'));
  const parameters = {
    VpcId: network.vpc, SubnetA: network.subnets[0], SubnetB: network.subnets[1], ImageUri: record.image,
    Scheme: values.access === 'internal' ? 'internal' : 'internet-facing',
    // An internal balancer has only private addresses, so this only opens it inside the network.
    AllowedCidr: values.access === 'my-address' ? `${address}/32` : '0.0.0.0/0',
    DesiredCount: '1',
    ...(https ? { CertificateArn: values.certificate } : {}),
  };
  await aws.run(ctx, account, ['cloudformation', 'create-stack', '--stack-name', stack,
    '--template-body', `file://${template}`,
    '--parameters', JSON.stringify(Object.entries(parameters).map(([ParameterKey, ParameterValue]) => ({ ParameterKey, ParameterValue }))),
    '--capabilities', 'CAPABILITY_IAM', '--on-failure', 'ROLLBACK', '--tags', JSON.stringify(aws.tags(instance))]);
  record.resources.Stack = stack;
  ctx.registry.add(record);
  const made = await aws.waitStack(ctx, account, stack, 'CREATE_COMPLETE');
  Object.assign(record.resources, await aws.stackResources(ctx, account, stack));
  Object.assign(record, { targetGroup: made.outputs.TargetGroupArn, fileSystem: made.outputs.FileSystemId, cluster: made.outputs.ClusterName, service: made.outputs.ServiceName, logGroup: made.outputs.LogGroup, dns: made.outputs.Address });
  record.url = https ? `https://${values.domain}` : `http://${made.outputs.Address}`;
  ctx.registry.add(record);
  ctx.step('stack', 'done');

  ctx.step('health', 'running');
  const inside = await waitTarget(ctx, account, record.targetGroup);
  if (!inside.ok) {
    throw new StepError(L(`The load balancer's health check did not pass (${inside.detail}).`, `負載平衡器嘅健康檢查唔通過（${inside.detail}）。`), { recovery: [L('Open Instances and read Logs to see why the program stopped. Remove deletes everything.', '喺「執行個體」睇「記錄」搵原因。「移除」會刪晒。')] });
  }
  const notes = [];
  let url;
  if (values.access === 'internal') {
    notes.push(L(`Inside your AWS network the address is ${record.url}. The load balancer's health check passed; this computer did not open it.`, `喺你嘅 AWS 網絡入面，網址係 ${record.url}。負載平衡器健康檢查通過，但呢部電腦冇開過。`));
    if (https) notes.push(L(`Point ${values.domain} at ${record.dns} (CNAME) in your DNS.`, `請喺 DNS 將 ${values.domain} 指去 ${record.dns}（CNAME）。`));
  } else if (https) {
    const found = await ctx.health.check(record.url);
    if (found.ok) url = record.url;
    else notes.push(L(`It runs, but ${record.url} does not answer yet. Point ${values.domain} at ${record.dns} (CNAME) in your DNS, then press Refresh in Instances.`, `已經運行，但 ${record.url} 未有回應。請喺 DNS 將 ${values.domain} 指去 ${record.dns}（CNAME），再喺「執行個體」按重新整理。`));
  } else {
    const found = await ctx.health.wait(record.url, { timeout: 10 * 60_000, interval: aws.pollMs(ctx, 5000) });
    if (!found.ok) throw new StepError(L(`It runs, but ${record.url} did not answer from this computer (${found.detail}).`, `已經運行，但呢部電腦連唔到 ${record.url}（${found.detail}）。`), { recovery: [L('The DNS name can take a few minutes. Press Refresh in Instances.', 'DNS 名稱可能要幾分鐘生效，喺「執行個體」按重新整理。'), L('If you chose your own address, check it has not changed.', '如果揀咗只限自己位址，睇下位址有冇變。')] });
    url = record.url;
  }
  notes.push(url ? aws.OWNER_NOTE : L('As soon as you can open it, create the owner account. The first account registered on a new host becomes its owner.', '一開到就建立擁有者帳戶。新主機第一個註冊嘅帳戶就係擁有者。'));
  ctx.step('health', 'done');
  ctx.left('aws', null);
  record.status = 'ready';
  return { url, notes, record };
}

async function open(ctx, record) {
  const account = { profile: record.profile, region: record.region };
  await aws.requireAccount(ctx, account, record.awsAccount);
  return account;
}

const service = (ctx, account, record, args) => aws.run(ctx, account, ['ecs', 'update-service', '--cluster', record.cluster, '--service', record.service, ...args]);
const needService = (record) => {
  if (!record.service || !record.cluster) throw new StepError(L('This instance was not fully created. Remove it and deploy again.', '呢個執行個體冇建立完整，請移除再部署。'));
};

export const actions = {
  async health(ctx, record) {
    const account = await open(ctx, record);
    if (!record.targetGroup) return { ok: false, detail: L('Not fully created.', '未建立完整。') };
    const inside = await targetHealth(ctx, account, record.targetGroup);
    if (record.access !== 'internal' && inside.ok) {
      const found = await ctx.health.check(record.url);
      return { ok: found.ok, detail: found.detail, url: found.ok ? record.url : undefined };
    }
    return { ok: inside.ok, detail: L(`Load balancer health: ${inside.detail}`, `負載平衡器健康狀態：${inside.detail}`) };
  },
  async start(ctx, record) {
    needService(record);
    await service(ctx, await open(ctx, record), record, ['--desired-count', '1']);
    return { detail: L('Starting. It answers in a few minutes.', '啟動緊，幾分鐘後回應。') };
  },
  async stop(ctx, record) {
    needService(record);
    await service(ctx, await open(ctx, record), record, ['--desired-count', '0']);
    return { detail: L('The task is stopping. The load balancer, storage and registry are still billed.', '工作停緊。負載平衡器、儲存同登錄庫仍然收費。') };
  },
  async restart(ctx, record) {
    needService(record);
    await service(ctx, await open(ctx, record), record, ['--force-new-deployment']);
    return { detail: L('Restarting. It is offline for a few minutes.', '重啟緊，會停幾分鐘。') };
  },
  async logs(ctx, record) {
    const account = await open(ctx, record);
    const group = record.logGroup ?? `/material-radicle/${record.id}`;
    const streams = await aws.json(ctx, account, ['logs', 'describe-log-streams', '--log-group-name', group, '--order-by', 'LastEventTime', '--descending', '--limit', '1']);
    const stream = streams.logStreams?.[0]?.logStreamName;
    if (!stream) return { text: 'No log lines yet.' };
    const found = await aws.json(ctx, account, ['logs', 'get-log-events', '--log-group-name', group, '--log-stream-name', stream, '--limit', '200']);
    return { text: (found.events ?? []).map((e) => e.message).join('\n') || 'No log lines yet.' };
  },
  async update(ctx, record) {
    needService(record);
    const account = await open(ctx, record);
    const image = await sourceImage(ctx, commitTags(ctx));
    if (record.image?.endsWith(image.digest)) return { detail: L('Already on this version.', '已經係呢個版本。') };
    const tag = ecrTag(image);
    await copyImage(ctx, account, image, record.repository, tag, join(ctx.dataDir, 'aws', record.id, 'copy'));
    const next = record.image.replace(/sha256:[0-9a-f]{64}$/, image.digest);
    const keys = ['VpcId', 'SubnetA', 'SubnetB', 'Scheme', 'AllowedCidr', 'DesiredCount', ...(record.certificate ? ['CertificateArn'] : [])];
    const use = async (uri) => {
      await aws.run(ctx, account, ['cloudformation', 'update-stack', '--stack-name', record.stack, '--use-previous-template', '--capabilities', 'CAPABILITY_IAM',
        '--parameters', JSON.stringify([{ ParameterKey: 'ImageUri', ParameterValue: uri }, ...keys.map((ParameterKey) => ({ ParameterKey, UsePreviousValue: true }))])]);
      await aws.waitStack(ctx, account, record.stack, 'UPDATE_COMPLETE');
    };
    await use(next);
    const inside = await waitTarget(ctx, account, record.targetGroup);
    if (!inside.ok) {
      ctx.log('The new version is not healthy; putting the previous image back.');
      await use(record.image);
      const back = await waitTarget(ctx, account, record.targetGroup);
      throw new StepError(L(`The new version did not pass the health check (${inside.detail}). The previous version was put back (${back.detail}).`, `新版本通過唔到健康檢查（${inside.detail}），已換返舊版本（${back.detail}）。`));
    }
    return { record: { ...record, image: next, version: `${tag} (${image.digest.slice(7, 19)})` }, detail: L('Updated. The health check passed.', '已更新，健康檢查通過。') };
  },
  async duplicate(ctx, record) {
    return { values: { profile: record.profile, account: record.awsAccount, region: record.region, name: `${record.name}-2`.slice(0, 31), access: record.access === 'public' ? '' : record.access } };
  },
  // Saves the workflow for review. Nothing is committed or pushed.
  async workflow(ctx, record) {
    needService(record);
    const files = workflowFiles(record);
    const folder = ctx.settings.downloads;
    await mkdir(folder, { recursive: true });
    const path = join(folder, `deploy-aws-${record.id}.yml`);
    await writeFile(path, files.workflow);
    return { text: `Saved for review, not committed: ${path}\n\n${files.text}`, detail: L('Workflow saved.', '已儲存工作流程。') };
  },
  async remove(ctx, record, { deleteData }) {
    const account = await open(ctx, record);
    await aws.deleteStack(ctx, account, record.stack, record.id);
    await aws.maybe(ctx, account, ['ecr', 'delete-repository', '--repository-name', record.repository, '--force']);
    // A file system that exists but was not reported back (cancelled early) is found by its tag.
    let fileSystem = record.fileSystem;
    if (!fileSystem) {
      const found = await aws.json(ctx, account, ['efs', 'describe-file-systems']);
      fileSystem = found.FileSystems?.find((f) => f.Tags?.some((t) => t.Key === 'mrd-instance' && t.Value === record.id))?.FileSystemId;
    }
    if (!fileSystem) return {};
    if (!deleteData) {
      return { forget: false, record: { ...record, fileSystem, status: 'data-kept', url: undefined, service: undefined, cluster: undefined, targetGroup: undefined, resources: { FileSystem: fileSystem } }, detail: L(`Removed. The data is kept in file system ${fileSystem} and still billed.`, `已移除。資料保留喺檔案系統 ${fileSystem}，仍然收費。`) };
    }
    const end = Date.now() + 10 * 60_000;
    for (;;) {
      const targets = await aws.maybe(ctx, account, ['efs', 'describe-mount-targets', '--file-system-id', fileSystem]);
      if (!targets || !targets.MountTargets?.length) break;
      if (Date.now() > end) throw new StepError(L(`File system ${fileSystem} still has mount targets.`, `檔案系統 ${fileSystem} 仲有掛載目標。`));
      await sleep(aws.pollMs(ctx, 10_000), ctx.signal);
    }
    await aws.maybe(ctx, account, ['efs', 'delete-file-system', '--file-system-id', fileSystem]);
    return { detail: L('Removed, including the data.', '已移除，包括資料。') };
  },
};

export function removal(ctx, record) {
  const gone = record.status === 'data-kept';
  return {
    removes: gone ? [] : [
      { kind: 'CloudFormation stack', name: record.stack },
      { kind: 'Container registry and images', name: record.repository },
      ...aws.listResources(record.resources).filter((r) => !['Stack', 'Repository', 'Files'].includes(r.kind)),
    ],
    data: [{ kind: 'File system with /radicle', name: record.fileSystem ?? 'found by its tag' }],
  };
}
export const preview = (ctx, values) => aws.awsPreview(values, L('One container task behind a load balancer', '負載平衡器後面一個容器工作'));
