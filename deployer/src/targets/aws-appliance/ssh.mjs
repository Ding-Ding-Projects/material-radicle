// The server's SSH side: a new key pair made here, the server's host key read from its own console,
// login checks, and the tunnel that reaches the web page without opening its port.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { L } from '../../core/text.mjs';
import { StepError, sleep, throwIfCancelled } from '../../core/errors.mjs';
import * as aws from '../aws-container/aws.mjs';

export const USER = 'ubuntu';
const HOST_KEY = /MRD-HOSTKEY (ssh-ed25519 [A-Za-z0-9+/=]+)/g;
const tunnels = new Map();

export const keyFile = (folder) => join(folder, 'id_ed25519');
const knownHosts = (folder) => join(folder, 'known_hosts');
const slashes = (path) => path.replaceAll('\\', '/');

// A folder only this Windows user can read, then a fresh key pair inside it.
export async function makeKey(ctx, folder, comment) {
  await mkdir(folder, { recursive: true, mode: 0o700 });
  if (ctx.platform === 'win32') {
    const user = [ctx.env.USERDOMAIN, ctx.env.USERNAME].filter(Boolean).join('\\');
    if (!user) throw new StepError(L('The Windows user name is unknown, so the key folder could not be protected.', '唔知 Windows 使用者名稱，保護唔到金鑰資料夾。'));
    await ctx.run('icacls', [folder, '/inheritance:r', '/grant:r', `${user}:(OI)(CI)F`], { quiet: true });
  }
  const file = keyFile(folder);
  await ctx.run('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', comment, '-f', file], { quiet: true });
  return (await readFile(`${file}.pub`, 'utf8')).trim();
}

const config = (folder) => join(folder, 'ssh_config');

// Every setting lives in one config file, so the command a person copies is short and works in any
// shell, even when the folder has spaces in its name.
const configText = (record) => `Host server
  HostName ${record.ip}
  User ${USER}
  IdentityFile "${slashes(keyFile(record.folder))}"
  IdentitiesOnly yes
  UserKnownHostsFile "${slashes(knownHosts(record.folder))}"
  GlobalKnownHostsFile none
  StrictHostKeyChecking yes
  BatchMode yes
  ConnectTimeout 10
`;

export const sshRun = (ctx, record, command, opts) => ctx.run('ssh', ['-F', config(record.folder), 'server', command], { quiet: true, ...opts });

export const sshCommand = (record, forward) => ['ssh', '-F', `"${slashes(config(record.folder))}"`, ...(forward ? ['-L', `${record.tunnelPort}:127.0.0.1:8080`] : []), 'server'].join(' ');

export async function trustHost(record) {
  await writeFile(knownHosts(record.folder), `${record.ip} ${record.sshHostKey}\n`);
  await writeFile(config(record.folder), configText(record));
}

// The first boot writes the server's public host key to its console, which only this AWS account
// can read. Nothing is trusted from the network itself. `old` skips the key of a replaced disk.
export async function readHostKey(ctx, account, instanceId, { old, timeout = 15 * 60_000 } = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    throwIfCancelled(ctx.signal);
    const out = await aws.json(ctx, account, ['ec2', 'get-console-output', '--instance-id', instanceId, '--latest'], { silent: true });
    const found = [...String(out.Output ?? '').matchAll(HOST_KEY)].at(-1)?.[1];
    if (found && found !== old) return found;
    if (Date.now() > end) throw new StepError(L('The server did not print its SSH host key on its console in time.', '伺服器冇喺限定時間內喺主控台印出 SSH 主機金鑰。'), { recovery: [L('Open Logs for this instance to see how far the first boot got.', '喺呢個執行個體開「記錄」，睇下首次開機去到邊。')] });
    await sleep(aws.pollMs(ctx, 10_000), ctx.signal);
  }
}

// A real login with the new key.
export async function waitLogin(ctx, record, { timeout = 10 * 60_000 } = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    throwIfCancelled(ctx.signal);
    const out = await sshRun(ctx, record, 'echo mrd-ok', { allowFail: true, timeout: 40_000 });
    if (out.code === 0 && out.stdout.includes('mrd-ok')) return;
    if (Date.now() > end) throw new StepError(L(`SSH login to ${record.ip} did not work.`, `SSH 登入 ${record.ip} 唔成功。`), { code: out.code, tail: out.lines, recovery: [L('If your internet address changed, the firewall no longer lets you in. Change the rule in the AWS console, or remove and deploy again.', '如果你嘅上網位址變咗，防火牆就唔畀你入。喺 AWS 主控台改規則，或者移除再部署。')] });
    await sleep(aws.pollMs(ctx, 10_000), ctx.signal);
  }
}

export const tunnelUrl = (record) => `http://127.0.0.1:${record.tunnelPort}`;

// One ssh process per server, kept until the app closes or the server is stopped or removed.
export function openTunnel(ctx, record) {
  const had = tunnels.get(record.id);
  if (had?.running && had.ip === record.ip) return had;
  had?.controller.abort();
  const controller = new AbortController();
  const state = { running: true, ip: record.ip, controller, lines: [] };
  tunnels.set(record.id, state);
  ctx.run('ssh', ['-F', config(record.folder), '-o', 'ExitOnForwardFailure=yes', '-o', 'ServerAliveInterval=30', '-N', '-L', `127.0.0.1:${record.tunnelPort}:127.0.0.1:8080`, 'server'],
    { quiet: true, timeout: 0, signal: controller.signal, allowFail: true })
    .then((out) => { state.lines = out.lines; }, () => {})
    .finally(() => { state.running = false; });
  return state;
}

export function closeTunnel(id) {
  tunnels.get(id)?.controller.abort();
  tunnels.delete(id);
}

export function closeTunnels() {
  for (const id of [...tunnels.keys()]) closeTunnel(id);
}
