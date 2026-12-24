// Everything both AWS targets share. All calls go through the AWS CLI with argument arrays and
// JSON output. No key or password is read, stored or passed by this app.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { L } from '../../core/text.mjs';
import { StepError, throwIfCancelled, sleep } from '../../core/errors.mjs';
import { isPrivateAddress } from '../../core/net.mjs';

export const PROFILE = '[A-Za-z0-9_][A-Za-z0-9_.@+-]{0,63}';
export const INSTANCE_NAME = '[a-z][a-z0-9-]{0,30}';
export const TAG_APP = 'material-radicle-deploy';
export const INSTALL_URL = 'https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html';
export const INSTALLER = 'https://awscli.amazonaws.com/AWSCLIV2.msi';
export const PRICING = {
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
export const REGIONS = ['us-east-1', 'us-east-2', 'us-west-2', 'ca-central-1', 'eu-west-1', 'eu-west-2', 'eu-central-1', 'ap-east-1', 'ap-northeast-1', 'ap-southeast-1', 'ap-southeast-2', 'ap-south-1', 'sa-east-1'];

export const OWNER_NOTE = L(
  'Open the link now and create the owner account. The first account registered on a new host becomes its owner.',
  '請即刻開啟連結建立擁有者帳戶。新主機第一個註冊嘅帳戶就係擁有者。',
);

const RECOVERY = [
  L('If the message says the sign-in is missing or expired, sign in again in the AWS account panel.', '如果訊息話未登入或者登入過期，請喺 AWS 帳戶面板再登入。'),
  L('If it says AccessDenied or UnauthorizedOperation, your AWS user needs permission for the action named above.', '如果寫住 AccessDenied 或 UnauthorizedOperation，你嘅 AWS 使用者需要上面嗰個動作嘅權限。'),
  L('Instances lists what was created so far; Remove deletes it.', '「執行個體」列出已建立嘅嘢，按「移除」就會刪除。'),
];

export const pollMs = (ctx, fallback) => (ctx.env.MRD_POLL_MS ? Number(ctx.env.MRD_POLL_MS) : fallback);

export function cliPath(ctx) {
  const installed = join(ctx.env.ProgramFiles ?? 'C:\\Program Files', 'Amazon', 'AWSCLIV2', 'aws.exe');
  return ctx.platform === 'win32' && existsSync(installed) ? installed : 'aws';
}

const scope = (account) => [
  ...(account.profile ? ['--profile', account.profile] : []),
  ...(account.region ? ['--region', account.region] : []),
];

export function run(ctx, account, args, opts = {}) {
  if (!opts.silent) ctx.log(`> aws ${args.slice(0, 2).join(' ')}`);
  return ctx.run(cliPath(ctx), [...args, ...scope(account), '--output', 'json', '--no-cli-pager'], { quiet: true, recovery: RECOVERY, ...opts });
}

export async function json(ctx, account, args, opts) {
  const { stdout } = await run(ctx, account, args, opts);
  try {
    return stdout.trim() ? JSON.parse(stdout) : {};
  } catch {
    throw new StepError(L(`The AWS CLI did not answer with JSON for "${args.slice(0, 2).join(' ')}".`, `AWS CLI 對「${args.slice(0, 2).join(' ')}」冇回傳 JSON。`), { recovery: [L('Update the AWS CLI to version 2 and try again.', '將 AWS CLI 更新到第 2 版再試。')] });
  }
}

const GONE = /does not exist|NotFound|NoSuch|NoSuchEntity|InvalidAMIID\.Unavailable/i;

// For reads and deletes of things that may already be gone: null instead of an error.
export async function maybe(ctx, account, args, opts = {}) {
  const result = await run(ctx, account, args, { ...opts, allowFail: true });
  if (result.code === 0) return result.stdout.trim() ? JSON.parse(result.stdout) : {};
  if (GONE.test(result.stderr)) return null;
  throw new StepError(L(`aws ${args.slice(0, 2).join(' ')} failed with exit code ${result.code}.`, `aws ${args.slice(0, 2).join(' ')} 失敗，結束代碼 ${result.code}。`), { command: `aws ${args.join(' ')}`, code: result.code, tail: result.lines, recovery: RECOVERY });
}

export async function identity(ctx, account) {
  const found = await json(ctx, account, ['sts', 'get-caller-identity']);
  return { account: found.Account, arn: found.Arn };
}

// Stops before anything is touched when the sign-in points at another account.
export async function requireAccount(ctx, account, expected) {
  const now = await identity(ctx, account);
  if (now.account !== expected) {
    throw new StepError(L(`This sign-in is for account ${now.account}, not ${expected}. Nothing was changed.`, `而家登入嘅係帳戶 ${now.account}，唔係 ${expected}。冇改任何嘢。`), { recovery: [L(`Sign in to account ${expected} with profile "${account.profile}" and try again.`, `用設定檔「${account.profile}」登入帳戶 ${expected} 再試。`)] });
  }
  return now;
}

export const accountOf = (values) => ({ profile: values.profile, region: values.region });

export async function confirmedAccount(ctx, values) {
  await requireAccount(ctx, accountOf(values), values.account);
  return accountOf(values);
}

export const accountFields = () => [
  { name: 'profile', type: 'hidden', label: L('AWS sign-in (use the account panel)', 'AWS 登入（請用帳戶面板）'), required: true, pattern: PROFILE },
  { name: 'account', type: 'hidden', label: L('Confirmed account (press "Use this account")', '已確認帳戶（請按「用呢個帳戶」）'), required: true, pattern: '\\d{12}' },
  { name: 'region', type: 'select', label: L('Region', '區域'), help: L('Where it runs. Prices differ by region.', '喺邊度執行。各區域價錢唔同。'), required: true, default: 'us-east-1', options: REGIONS.map((r) => ({ value: r, label: r })) },
  { name: 'name', type: 'text', label: L('Name', '名稱'), required: true, default: 'material-radicle', pattern: INSTANCE_NAME, patternHelp: L('use small letters, numbers and dashes, starting with a letter', '只可以用小楷字母、數字同連字號，並以字母開頭') },
];

export function uniqueName(ctx, name) {
  if (ctx.registry.list().some((r) => r.name === name && r.target?.startsWith('aws-'))) {
    throw new StepError(L(`An AWS instance called ${name} is already in the list. Choose another name.`, `清單已經有個 AWS 執行個體叫 ${name}，請改另一個名。`));
  }
}

export async function detect(ctx) {
  let version;
  try {
    version = await ctx.run(cliPath(ctx), ['--version'], { allowFail: true, quiet: true, timeout: 30_000 });
  } catch (error) {
    if (!error.missing) throw error;
    return {
      available: false,
      why: L('The AWS command line tool is not installed.', '未安裝 AWS 命令列工具。'),
      facts: [],
      fix: ctx.platform === 'win32' ? { call: 'installCli', label: L('Install it', '安裝') } : undefined,
      link: INSTALL_URL,
    };
  }
  const found = /aws-cli\/(\S+)/.exec(version.stdout || version.stderr)?.[1];
  if (!found || !found.startsWith('2.')) {
    return { available: false, why: L('Version 2 of the AWS command line tool is needed.', '需要 AWS 命令列工具第 2 版。'), facts: found ? [[L('AWS CLI', 'AWS CLI'), found]] : [], link: INSTALL_URL };
  }
  return { available: true, why: L('The AWS command line tool is installed. You sign in on the next screen.', '已安裝 AWS 命令列工具，下一版登入。'), facts: [[L('AWS CLI', 'AWS CLI'), found]] };
}

// Sign-in runs in the browser. The app only starts the CLI and waits.
let signIn = null;

export async function profileKind(ctx, profile) {
  const get = async (key) => (await ctx.run(cliPath(ctx), ['configure', 'get', key, '--profile', profile], { allowFail: true, quiet: true })).stdout.trim();
  if ((await get('sso_session')) || (await get('sso_start_url'))) return 'sso';
  if (await get('login_session')) return 'login';
  // Only presence is used; the value is never shown or kept.
  if ((await get('aws_access_key_id')) || (await get('credential_process')) || (await get('role_arn'))) return 'keys';
  return 'login';
}

const checkProfile = (profile) => {
  if (typeof profile !== 'string' || !new RegExp(`^(?:${PROFILE})$`).test(profile)) throw new StepError(L('That profile name is not valid.', '設定檔名稱無效。'));
  return profile;
};
const checkRegion = (region) => (REGIONS.includes(region) ? region : 'us-east-1');

export const calls = {
  async installCli(ctx) {
    // The Windows installer asks for administrator rights with its own prompt.
    await ctx.run('msiexec.exe', ['/i', INSTALLER], { timeout: 900_000, recovery: [L(`Or install it yourself: ${INSTALL_URL}`, `或者自己安裝：${INSTALL_URL}`)] });
    return { message: L('The installer closed. Check again.', '安裝程式已關閉，請再檢查。') };
  },
  async profiles(ctx) {
    const out = await ctx.run(cliPath(ctx), ['configure', 'list-profiles'], { allowFail: true, quiet: true });
    const names = out.stdout.split(/\r?\n/).map((l) => l.trim()).filter((l) => new RegExp(`^(?:${PROFILE})$`).test(l));
    const profiles = [];
    for (const name of names.slice(0, 40)) profiles.push({ name, kind: await profileKind(ctx, name) });
    return { profiles };
  },
  async signIn(ctx, { profile, region } = {}) {
    checkProfile(profile);
    if (signIn?.running) throw new StepError(L('A sign-in is already waiting.', '已經有一個登入等緊。'));
    const kind = await profileKind(ctx, profile);
    if (kind === 'keys') throw new StepError(L('This profile uses saved keys or a role; there is nothing to sign in to. Press Check.', '呢個設定檔用已儲存金鑰或角色，唔使登入。請按「檢查」。'));
    const controller = new AbortController();
    const state = { running: true, ok: false, lines: [], controller };
    signIn = state;
    const args = kind === 'sso' ? ['sso', 'login', '--profile', profile] : ['login', '--profile', profile, '--region', checkRegion(region)];
    state.done = ctx.run(cliPath(ctx), args, { signal: controller.signal, timeout: 600_000, quiet: true, onLine: (l) => { state.lines.push(l); if (state.lines.length > 12) state.lines.shift(); } })
      .then(() => { state.ok = true; }, (error) => { state.error = error.name === 'CancelledError' ? L('Sign-in cancelled.', '已取消登入。') : error.text ?? error.message; })
      .finally(() => { state.running = false; });
    return { kind };
  },
  async signInStatus() {
    if (!signIn) return { running: false, ok: false, lines: [] };
    const { running, ok, lines, error } = signIn;
    return { running, ok, lines, error };
  },
  async cancelSignIn() {
    signIn?.controller.abort();
    await signIn?.done;
    return {};
  },
  async whoami(ctx, { profile, region } = {}) {
    checkProfile(profile);
    return { ...(await identity(ctx, { profile, region: checkRegion(region) })), profile, region: checkRegion(region) };
  },
  async signOut(ctx, { profile } = {}) {
    checkProfile(profile);
    const kind = await profileKind(ctx, profile);
    if (kind === 'keys') return { message: L('This profile uses saved keys, so there is no session to end.', '呢個設定檔用已儲存金鑰，冇登入階段可以結束。') };
    await ctx.run(cliPath(ctx), kind === 'sso' ? ['sso', 'logout'] : ['logout', '--profile', profile], { quiet: true });
    return { message: kind === 'sso' ? L('Signed out of every IAM Identity Center session.', '已登出所有 IAM Identity Center 階段。') : L('Signed out.', '已登出。') };
  },
  async certificates(ctx, { profile, region } = {}) {
    checkProfile(profile);
    const found = await json(ctx, { profile, region: checkRegion(region) }, ['acm', 'list-certificates', '--certificate-statuses', 'ISSUED']);
    return { certificates: (found.CertificateSummaryList ?? []).map((c) => ({ arn: c.CertificateArn, domain: c.DomainName })) };
  },
};

export async function myAddress(ctx) {
  const out = await ctx.run('curl', ['-fsS', '--max-time', '20', 'https://checkip.amazonaws.com'], { quiet: true, recovery: [L('Check your internet connection, or choose another option for who can reach it.', '檢查網絡，或者揀另一個連線選項。')] });
  const address = out.stdout.trim();
  if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(address) || address.split('.').some((n) => Number(n) > 255) || isPrivateAddress(address)) {
    throw new StepError(L('Your internet address could not be read.', '讀唔到你嘅上網位址。'));
  }
  return address;
}

export async function defaultNetwork(ctx, account) {
  const help = [L('This app uses the default network (VPC) of the region. Choose another region, or create a default VPC in the AWS console.', '呢個程式用區域嘅預設網絡（VPC）。揀另一個區域，或者喺 AWS 主控台建立預設 VPC。')];
  const vpc = (await json(ctx, account, ['ec2', 'describe-vpcs', '--filters', 'Name=isDefault,Values=true'])).Vpcs?.[0];
  if (!vpc) throw new StepError(L(`Region ${account.region} has no default network.`, `區域 ${account.region} 冇預設網絡。`), { recovery: help });
  const all = (await json(ctx, account, ['ec2', 'describe-subnets', '--filters', `Name=vpc-id,Values=${vpc.VpcId}`])).Subnets ?? [];
  const zones = new Map();
  for (const subnet of all.filter((s) => s.MapPublicIpOnLaunch).sort((a, b) => a.AvailabilityZone.localeCompare(b.AvailabilityZone))) {
    if (!zones.has(subnet.AvailabilityZone)) zones.set(subnet.AvailabilityZone, subnet.SubnetId);
  }
  if (zones.size < 2) throw new StepError(L('The default network has fewer than two public subnets.', '預設網絡嘅公開子網少過兩個。'), { recovery: help });
  return { vpc: vpc.VpcId, subnets: [...zones.values()].slice(0, 2) };
}

export const tags = (id, extra = {}) => Object.entries({ 'created-by': TAG_APP, 'mrd-instance': id, ...extra }).map(([Key, Value]) => ({ Key, Value }));

// CloudFormation
export async function describeStack(ctx, account, name, opts) {
  const found = await maybe(ctx, account, ['cloudformation', 'describe-stacks', '--stack-name', name], { silent: true, ...opts });
  const stack = found?.Stacks?.[0];
  if (!stack || stack.StackStatus === 'DELETE_COMPLETE') return null;
  return { status: stack.StackStatus, outputs: Object.fromEntries((stack.Outputs ?? []).map((o) => [o.OutputKey, o.OutputValue])), tags: Object.fromEntries((stack.Tags ?? []).map((t) => [t.Key, t.Value])) };
}

export async function stackFailures(ctx, account, name) {
  const found = await maybe(ctx, account, ['cloudformation', 'describe-stack-events', '--stack-name', name, '--max-items', '100'], { silent: true, signal: null });
  // Events are newest first; the oldest failure is the cause, the rest follow from it.
  return (found?.StackEvents ?? [])
    .filter((e) => /_FAILED$/.test(e.ResourceStatus) && !/cancelled/i.test(e.ResourceStatusReason ?? ''))
    .reverse()
    .slice(0, 6)
    .map((e) => `${e.LogicalResourceId}: ${e.ResourceStatusReason ?? e.ResourceStatus}`);
}

export async function waitStack(ctx, account, name, done, { timeout = 30 * 60_000 } = {}) {
  const end = Date.now() + timeout;
  let last = '';
  for (;;) {
    throwIfCancelled(ctx.signal);
    const stack = await describeStack(ctx, account, name);
    const status = stack?.status ?? 'GONE';
    if (status !== last) ctx.log(`${name}: ${status}`);
    last = status;
    if (status === done) return stack;
    if (/_FAILED$|^ROLLBACK_COMPLETE$|^UPDATE_ROLLBACK_COMPLETE$|^GONE$/.test(status)) {
      throw new StepError(L(`AWS could not finish the stack ${name} (${status}).`, `AWS 完成唔到堆疊 ${name}（${status}）。`), { tail: await stackFailures(ctx, account, name), recovery: RECOVERY });
    }
    if (Date.now() > end) throw new StepError(L(`The stack ${name} was still ${status} after ${Math.round(timeout / 60000)} minutes.`, `堆疊 ${name} 過咗 ${Math.round(timeout / 60000)} 分鐘仍然係 ${status}。`), { recovery: RECOVERY });
    await sleep(pollMs(ctx, 10_000), ctx.signal);
  }
}

// Deletes only a stack that carries this instance's tag.
export async function deleteStack(ctx, account, name, id) {
  const stack = await describeStack(ctx, account, name);
  if (!stack) return;
  if (stack.tags['mrd-instance'] !== id) throw new StepError(L(`The stack ${name} does not carry this instance's tag, so it was left alone.`, `堆疊 ${name} 冇呢個執行個體嘅標籤，所以冇郁。`));
  await run(ctx, account, ['cloudformation', 'delete-stack', '--stack-name', name]);
  const end = Date.now() + 30 * 60_000;
  for (;;) {
    const now = await describeStack(ctx, account, name);
    if (!now) return;
    if (now.status === 'DELETE_FAILED') throw new StepError(L(`AWS could not delete the stack ${name}.`, `AWS 刪除唔到堆疊 ${name}。`), { tail: await stackFailures(ctx, account, name), recovery: RECOVERY });
    if (Date.now() > end) throw new StepError(L(`The stack ${name} is still being deleted.`, `堆疊 ${name} 仲刪緊。`), { recovery: RECOVERY });
    await sleep(pollMs(ctx, 10_000), ctx.signal);
  }
}

export async function stackResources(ctx, account, name) {
  const found = await json(ctx, account, ['cloudformation', 'describe-stack-resources', '--stack-name', name]);
  return Object.fromEntries((found.StackResources ?? []).map((r) => [r.LogicalResourceId, r.PhysicalResourceId]));
}

// What the person agrees to pay for, each line in both languages with its price page.
export const costFacts = (values, creates) => [`${values.account} / ${values.region}`, ...creates.map((c) => {
  const say = (part, lang) => (typeof part === 'string' ? part : part[lang]);
  return L(`${c.kind.en}: ${say(c.name, 'en')} (${c.cost.en})`, `${c.kind['zh-HK']}：${say(c.name, 'zh-HK')}（${c.cost['zh-HK']}）`);
})];

export const listResources = (resources = {}) => Object.entries(resources).map(([kind, name]) => ({ kind, name }));

// "What will be made" while the person is still choosing. Reads nothing from AWS.
export function awsPreview(values, runsOn) {
  return {
    suggested: {},
    stops: [
      { icon: 'badge', label: L('Account', '帳戶'), value: values.account || L('Not confirmed yet', '未確認'), detail: L('You confirm this first', '要你先確認'), step: 'confirm' },
      { icon: 'public', label: L('Region', '區域'), value: values.region || L('Not chosen yet', '未揀'), step: 'stack' },
      { icon: 'cloud', label: L('Runs on', '執行位置'), value: runsOn, detail: L('Billed until you remove it', '移除之前一直收費'), step: 'stack' },
      { icon: 'link', label: L('You open', '開啟位址'), value: L('An address found after it starts', '啟動後先搵到嘅位址'), step: 'address', pending: true },
    ],
  };
}
