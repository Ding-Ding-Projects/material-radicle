// What the AWS targets cost in a month, worked out from the public list prices in aws-prices.json.
// Only amounts that follow from the resources themselves are added up. Anything that depends on how
// it is used (stored data, logs, traffic) has no amount: its list rate is shown instead.
import { readFileSync } from 'node:fs';
import { L } from '../core/text.mjs';

const PRICES = JSON.parse(readFileSync(new URL('./aws-prices.json', import.meta.url), 'utf8'));
const HOURS = 730;

const PLACES_ZH = {
  'us-east-1': '美國東部（北維珍尼亞）', 'us-east-2': '美國東部（俄亥俄）', 'us-west-2': '美國西部（俄勒岡）', 'ca-central-1': '加拿大（中部）',
  'eu-west-1': '歐洲（愛爾蘭）', 'eu-west-2': '歐洲（倫敦）', 'eu-central-1': '歐洲（法蘭克福）', 'ap-east-1': '亞太（香港）',
  'ap-northeast-1': '亞太（東京）', 'ap-southeast-1': '亞太（新加坡）', 'ap-southeast-2': '亞太（悉尼）', 'ap-south-1': '亞太（孟買）',
  'sa-east-1': '南美（聖保羅）',
};

export const usd = (amount) => `US$${amount.toFixed(2)}`;
const money = (value) => (value < 0.1 ? `US$${Number(value.toFixed(4))}` : usd(value));

const link = {
  fargate: 'https://aws.amazon.com/fargate/pricing/',
  balancer: 'https://aws.amazon.com/elasticloadbalancing/pricing/',
  address: 'https://aws.amazon.com/vpc/pricing/',
  files: 'https://aws.amazon.com/efs/pricing/',
  registry: 'https://aws.amazon.com/ecr/pricing/',
  logs: 'https://aws.amazon.com/cloudwatch/pricing/',
  server: 'https://aws.amazon.com/ec2/pricing/on-demand/',
  disk: 'https://aws.amazon.com/ebs/pricing/',
  storage: 'https://aws.amazon.com/s3/pricing/',
};

// amount: a month's cost in US dollars, or null when it cannot be known beforehand.
function rows(kind, price, values) {
  const month = (hourly, count = 1) => (hourly === null || hourly === undefined ? null : Math.round(hourly * HOURS * count * 100) / 100);
  const row = (name, detail, amount, url) => ({ name, detail, amount, url });
  const rate = (value, unit) => (value === null || value === undefined
    ? L('The list price was not found', '搵唔到牌價')
    : L(`${money(value)} per ${unit.en}`, `${unit['zh-HK']} ${money(value)}`));
  const byUse = (value, unit) => { const r = rate(value, unit); return L(`Depends on use: ${r.en}`, `視乎用量：${r['zh-HK']}`); };
  const gbMonth = L('GB a month', '每月每 GB');
  if (kind === 'container') {
    const task = price.vcpuHour === null || price.memoryHour === null ? null : 0.5 * price.vcpuHour + price.memoryHour;
    const addresses = values.access === 'internal' ? 1 : 3;
    return [
      row(L('Container task (Fargate)', '容器工作（Fargate）'), L('0.5 vCPU and 1 GB, running all month', '0.5 vCPU、1 GB，全個月開住'), month(task), link.fargate),
      row(L('Load balancer', '負載平衡器'), L('The hourly charge; traffic units are extra', '只計每個鐘嘅基本費，流量單位另計'), month(price.balancerHour), link.balancer),
      row(L('Public IPv4 addresses', '公開 IPv4 位址'), L(`${addresses} ${addresses === 1 ? 'address' : 'addresses'}`, `${addresses} 個位址`), month(price.addressHour, addresses), link.address),
      row(L('File storage (EFS)', '檔案儲存（EFS）'), byUse(price.filesGb, gbMonth), null, link.files),
      row(L('Container registry (ECR)', '容器登錄庫（ECR）'), byUse(price.registryGb, gbMonth), null, link.registry),
      row(L('Logs (CloudWatch)', '記錄（CloudWatch）'), byUse(price.logsInGb, L('GB taken in', '收入每 GB')), null, link.logs),
    ];
  }
  const upload = row(L('Temporary upload (S3)', '暫存上載（S3）'), byUse(price.storageGb, gbMonth), null, link.storage);
  const snapshots = row(L('Disk snapshots behind the server image', '伺服器映像嘅磁碟快照'), byUse(price.snapshotGb, gbMonth), null, link.disk);
  if (kind === 'update') return [upload, snapshots];
  const disks = 12 + Number(values.dataGb || 0) + 1;
  return [
    row(L('Server (EC2)', '伺服器（EC2）'), L(`${values.size}, running all month`, `${values.size}，全個月開住`), month(price[values.size]), link.server),
    row(L('Disks (EBS)', '磁碟（EBS）'), L(`${disks} GB in three gp3 disks`, `三個 gp3 磁碟共 ${disks} GB`), price.diskGb === null ? null : Math.round(price.diskGb * disks * 100) / 100, link.disk),
    row(L('Public IPv4 address', '公開 IPv4 位址'), L('1 address', '1 個位址'), month(price.addressHour), link.address),
    snapshots,
    upload,
  ];
}

// An update adds only usage-priced storage.
export const updateBill = (values) => bill('update', values);

export function bill(kind, values) {
  const price = PRICES.regions[values.region];
  const list = price ? rows(kind, price, values) : [];
  const known = list.filter((r) => r.amount !== null);
  return {
    account: values.account,
    region: values.region,
    place: L(price?.place ?? values.region, PLACES_ZH[values.region] ?? values.region),
    readOn: PRICES.readOn,
    rows: list,
    // null rather than zero when no amount at all could be worked out.
    total: known.length ? Math.round(known.reduce((sum, r) => sum + r.amount, 0) * 100) / 100 : null,
  };
}
