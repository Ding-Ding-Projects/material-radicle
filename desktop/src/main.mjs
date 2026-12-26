// Material Radicle desktop: a frameless Material 3 window around the web app. Actions run either on
// this computer (allow-listed Git and `rad` commands) or on a signed-in Material Radicle host.
import { createLiveFolder } from './webdav.mjs';
import { createBackupSchedule } from './backup-schedule.mjs';
import { createLiveMount } from './live-mount.mjs';
import { createOpenCopy } from './open-copy.mjs';
import { app, BrowserWindow, clipboard, dialog, ipcMain, safeStorage, shell, protocol, net, session } from 'electron';
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import { localCapabilities } from './capabilities.mjs';
import { POLICIES, resolveInside } from './app-protocol.mjs';
import { createHosts } from './hosts.mjs';
import { createDockerHost } from './docker-host.mjs';
import { createCredentials } from './credentials.mjs';
import { createSetup } from './setup.mjs';
import { runSetupStep, setupStep } from './squirrel.mjs';
import { registerHandlers } from './ipc.mjs';
import { createEditors } from './editors.mjs';
import { pathInfo } from './paths.mjs';
import { createVault } from './vault.mjs';
import { createMachines } from './machines/index.mjs';
import { openSignInWindow } from './sign-in-window.mjs';
import { setUpDataFolders, registerRecords } from './records/register.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const roots = { ui: join(here, '..', 'app-ui'), prompt: join(here, 'prompt') };
const serverDir = app.isPackaged ? join(process.resourcesPath, 'server') : join(here, '..', '..', 'server', 'src');
const actionsPath = join(serverDir, 'actions.mjs');

const step = setupStep(process.argv);

// The Linux packages carry Radicle (rad, radicle-node, git-remote-rad, radicle-httpd), checked
// against its published checksums when it was built, so nothing else has to be installed for it.
// A rad already on this computer comes first.
const bundled = app.isPackaged ? join(process.resourcesPath, 'radicle', 'bin') : join(here, '..', 'radicle-bin');
if (process.platform === 'linux' && existsSync(join(bundled, 'rad'))) process.env.PATH = [process.env.PATH, bundled].filter(Boolean).join(':');

// Before the app is ready, so the chosen profile folder is the one that is opened.
const folders = setUpDataFolders();

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

function rad(args, timeoutMs = 60_000) {
  return new Promise((resolve) => {
    let out = '', err = '';
    let child;
    try { child = spawn(process.env.RAD_BIN || 'rad', args, { env: { ...process.env, NO_COLOR: '1' } }); }
    catch (e) { resolve({ ok: false, output: '', error: String(e) }); return; }
    const t = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => { clearTimeout(t); resolve({ ok: false, output: out, error: e.code === 'ENOENT' ? 'The rad command line tool is not installed on this computer.' : e.message }); });
    child.on('close', (code) => { clearTimeout(t); resolve({ ok: code === 0, output: out, error: code === 0 ? undefined : err.trim() || `rad exited with code ${code}` }); });
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1360, height: 880, minWidth: 720, minHeight: 560, frame: false, titleBarStyle: 'hidden', backgroundColor: '#fcf8ff', show: false,
    webPreferences: { preload: join(here, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  // The window keeps the preload bridge, so it never leaves the app's own pages.
  win.webContents.on('will-navigate', (event, url) => { if (!url.startsWith('app://ui/')) event.preventDefault(); });
  win.loadURL('app://ui/index.html');
  return win;
}

// Radicle's node refuses to start with Git older than 2.47 (Ubuntu 24.04 has 2.43), so on Linux
// the app checks once at start and offers to install a newer Git with the system's own prompt.
async function checkGitLinux() {
  if (process.platform !== 'linux') return;
  const { gitVersion, installGitLinux } = await import('./setup.mjs');
  const v = await gitVersion();
  if (v.ok) return;
  const { dialog } = await import('electron');
  const why = v.found ? `This computer has Git ${v.found}. Radicle's node needs Git 2.47 or later.` : 'Git is not installed. Radicle needs Git 2.47 or later.';
  const { response } = await dialog.showMessageBox({ type: 'warning', title: 'Material Radicle', message: 'Radicle needs a newer Git', detail: `${why} Install it now? Your system will ask for the administrator password.`, buttons: ['Install Git', 'Not now'], defaultId: 0, cancelId: 1 });
  if (response !== 0) return;
  const r = await installGitLinux();
  await dialog.showMessageBox({ type: r.ok ? 'info' : 'error', title: 'Material Radicle', message: r.ok ? 'Git is up to date.' : 'Git was not updated.', detail: r.ok ? 'Radicle can start now.' : r.error });
}

async function start() {
  protocol.handle('app', async (req) => {
    const u = new URL(req.url);
    const root = roots[u.hostname];
    if (!root) return new Response('Not found', { status: 404 });
    let file = resolveInside(root, u.pathname);
    if (!file || !existsSync(file)) file = join(root, 'index.html'); // the web app routes by itself
    const res = await net.fetch(pathToFileURL(file).toString());
    const headers = new Headers(res.headers);
    headers.set('content-security-policy', POLICIES[u.hostname]);
    headers.set('x-content-type-options', 'nosniff');
    return new Response(res.body, { status: res.status, headers });
  });
  session.defaultSession.setPermissionRequestHandler((_contents, permission, allow) => allow(permission === 'clipboard-sanitized-write'));
  const { runAction, startGithubSync, startStorage, startGameSchedules, stopGameServers, gameServersRunning } = await import(pathToFileURL(actionsPath).toString());
  // A GitHub sync that was cut off when the app closed or Windows stopped carries on.
  startGithubSync?.();
  // Storage disks sync when idle, and their unfinished uploads carry on.
  startStorage?.();
  startGameSchedules?.();
  // Game servers are asked to save and stop before the app goes away.
  let stopped = false;
  app.on('before-quit', (event) => {
    // With no server running the quit is left alone, so an update can still install on the way out.
    if (stopped || !gameServersRunning?.()) return;
    event.preventDefault();
    stopGameServers().finally(() => { stopped = true; app.quit(); });
  });
  const { WORKSPACE, isInside } = await import(pathToFileURL(join(serverDir, 'git-safe.mjs')).toString());
  const credentials = await createCredentials(join(app.getPath('userData'), 'sign-in.json'), safeStorage);
  const hosts = await createHosts({ file: join(app.getPath('userData'), 'hosts.json'), credentials });
  const dockerHost = createDockerHost();
  const signInWindow = (parent, config, submit) => openSignInWindow(parent, join(here, 'preload-prompt.cjs'), config, submit);
  const main = () => BrowserWindow.getAllWindows().find((w) => !w.getParentWindow());
  const setup = createSetup({
    hosts, dockerHost, credentials,
    confirmInstall: async () => (await dialog.showMessageBox(main(), {
      type: 'question', buttons: ['Install and set up', 'Cancel'], defaultId: 0, cancelId: 1,
      message: process.platform === 'linux' ? 'Install Docker?' : 'Install Docker Desktop?',
      detail: process.platform === 'linux'
        ? 'The host runs in Docker. Setup installs the Docker engine with your package manager (apt-get or dnf), starts it and lets your user use it. The system asks for your password.'
        : 'Radicle has no version for Windows, so it runs in Docker. Setup installs Docker Desktop with Chocolatey (about 600 MB) and accepts its licence for you. It is free for personal use and small businesses. Windows asks for permission once.',
    })).response === 0,
    // Kept for hosts on this computer only, so the next start signs in by itself.
    askSignIn: (id, what) => signInWindow(main(), what, async (values) => {
      const r = await hosts.signIn(id, values);
      if (r.ok && hosts.isLocal(id)) await credentials.set(id, values);
      return r;
    }),
  });
  const localRun = (op) => runAction(op, (args) => rad(args));
  const { backupPath: backupPathOf } = await import(pathToFileURL(actionsPath.replace(/actions\.mjs$/, 'backup.mjs')).toString());
  const liveMount = createLiveMount({ live: createLiveFolder({ run: (op) => (hosts.activeHost() ? hosts.run(op) : localRun(op)) }), file: join(app.getPath('userData'), 'live-folder.json') });
  setTimeout(() => void liveMount.restore().catch(() => {}), 5_000);
  const activeRun = (op) => (hosts.activeHost() ? hosts.run(op) : localRun(op));
  const backupSchedule = createBackupSchedule({
    file: join(app.getPath('userData'), 'backup-schedule.json'), safeStorage, run: activeRun,
    hostUrl: () => hosts.activeHost()?.url ?? null,
    localPath: (name) => backupPathOf(name),
    busy: async () => { const u = hosts.activeHost()?.url; if (!u) return false; try { const r = await fetch(`${u}/auth/status`, { signal: AbortSignal.timeout(10_000) }); return (await r.json()).busy === true; } catch { return true; } },
  });
  // Scheduled backups: checked every hour; each runs only when due and quiet.
  setInterval(() => void backupSchedule.tick().catch(() => {}), 60 * 60_000);
  setTimeout(() => void backupSchedule.tick().catch(() => {}), 10 * 60_000);
  const openCopy = createOpenCopy({ hosts, workspace: WORKSPACE, documents: app.getPath('documents'), shell });
  // Copies brought from a host stay in step with it, every ten minutes and a minute after start.
  setTimeout(() => void openCopy.keepInStep().catch(() => {}), 60_000);
  setInterval(() => void openCopy.keepInStep().catch(() => {}), 10 * 60_000);
  registerHandlers({
    machines: createMachines({
      appData: app.getPath('appData'), documents: app.getPath('documents'),
      confirm: async ([title, titleZh, detail, detailZh]) => {
        const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
        const r = await dialog.showMessageBox(win, { type: 'warning', buttons: ['Cancel 取消', 'Go ahead 繼續'], defaultId: 0, cancelId: 0, noLink: true, title: 'Material Radicle', message: `${title}\n${titleZh}`, detail: `${detail}\n\n${detailZh}` });
        return r.response === 1;
      },
    }),
    editors: createEditors({ file: join(app.getPath('userData'), 'editors.json'), exportDir: join(app.getPath('userData'), 'exports'), workspace: WORKSPACE, isInside }),
    pathInfo: (path) => pathInfo(path, { workspace: WORKSPACE, isInside }),
    openCopy,
    hosts,
    dockerHost,
    setup,
    copySignIn: (id) => {
      const account = credentials.get(id);
      if (!account) return { ok: false, error: 'No sign-in details are saved for this host.' };
      clipboard.writeText(`Name: ${account.username}\r\nPassword: ${account.password}`);
      return { ok: true, message: 'Name and password copied. Paste them somewhere safe.' };
    },
    localRun,
    liveMount,
    backupSchedule,
    localCapabilities,
    vault: { vault: createVault({ file: join(app.getPath('userData'), 'vault.json'), safeStorage }), dataDir: app.getPath('userData'), shell },
    signInWindow,
  });
  registerRecords(folders);
  ipcMain.on('window', (e, what) => {
    const w = BrowserWindow.fromWebContents(e.sender);
    if (!w) return;
    if (what === 'minimize') w.minimize();
    if (what === 'maximize') (w.isMaximized() ? w.unmaximize() : w.maximize());
    if (what === 'close') w.close();
  });
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
}

if (step) runSetupStep(step, { app, shell });
else {
  app.whenReady().then(start).then(() => checkGitLinux().catch(() => {}));
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
