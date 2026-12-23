// Material Radicle desktop: a frameless Material 3 window around the web app. Actions run either on
// this computer (allow-listed Git and `rad` commands) or on a signed-in Material Radicle host.
import { app, BrowserWindow, ipcMain, shell, protocol, net, session } from 'electron';
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import { localCapabilities } from './capabilities.mjs';
import { POLICIES, resolveInside } from './app-protocol.mjs';
import { createHosts } from './hosts.mjs';
import { createDockerHost } from './docker-host.mjs';
import { registerHandlers } from './ipc.mjs';
import { createEditors } from './editors.mjs';
import { pathInfo } from './paths.mjs';
import { openSignInWindow } from './sign-in-window.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const roots = { ui: join(here, '..', 'app-ui'), prompt: join(here, 'prompt') };
const serverDir = app.isPackaged ? join(process.resourcesPath, 'server') : join(here, '..', '..', 'server', 'src');
const actionsPath = join(serverDir, 'actions.mjs');

// Squirrel.Windows runs the app with these flags during install, update and uninstall.
const squirrel = process.argv.find((a) => a.startsWith('--squirrel-'));
if (squirrel) {
  const update = join(dirname(process.execPath), '..', 'Update.exe');
  const exe = process.execPath.split(/[\\/]/).pop();
  const run = (args) => spawn(update, args, { detached: true });
  if (squirrel === '--squirrel-install' || squirrel === '--squirrel-updated') run(['--createShortcut', exe]);
  if (squirrel === '--squirrel-uninstall') run(['--removeShortcut', exe]);
  setTimeout(() => app.quit(), 1000);
}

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

app.whenReady().then(async () => {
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
  const { runAction } = await import(pathToFileURL(actionsPath).toString());
  const { WORKSPACE, isInside } = await import(pathToFileURL(join(serverDir, 'git-safe.mjs')).toString());
  registerHandlers({
    editors: createEditors({ file: join(app.getPath('userData'), 'editors.json'), exportDir: join(app.getPath('userData'), 'exports'), workspace: WORKSPACE, isInside }),
    pathInfo: (path) => pathInfo(path, { workspace: WORKSPACE, isInside }),
    hosts: await createHosts({ file: join(app.getPath('userData'), 'hosts.json') }),
    dockerHost: createDockerHost(),
    localRun: (op) => runAction(op, (args) => rad(args)),
    localCapabilities,
    signInWindow: (parent, config, submit) => openSignInWindow(parent, join(here, 'preload-prompt.cjs'), config, submit),
  });
  ipcMain.on('window', (e, what) => {
    const w = BrowserWindow.fromWebContents(e.sender);
    if (!w) return;
    if (what === 'minimize') w.minimize();
    if (what === 'maximize') (w.isMaximized() ? w.unmaximize() : w.maximize());
    if (what === 'close') w.close();
  });
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
