// Material Radicle desktop: a frameless Material 3 window around the web app, with a bridge that
// runs allow-listed `rad` commands when the Radicle command line tool is installed.
import { app, BrowserWindow, ipcMain, shell, protocol, net } from 'electron';
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';

const here = dirname(fileURLToPath(import.meta.url));
const uiDir = join(here, '..', 'app-ui');
const serverDir = app.isPackaged ? join(process.resourcesPath, 'server') : join(here, '..', '..', 'server', 'src');
const bridgePath = join(serverDir, 'bridge.mjs');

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
  win.loadURL('app://ui/index.html');
  return win;
}

app.whenReady().then(async () => {
  protocol.handle('app', (req) => {
    const u = new URL(req.url);
    const file = join(uiDir, decodeURIComponent(u.pathname));
    if (!file.startsWith(uiDir) || !existsSync(file)) return net.fetch(pathToFileURL(join(uiDir, 'index.html')).toString());
    return net.fetch(pathToFileURL(file).toString());
  });
  const { buildArgs } = await import(pathToFileURL(bridgePath).toString());
  ipcMain.handle('bridge:available', async () => (await rad(['--version'], 10_000)).ok);
  const { runGit } = await import(pathToFileURL(join(serverDir, 'git.mjs')).toString());
  ipcMain.handle('bridge:run', async (_e, op) => {
    if (typeof op?.op === 'string' && (op.op.startsWith('git-') || op.op.startsWith('lfs-'))) return runGit(op);
    const args = buildArgs(op);
    if (!args) return { ok: false, output: '', error: 'That action is not allowed.' };
    return rad(args);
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
