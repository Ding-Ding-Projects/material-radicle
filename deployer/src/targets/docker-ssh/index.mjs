// Docker on another machine, through the system ssh client with the user's own keys or agent.
// Passwords are never asked for or stored, and host key checking is always on.
import { appendFile, mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { L } from '../../core/text.mjs';
import { StepError } from '../../core/errors.mjs';
import { dockerFields, planDocker, deployDocker, dockerActions, dockerRemoval, isPublicList } from '../../core/docker.mjs';

export const id = 'docker-ssh';
export const title = L('Docker on another machine', '另一部機嘅 Docker');
export const summary = L('Run it on a Linux server or home box that you reach with ssh.', '喺你用 ssh 連到嘅 Linux 伺服器或家用主機執行。');

const HOST = '[A-Za-z0-9](?:[A-Za-z0-9._-]{0,251}[A-Za-z0-9])?|[0-9A-Fa-f]{0,4}(?::[0-9A-Fa-f]{0,4}){2,7}';
const USER = '[A-Za-z_][A-Za-z0-9._-]{0,63}';

// Quotes one argument for the remote POSIX shell, which ssh always uses.
export const remoteQuote = (arg) => (/^[A-Za-z0-9_./:=@-]+$/.test(arg) ? arg : `'${arg.replaceAll("'", `'\\''`)}'`);

export function destination(connection) {
  const { sshHost, sshUser } = connection;
  if (!new RegExp(`^(?:${HOST})$`).test(sshHost ?? '') || (sshUser && !new RegExp(`^(?:${USER})$`).test(sshUser))) throw new StepError(L('The ssh host or user name is not valid.', 'ssh 主機或使用者名稱無效。'));
  return sshUser ? `${sshUser}@${sshHost}` : sshHost;
}

function options({ sshPort, identityFile }) {
  return [
    '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=15',
    ...(sshPort ? ['-p', String(sshPort)] : []),
    ...(identityFile ? ['-i', identityFile] : []),
  ];
}

export const sshArgs = (connection, command) => [...options(connection), '--', destination(connection), command.map(remoteQuote).join(' ')];

const CONNECT_HELP = [
  L('Check that "ssh" to this machine works in a terminal with your key or ssh agent. A key with a passphrase must be loaded into the agent.', '喺終端機確認用你嘅金鑰或 ssh agent 可以 ssh 去呢部機。有密碼嘅金鑰要先載入 agent。'),
  L('On that machine, your user must be allowed to run docker (usually the "docker" group).', '嗰部機上面你嘅使用者要有權執行 docker（通常係 docker 群組）。'),
];

// Shows the server's key fingerprints and asks, the first time only. A changed key is never accepted.
export async function ensureHostKey(ctx, connection) {
  const dest = destination(connection);
  const resolved = await ctx.run('ssh', ['-G', ...options(connection), '--', dest], { quiet: true });
  const config = Object.fromEntries(resolved.stdout.split('\n').map((l) => l.trim().split(/\s+/, 2)).filter((p) => p.length === 2));
  const hostname = config.hostname ?? connection.sshHost;
  const port = config.port ?? '22';
  const known = config.hostkeyalias ?? (port === '22' ? hostname : `[${hostname}]:${port}`);
  const found = await ctx.run('ssh-keygen', ['-F', known], { allowFail: true, quiet: true });
  if (found.code === 0 && found.stdout.trim()) return { hostname };
  const scan = await ctx.run('ssh-keyscan', ['-T', '15', '-p', port, hostname], { allowFail: true, quiet: true, timeout: 60_000 });
  const keys = scan.stdout.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  if (!keys.length) throw new StepError(L(`No ssh key could be read from ${hostname}.`, `讀唔到 ${hostname} 嘅 ssh 金鑰。`), { tail: scan.lines, recovery: CONNECT_HELP });
  const prints = await ctx.run('ssh-keygen', ['-lf', '-'], { input: `${keys.join('\n')}\n`, quiet: true });
  const yes = await ctx.confirm({
    title: L(`First connection to ${hostname}`, `第一次連線到 ${hostname}`),
    body: L('Compare these fingerprints with the machine itself. Trust it only if they match.', '請同嗰部機本身嘅指紋比對。吻合先好信任。'),
    facts: prints.stdout.split('\n').filter(Boolean),
    confirmLabel: L('Trust and continue', '信任並繼續'),
  });
  if (!yes) throw new StepError(L('The server key was not trusted, so nothing was done.', '未信任伺服器金鑰，所以乜都冇做。'), { recovery: [L('Try again and confirm the fingerprints, or connect once in a terminal yourself.', '再試一次並確認指紋，或者自己喺終端機連線一次。')] });
  const folder = join(ctx.env.USERPROFILE ?? ctx.env.HOME ?? homedir(), '.ssh');
  await mkdir(folder, { recursive: true });
  const entries = keys.map((line) => [known, ...line.split(/\s+/).slice(1)].join(' '));
  await appendFile(join(folder, 'known_hosts'), `\n${entries.join('\n')}\n`);
  return { hostname };
}

export async function sshHost(ctx, connection) {
  const { hostname } = await ensureHostKey(ctx, connection);
  const dest = destination(connection);
  const remote = (command, opts) => ctx.run('ssh', sshArgs(connection, command), { recovery: CONNECT_HELP, ...opts });
  let addressList;
  const machineAddresses = async () => {
    addressList ??= remote(['hostname', '-I'], { allowFail: true, quiet: true }).then((r) => (r.code === 0 ? r.stdout.trim().split(/\s+/).filter((a) => /^\d+\.\d+\.\d+\.\d+$/.test(a)) : []));
    return addressList;
  };
  return {
    key: `ssh:${dest}:${connection.sshPort || ''}`,
    local: false,
    commandPrefix: ['ssh', ...(connection.sshPort ? ['-p', String(connection.sshPort)] : []), dest],
    engineRecovery: CONNECT_HELP,
    recordFields: { connection: { sshHost: connection.sshHost, sshUser: connection.sshUser || '', sshPort: connection.sshPort || '', identityFile: connection.identityFile || '' } },
    docker: (args, opts) => remote(['docker', ...args], opts),
    async isPublic() {
      const named = await ctx.resolve(hostname).catch(() => []);
      return isPublicList([...named, ...(await machineAddresses()).filter((a) => !a.startsWith('172.'))]);
    },
    // The name the user connects with first, then the machine's own addresses (not docker bridges).
    addresses: async () => [...new Set([hostname, ...(await machineAddresses()).filter((a) => !a.startsWith('172.'))])],
    localAddresses: () => [],
    interval: ctx.env.MRD_POLL_MS ? Number(ctx.env.MRD_POLL_MS) : undefined,
    tunnel: (record) => ({
      command: ['ssh', ...(connection.sshPort ? ['-p', String(connection.sshPort)] : []), '-L', `${record.ports.web}:127.0.0.1:${record.ports.web}`, dest].join(' '),
      then: `http://127.0.0.1:${record.ports.web}`,
    }),
  };
}

export async function detect(ctx) {
  try {
    const version = await ctx.run('ssh', ['-V'], { allowFail: true, quiet: true, timeout: 15_000 });
    return { available: true, why: L('The ssh client is installed.', '已安裝 ssh 用戶端。'), facts: [[L('ssh', 'ssh'), (version.stderr || version.stdout).trim().split(',')[0]]] };
  } catch (error) {
    if (!error.missing) throw error;
    return { available: false, why: L('The ssh client is not installed. Add "OpenSSH Client" in Windows optional features.', '未安裝 ssh 用戶端。請喺 Windows 選用功能加入「OpenSSH Client」。'), facts: [] };
  }
}

export const fields = () => [
  { name: 'sshHost', type: 'text', label: L('Machine address', '機器位址'), help: L('A name, IP address or a Host from your ssh config.', '名稱、IP 位址，或者 ssh 設定入面嘅 Host。'), required: true, pattern: HOST },
  { name: 'sshUser', type: 'text', label: L('User name', '使用者名稱'), pattern: USER },
  { name: 'sshPort', type: 'port', label: L('ssh port', 'ssh 連接埠') },
  { name: 'identityFile', type: 'file', label: L('Key file', '金鑰檔案'), help: L('Only needed when ssh does not already pick the right key.', '只有 ssh 唔識自動揀啱金鑰時先需要。') },
  ...dockerFields(),
];

const connectionOf = (values) => ({ sshHost: values.sshHost, sshUser: values.sshUser, sshPort: values.sshPort, identityFile: values.identityFile });

export const plan = async (ctx, values) => planDocker(ctx, await sshHost(ctx, connectionOf(values)), id, values);
export const deploy = async (ctx, thePlan, values) => deployDocker(ctx, await sshHost(ctx, connectionOf(values)), thePlan, values);
export const actions = dockerActions((ctx, record) => sshHost(ctx, record.connection));
export const removal = dockerRemoval;
