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

const desktopPath = (ctx) => join(ctx.env.ProgramFiles ?? 'C:\\Program Files', 'Docker', 'Docker', 'Docker Desktop.exe');

export async function detect(ctx) {
  let version;
  try {
    version = await ctx.run('docker', ['version', '--format', '{{json .}}'], { allowFail: true, quiet: true, timeout: 20_000 });
  } catch (error) {
    if (!error.missing) throw error;
    return { available: false, why: L('Docker is not installed. Install Docker Desktop, then check again.', '未安裝 Docker。請安裝 Docker Desktop，然後再檢查。'), facts: [], link: 'https://www.docker.com/products/docker-desktop/' };
  }
  let info = {};
  try { info = JSON.parse(version.stdout); } catch { /* the engine is not answering */ }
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
