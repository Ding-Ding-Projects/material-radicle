// "Set up now": one click from nothing to a working Radicle node on this computer. It uses what is
// already here (a selected host, a host in Docker, Docker itself) and only adds what is missing.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { connect } from 'node:net';
import { join } from 'node:path';
import { CONTAINER, docker, IMAGE } from './docker-host.mjs';

const LABEL = 'org.opencontainers.image.source=https://github.com/Ding-Ding-Projects/material-radicle';
const DOCKER_LIMIT = 5 * 60_000;
const HOST_LIMIT = 3 * 60_000;
const DEPLOY = 'dev.dingding.materialradicle.deploy.instance';
const no = (error) => ({ ok: false, error });

/** True when nothing answers on this port of this computer. */
export function portFree(port) {
  return new Promise((done) => {
    const socket = connect({ port, host: '127.0.0.1', timeout: 1000 });
    const end = (free) => { socket.destroy(); done(free); };
    socket.once('connect', () => end(false)).once('error', () => end(true)).once('timeout', () => end(true));
  });
}

// Runs in one elevated window, after the person accepts the Windows prompt.
const INSTALL = `$ErrorActionPreference='Stop'
if (-not (Get-Command choco -ErrorAction SilentlyContinue)) {
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072
  Invoke-Expression ((New-Object Net.WebClient).DownloadString('https://community.chocolatey.org/install.ps1'))
  $env:Path += ";$env:ProgramData\\chocolatey\\bin"
}
choco install docker-desktop -y --no-progress
exit $LASTEXITCODE`;

/** Installs Docker Desktop with Chocolatey. Resolves { ok, restart?, error? }. */
export function installDocker() {
  const encoded = Buffer.from(INSTALL, 'utf16le').toString('base64');
  const outer = `$ErrorActionPreference='Stop'; try { $p = Start-Process powershell.exe -Verb RunAs -Wait -PassThru -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-EncodedCommand','${encoded}'; exit $p.ExitCode } catch { exit 1223 }`;
  return new Promise((done) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', outer], { windowsHide: true, stdio: 'ignore' });
    child.on('error', (e) => done(no(e.message)));
    child.on('close', (code) => {
      if (code === 0) done({ ok: true });
      else if (code === 3010 || code === 1641) done({ ok: true, restart: true });
      else if (code === 1223) done(no('The Windows permission prompt was not accepted, so Docker Desktop was not installed. Nothing was changed.'));
      else done(no(`Docker Desktop could not be installed (Chocolatey ended with code ${code}). Check your internet connection and try again.`));
    });
  });
}

const onPath = (cmd) => String(process.env.PATH ?? '').split(':').filter(Boolean).some((d) => existsSync(join(d, cmd)));
const pkexec = (args, timeoutMs) => new Promise((done) => {
  const child = spawn('pkexec', args, { stdio: 'ignore' });
  const t = setTimeout(() => child.kill(), timeoutMs);
  child.on('error', (e) => { clearTimeout(t); done(e.code === 'ENOENT' ? 127 : 1); });
  child.on('close', (code) => { clearTimeout(t); done(code ?? 1); });
});

/** Linux: installs the Docker engine with the system package manager, through pkexec (the system's own password prompt). */
export async function installDockerLinux(run = pkexec, has = onPath) {
  if (!has('pkexec')) return no('Docker is not installed, and this computer has no pkexec to ask for the administrator password. Install Docker with your package manager, then choose Set up now again.');
  const steps = has('apt-get') ? [['apt-get', 'update'], ['apt-get', 'install', '-y', 'docker.io']] : has('dnf') ? [['dnf', 'install', '-y', 'moby-engine']] : null;
  if (!steps) return no('Docker is not installed, and this computer has neither apt-get nor dnf. Install Docker with your package manager, then choose Set up now again.');
  for (const args of [...steps, ['systemctl', 'enable', '--now', 'docker']]) {
    const code = await run(args, 1_200_000);
    if (code === 126 || code === 127) return no('The administrator password prompt was not accepted, so Docker was not installed. Nothing else was changed.');
    if (code !== 0) return no(`Docker could not be installed (${args.join(' ')} ended with code ${code}). Check your internet connection and try again.`);
  }
  // A new member of the docker group can use the socket only after signing in again.
  const user = process.env.USER ?? process.env.LOGNAME;
  if (user && /^[a-z_][a-z0-9_.-]{0,31}$/i.test(user) && (await run(['usermod', '-aG', 'docker', user], 60_000)) === 0) return { ok: true, relogin: true };
  return { ok: true };
}

/** Radicle's node needs Git 2.47 or later. Answers the version found, and whether it is new enough. */
export async function gitVersion(read = readGitVersion) {
  const text = await read();
  const m = /git version (\d+)\.(\d+)/.exec(text ?? '');
  if (!m) return { found: null, ok: false };
  const [maj, min] = [Number(m[1]), Number(m[2])];
  return { found: `${maj}.${min}`, ok: maj > 2 || (maj === 2 && min >= 47) };
}
function readGitVersion() {
  return new Promise((done) => {
    let out = '';
    let child;
    try { child = spawn('git', ['--version'], { stdio: ['ignore', 'pipe', 'ignore'] }); } catch { done(''); return; }
    child.stdout.on('data', (d) => (out += d));
    child.on('error', () => done(''));
    child.on('close', () => done(out));
  });
}

/**
 * Linux: installs a Git new enough for Radicle, through pkexec (the system's own password prompt).
 * Ubuntu and Debian get it from the Git maintainers' package archive (ppa:git-core/ppa), Fedora
 * from its own packages.
 */
export async function installGitLinux(run = pkexec, has = onPath) {
  if (!has('pkexec')) return no('Radicle needs Git 2.47 or later, and this computer has no pkexec to ask for the administrator password. Install a newer Git with your package manager.');
  const steps = has('add-apt-repository') ? [['add-apt-repository', '-y', 'ppa:git-core/ppa'], ['apt-get', 'update'], ['apt-get', 'install', '-y', 'git']]
    : has('apt-get') ? [['apt-get', 'update'], ['apt-get', 'install', '-y', 'software-properties-common'], ['add-apt-repository', '-y', 'ppa:git-core/ppa'], ['apt-get', 'update'], ['apt-get', 'install', '-y', 'git']]
    : has('dnf') ? [['dnf', 'install', '-y', 'git']] : null;
  if (!steps) return no('Radicle needs Git 2.47 or later. This computer has neither apt-get nor dnf, so install a newer Git with your package manager.');
  for (const args of steps) {
    const code = await run(args, 1_200_000);
    if (code === 126 || code === 127) return no('The administrator password prompt was not accepted, so Git was not updated. Nothing else was changed.');
    if (code !== 0) return no(`Git could not be updated (${args.join(' ')} ended with code ${code}). Check your internet connection and try again.`);
  }
  return { ok: true };
}

const desktopFolders = () => [join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Docker', 'Docker'), join(process.env.LOCALAPPDATA ?? '', 'Programs', 'DockerDesktop')];

/** A Docker installed after this app started is not on the app's PATH yet. */
export function findDocker() {
  const bins = desktopFolders().map((f) => join(f, 'resources', 'bin')).filter((f) => existsSync(f) && !(process.env.PATH ?? '').includes(f));
  if (bins.length) process.env.PATH = [process.env.PATH, ...bins].join(process.platform === 'win32' ? ';' : ':');
}

async function openDocker(run) {
  if ((await run(['desktop', 'start', '--detach'], { timeoutMs: 60_000 })).ok) return;
  const exe = desktopFolders().map((f) => join(f, 'Docker Desktop.exe')).find((f) => existsSync(f));
  if (exe) spawn(exe, [], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  else if (process.platform === 'darwin') spawn('open', ['-a', 'Docker'], { stdio: 'ignore' }).on('error', () => {});
  else if (process.platform === 'linux' && onPath('pkexec') && onPath('systemctl')) await pkexec(['systemctl', 'start', 'docker'], 120_000);
}

/**
 * hosts, dockerHost and credentials are the app's own. `confirmInstall` asks before Docker is
 * installed; `askSignIn` opens the sign-in window for a host whose password only the person knows.
 */
export function createSetup({ hosts, dockerHost, credentials, confirmInstall, askSignIn, run = docker, install = installDocker, installLinux = installDockerLinux, open = () => openDocker(run), find = findDocker, free = portFree, platform = process.platform, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now }) {
  let busy = false;

  async function until(limit, check, waiting) {
    for (const started = now(); now() - started < limit; await sleep(3000)) {
      if (await check()) return true;
      waiting(Math.round((now() - started) / 1000));
    }
    return false;
  }

  const answers = async () => (await run(['version', '--format', '{{.Server.Version}}'], { timeoutMs: 20_000 }));

  async function needDocker(say) {
    find();
    let server = await answers();
    if (server.ok) return { ok: true };
    if (server.missing) {
      if (platform !== 'win32' && platform !== 'linux') return no('Docker is not installed. Install Docker, start it, then choose Set up now again.');
      if (!(await confirmInstall())) return no(`Setup stopped. ${platform === 'linux' ? 'Docker' : 'Docker Desktop'} was not installed and nothing was changed.`);
      say(platform === 'linux' ? 'Installing Docker. This takes a few minutes. Type your password when the system asks.' : 'Installing Docker Desktop. This takes several minutes. Accept the Windows prompt.');
      const made = platform === 'linux' ? await installLinux() : await install();
      if (!made.ok) return made;
      if (made.relogin) return no('Docker is installed and your user was added to the docker group. Sign out of Linux and back in once, then choose Set up now again.');
      if (made.restart) return no('Docker Desktop is installed, but Windows needs a restart to finish. Restart when it suits you, then choose Set up now again.');
      find();
    }
    say('Starting Docker');
    await open();
    const up = await until(DOCKER_LIMIT, async () => (server = await answers()).ok, (s) => say(`Waiting for Docker to start (${s} s). If Docker shows its terms, accept them.`));
    return up ? { ok: true } : no(`Docker did not start within ${DOCKER_LIMIT / 60_000} minutes. Open Docker Desktop, see what it asks for, then choose Set up now again. ${server.err ?? ''}`.trim());
  }

  /** Starts a stopped host. Older versions refuse to start while the last run's node socket is there. */
  async function startAgain(name) {
    const image = (await run(['container', 'inspect', name, '--format', '{{.Image}}'])).out.trim();
    await run(['stop', name], { timeoutMs: 120_000 });
    if (image) await run(['run', '--rm', '--volumes-from', name, '--entrypoint', 'rm', image, '-f', '/radicle/node/control.sock'], { timeoutMs: 120_000 });
    return run(['start', name], { timeoutMs: 120_000 });
  }

  /** The address of a Material Radicle host already in Docker here, started if it was stopped. */
  async function existing(say) {
    const r = await run(['ps', '-a', '--filter', `label=${LABEL}`, '--format', '{{.Names}}|{{.State}}']);
    if (!r.ok) return null;
    const found = r.out.split(/\r?\n/).map((l) => l.trim().split('|')).filter(([name]) => name);
    found.sort((a, b) => Number(b[1] === 'running') - Number(a[1] === 'running'));
    for (const [name, state] of found) {
      if (state !== 'running') {
        say(`Starting the host ${name}`);
        if (!(await startAgain(name)).ok) continue;
      }
      const port = (await run(['port', name, '8080/tcp'])).out.match(/:(\d+)\s*$/m)?.[1];
      if (port) return `http://127.0.0.1:${port}`;
    }
    return null;
  }

  async function create(say) {
    let port = 8080;
    while (port < 8100 && !(await free(port))) port++;
    return dockerHost.start({ port, lan: false }, say);
  }

  /** The container behind an address of this computer, as Docker describes it. */
  async function containerAt(url) {
    const port = new URL(url).port;
    const names = (await run(['ps', '--filter', `label=${LABEL}`, '--filter', `publish=${port}`, '--format', '{{.Names}}'])).out.split(/\r?\n/).filter(Boolean);
    if (names.length !== 1) return null;
    const r = await run(['container', 'inspect', names[0], '--format', '{{json .}}']);
    try { return r.ok ? { name: names[0], ...JSON.parse(r.out) } : null; } catch { return null; }
  }

  /** Replaces a host's container with the newest version. The data volume stays; a failure goes back. */
  async function update(id, url, say) {
    const old = await containerAt(url);
    const label = old?.Config?.Labels?.[DEPLOY];
    // Only containers this app or the deploy app made: how others were started is not known here.
    if (!old || !(label || old.name === CONTAINER) || !old.HostConfig?.Binds?.length) return no('This host runs an older version than this app, and it was not set up by this app, so it cannot be replaced from here. Update it in Material Radicle Deploy (Deployments, then Update) or where you set it up, then choose Check again.');
    say('Downloading the newest version of the host');
    const pulled = await run(['pull', IMAGE], { onLine: say, timeoutMs: 20 * 60_000 });
    if (!pulled.ok) return no(`The newest version could not be downloaded, so nothing was changed: ${pulled.err}`);
    const image = (await run(['image', 'inspect', IMAGE, '--format', '{{.Id}}'])).out.trim();
    if (image === old.Image) return no('This host needs an update, but no newer version is published yet. Nothing was changed.');
    const ports = Object.entries(old.HostConfig.PortBindings ?? {}).flatMap(([inside, list]) => (list ?? []).flatMap((b) => ['-p', `${b.HostIp ? `${b.HostIp.includes(':') ? `[${b.HostIp}]` : b.HostIp}:` : ''}${b.HostPort}:${inside}`]));
    const alias = (old.Config.Env ?? []).find((e) => e.startsWith('RAD_ALIAS='));
    const args = ['run', '-d', '--name', old.name, '--restart', old.HostConfig.RestartPolicy?.Name || 'unless-stopped', ...(label ? ['--label', `${DEPLOY}=${label}`] : []),
      ...ports, ...(alias ? ['-e', alias] : []), ...old.HostConfig.Binds.flatMap((b) => ['-v', b]), IMAGE];
    const previous = `${old.name}-previous`;
    say('Updating the host. Your repositories are kept.');
    const slow = { timeoutMs: 120_000 };
    const renamed = await run(['rename', old.name, previous]);
    if (!renamed.ok) return no(`The host could not be updated, so nothing was changed: ${renamed.err}`);
    await run(['stop', previous], slow);
    const made = await run(args, slow);
    const works = made.ok && await until(HOST_LIMIT, async () => (await hosts.test(id)).ok && !(await hosts.outdated(id)) && (await run(['container', 'inspect', old.name, '--format', '{{.State.Health.Status}}'])).out.trim() === 'healthy', (s) => say(`Waiting for the updated host (${s} s)`));
    if (works) { await run(['rm', previous]); return { ok: true }; }
    say('The update did not work. Going back to the version you had.');
    await run(['rm', '-f', old.name], slow);
    await run(['rename', previous, old.name]);
    const back = await startAgain(old.name);
    return no(back.ok ? `The updated host did not start, so the version you had is running again. ${made.err ?? ''}`.trim() : `The updated host did not start, and the version you had did not start either: ${back.err}. Your data is still in ${old.HostConfig.Binds[0].split(':')[0]}.`);
  }

  /** Signs in: with a new account on a host without an owner, otherwise by asking once. */
  async function signIn(id, say) {
    const what = await hosts.prepareSignIn(id);
    if (!what.ok) return what;
    if (what.mode === 'register' && hosts.isLocal(id) && credentials.canSave()) {
      say('Creating your account on the host');
      const account = { username: 'owner', password: randomBytes(18).toString('base64url') };
      // Saved first and kept if the answer is lost: an account without its password is unusable.
      await credentials.set(id, account);
      return hosts.signIn(id, { ...account, register: true });
    }
    say(what.mode === 'register' ? 'Choose a name and password for the host' : 'Sign in to the host in the window that opened');
    return askSignIn(id, what);
  }

  async function finish(id, say) {
    if (await hosts.outdated(id)) {
      if (!hosts.isLocal(id)) return no('This host runs an older version than this app. Update it in Material Radicle Deploy (Deployments, then Update) or where it runs, then choose Check again.');
      const updated = await update(id, hosts.addressOf(id), say);
      if (!updated.ok) return updated;
    }
    let can = await hosts.capabilities();
    if (can.state === 'signed-out') {
      const signed = await signIn(id, say);
      if (!signed.ok) return no(signed.error === 'Cancelled.' ? 'The host is running, but you are not signed in yet. Choose Set up now to finish.' : signed.error);
      can = await hosts.capabilities();
    }
    if (can.state !== 'ready' || !can.rad) return no('The host is running, but it did not say that Radicle is ready. Wait a moment, then choose Set up now again.');
    return { ok: true, message: 'Radicle is ready. You can create repositories now.' };
  }

  async function setUp(say) {
    const active = hosts.activeHost();
    if (active && (!hosts.isLocal(active.id) || (await hosts.test(active.id)).ok)) return finish(active.id, say);

    say('Looking for Docker');
    const ready = await needDocker(say);
    if (!ready.ok) return ready;
    say('Looking for a Radicle host on this computer');
    let url = await existing(say);
    if (!url) {
      const made = await create(say);
      if (!made.ok) return made;
      url = made.url;
    }
    const id = await hosts.remember('This computer (Docker)', url);
    const up = await until(HOST_LIMIT, async () => (await hosts.test(id)).ok, (s) => say(`Waiting for the host to answer (${s} s)`));
    if (!up) return no(`The host at ${url} did not answer. Open the Hosts page to see its state.`);
    await hosts.select(id);
    return finish(id, say);
  }

  return {
    async run(say = () => {}) {
      if (busy) return no('Setup is already running.');
      busy = true;
      try { return await setUp(say); }
      catch (error) { return no(error.message); }
      finally { busy = false; }
    },
  };
}
