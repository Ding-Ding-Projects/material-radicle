// Docker on this computer.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { L } from '../../core/text.mjs';
import { StepError } from '../../core/errors.mjs';
import { dockerFields, planDocker, deployDocker, dockerActions, dockerRemoval, isPublicList } from '../../core/docker.mjs';

export const id = 'docker-local';
export const title = L('Docker on this computer', '呢部電腦嘅 Docker');
export const summary = L('Run Material Radicle in a container here. The quickest way.', '喺呢部電腦用容器執行 Material Radicle，最快捷。');

const START_DOCKER = [L('Open Docker Desktop, wait until it says the engine is running, then try again.', '開啟 Docker Desktop，等佢顯示引擎執行中，再試一次。')];

export function localHost(ctx) {
  return {
    key: 'local',
    local: true,
    engineRecovery: START_DOCKER,
    docker: (args, opts) => ctx.run('docker', args, opts),
    isPublic: async () => isPublicList(ctx.lan().map((a) => a.address)),
    addresses: async () => [...ctx.lan().map((a) => a.address), '127.0.0.1'],
    localAddresses: () => ['127.0.0.1'],
    interval: ctx.env.MRD_POLL_MS ? Number(ctx.env.MRD_POLL_MS) : undefined,
  };
}

// On Linux the engine is a system service. Setup asks for the administrator password through
// pkexec (the system's own prompt), and runs each command as an argument list.
const has = async (ctx, cmd) => String(ctx.env.PATH ?? '').split(':').filter(Boolean).some((dir) => existsSync(join(dir, cmd)));
const packageTool = async (ctx) => ((await has(ctx, 'apt-get')) ? 'apt-get' : (await has(ctx, 'dnf')) ? 'dnf' : null);
const linuxFix = async (ctx, call, label) => (ctx.platform === 'linux' && (await has(ctx, 'pkexec')) ? { call, label } : undefined);

const desktopPath = (ctx) => join(ctx.env.ProgramFiles ?? 'C:\\Program Files', 'Docker', 'Docker', 'Docker Desktop.exe');

export async function detect(ctx) {
  let version;
  try {
    version = await ctx.run('docker', ['version', '--format', '{{json .}}'], { allowFail: true, quiet: true, timeout: 20_000 });
  } catch (error) {
    if (!error.missing) throw error;
    if (ctx.platform === 'linux') {
      const tool = await packageTool(ctx);
      return { available: false, why: L('Docker is not installed on this Linux computer.', '呢部 Linux 電腦未安裝 Docker。'), facts: [], fix: tool ? await linuxFix(ctx, 'installLinux', L('Install Docker', '安裝 Docker')) : undefined, link: 'https://docs.docker.com/engine/install/' };
    }
    return { available: false, why: L('Docker is not installed. Install Docker Desktop, then check again.', '未安裝 Docker。請安裝 Docker Desktop，然後再檢查。'), facts: [], link: 'https://www.docker.com/products/docker-desktop/' };
  }
  let info = {};
  try { info = JSON.parse(version.stdout); } catch { /* the engine is not answering */ }
  if (!info.Server && ctx.platform === 'linux') {
    const denied = /permission denied/i.test(`${version.stderr ?? ''}${version.stdout ?? ''}`);
    return {
      available: false,
      why: denied ? L('Docker is running, but your user may not use its socket (/var/run/docker.sock).', 'Docker 運行緊，但你嘅用戶唔可以用佢嘅 socket（/var/run/docker.sock）。')
        : L('Docker is installed, but its service is not running.', '已安裝 Docker，但服務未運行。'),
      facts: info.Client?.Version ? [[L('Docker', 'Docker'), info.Client.Version]] : [],
      fix: denied ? await linuxFix(ctx, 'joinDockerGroup', L('Let me use Docker', '畀我用 Docker')) : await linuxFix(ctx, 'startLinux', L('Start Docker', '開 Docker')),
    };
  }
  if (!info.Server) {
    const canOpen = ctx.platform === 'win32' && !!ctx.openApp && existsSync(desktopPath(ctx));
    return {
      available: false,
      why: L('Docker is installed, but its engine is not running.', '已安裝 Docker，但引擎未執行。'),
      facts: info.Client?.Version ? [[L('Docker', 'Docker'), info.Client.Version]] : [],
      fix: canOpen ? { call: 'openDesktop', label: L('Open Docker Desktop', '開啟 Docker Desktop') } : undefined,
    };
  }
  const compose = await ctx.run('docker', ['compose', 'version', '--short'], { allowFail: true, quiet: true, timeout: 20_000 });
  return {
    available: true,
    why: L('Docker is running.', 'Docker 執行中。'),
    facts: [[L('Docker engine', 'Docker 引擎'), info.Server.Version], [L('Compose', 'Compose'), compose.code === 0 ? compose.stdout.trim() : L('not installed (not needed)', '未安裝（唔需要）')]],
  };
}

export const calls = {
  async installLinux(ctx) {
    const tool = await packageTool(ctx);
    if (ctx.platform !== 'linux' || !tool) throw new StepError(L('Install Docker with your package manager, then check again.', '用套件管理員安裝 Docker，然後再檢查。'));
    if (tool === 'apt-get') {
      await ctx.run('pkexec', ['apt-get', 'update'], { timeout: 600_000 });
      await ctx.run('pkexec', ['apt-get', 'install', '-y', 'docker.io'], { timeout: 1_200_000 });
    } else await ctx.run('pkexec', ['dnf', 'install', '-y', 'moby-engine'], { timeout: 1_200_000 });
    await ctx.run('pkexec', ['systemctl', 'enable', '--now', 'docker'], { timeout: 120_000 });
    return { message: L('Docker is installed. If it says your user may not use it next, choose Let me use Docker.', 'Docker 裝好咗。如果之後話你嘅用戶唔可以用，揀「畀我用 Docker」。') };
  },
  async startLinux(ctx) {
    await ctx.run('pkexec', ['systemctl', 'start', 'docker'], { timeout: 120_000 });
    return { message: L('Docker is starting. Check again in a moment.', 'Docker 開緊，等陣再檢查。') };
  },
  async joinDockerGroup(ctx) {
    const user = ctx.env.USER ?? ctx.env.LOGNAME;
    if (!user || !/^[a-z_][a-z0-9_.-]{0,31}$/i.test(user)) throw new StepError(L('Your user name could not be read.', '讀唔到你嘅用戶名。'));
    await ctx.run('pkexec', ['usermod', '-aG', 'docker', user], { timeout: 120_000 });
    return { message: L('Done. Sign out of Linux and back in once, then check again: a new group counts only after that.', '搞掂。登出 Linux 再登入一次，然後再檢查：新群組要咁先生效。') };
  },
  async openDesktop(ctx) {
    const path = desktopPath(ctx);
    if (!ctx.openApp || !existsSync(path)) throw new StepError(L('Docker Desktop was not found.', '搵唔到 Docker Desktop。'));
    await ctx.openApp(path);
    return { message: L('Docker Desktop is opening. Check again in a minute.', 'Docker Desktop 開緊，一分鐘後再檢查。') };
  },
};

export const fields = () => dockerFields();
export const plan = (ctx, values) => planDocker(ctx, localHost(ctx), id, values);
export const deploy = (ctx, thePlan, values) => deployDocker(ctx, localHost(ctx), thePlan, values);
export const actions = dockerActions(async (ctx) => localHost(ctx));
export const removal = dockerRemoval;
