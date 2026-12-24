// Reads the public AWS price lists for every region this app offers and writes
// src/targets/aws-prices.json with the date they were read. Run it again to refresh:
//   node deployer/scripts/read-aws-prices.mjs
// Nothing is signed in to. The EC2 server and disk prices come from the files behind the public
// AWS pricing pages, because the full EC2 price list is hundreds of megabytes per region.
import { writeFileSync } from 'node:fs';
import { REGIONS } from '../src/targets/aws-container/aws.mjs';

const PAGE = 'https://b0.p.awsstatic.com/pricing/2.0/meteredUnitMaps/ec2/USD/current';
const LIST = 'https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws';
const PLACES = {
  'us-east-1': 'US East (N. Virginia)', 'us-east-2': 'US East (Ohio)', 'us-west-2': 'US West (Oregon)', 'ca-central-1': 'Canada (Central)',
  'eu-west-1': 'EU (Ireland)', 'eu-west-2': 'EU (London)', 'eu-central-1': 'EU (Frankfurt)', 'ap-east-1': 'Asia Pacific (Hong Kong)',
  'ap-northeast-1': 'Asia Pacific (Tokyo)', 'ap-southeast-1': 'Asia Pacific (Singapore)', 'ap-southeast-2': 'Asia Pacific (Sydney)',
  'ap-south-1': 'Asia Pacific (Mumbai)', 'sa-east-1': 'South America (Sao Paulo)',
};

const get = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
};
const number = (text) => (Number.isFinite(Number(text)) && Number(text) > 0 ? Number(text) : null);

// The first on-demand price of the product whose usage type matches. null when AWS lists none.
function listed(list, usage, operation) {
  for (const [sku, product] of Object.entries(list.products)) {
    const a = product.attributes;
    if (!usage.test(a.usagetype ?? '') || (operation && a.operation !== operation)) continue;
    const term = Object.values(list.terms.OnDemand[sku] ?? {})[0];
    const first = Object.values(term?.priceDimensions ?? {}).find((d) => d.beginRange === '0' || d.beginRange === undefined);
    if (first) return number(first.pricePerUnit.USD);
  }
  return null;
}

const ebs = await get(`${PAGE}/ebs.json`);
const regions = {};
for (const region of REGIONS) {
  const place = PLACES[region];
  const service = (name) => get(`${LIST}/${name}/current/${region}/index.json`);
  const [ecs, elb, efs, ecr, vpc, cloudwatch, s3, servers] = await Promise.all([
    service('AmazonECS'), service('AWSELB'), service('AmazonEFS'), service('AmazonECR'), service('AmazonVPC'), service('AmazonCloudWatch'), service('AmazonS3'),
    get(`${PAGE}/ec2-ondemand-without-sec-sel/${encodeURIComponent(place)}/Linux/index.json`),
  ]);
  // Usage types carry a region prefix everywhere but us-east-1.
  const use = (name) => new RegExp(`^([A-Z0-9]+-)?${name}$`);
  const disks = ebs.regions[place] ?? {};
  const server = (size) => number(servers.regions[place]?.[`t3 ${size} ${place.replace(/[()]/g, '')} Linux`]?.price);
  regions[region] = {
    place,
    vcpuHour: listed(ecs, use('Fargate-vCPU-Hours:perCPU')),
    memoryHour: listed(ecs, use('Fargate-GB-Hours')),
    balancerHour: listed(elb, use('LoadBalancerUsage'), 'LoadBalancing:Application'),
    addressHour: listed(vpc, use('PublicIPv4:InUseAddress')),
    filesGb: listed(efs, use('TimedStorage-ByteHrs')),
    registryGb: listed(ecr, use('TimedStorage-ByteHrs')),
    logsInGb: listed(cloudwatch, use('DataProcessing-Bytes'), 'PutLogEvents'),
    storageGb: listed(s3, use('TimedStorage-ByteHrs')),
    't3.small': server('small'),
    't3.medium': server('medium'),
    't3.large': server('large'),
    diskGb: number(disks['Storage General Purpose gp3 GB Mo']?.price),
    snapshotGb: number(disks['Storage Snapshot Amazon S3 GB Mo']?.price),
  };
  const missing = Object.entries(regions[region]).filter(([, v]) => v === null).map(([k]) => k);
  console.log(region, missing.length ? `not found: ${missing.join(', ')}` : 'all found');
}

const readOn = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
writeFileSync(new URL('../src/targets/aws-prices.json', import.meta.url), `${JSON.stringify({ readOn, currency: 'USD', regions }, null, 1)}\n`);
console.log(`Written, read on ${readOn}.`);
