// Material Radicle Deploy: window, engine and the validated bridge.
import { app, BrowserWindow, ipcMain, shell, protocol, net, clipboard, dialog, safeStorage, Menu, Notification } from 'electron';
import { spawn } from 'node:child_process';
import { join, dirname, basename, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import { targets } from './targets/index.mjs';
import { closeTunnels } from './targets/aws-appliance/ssh.mjs';
import { createEngine } from './core/engine.mjs';
import { startAutoUpdate } from './core/auto-update.mjs';
import { createRegistry } from './core/registry.mjs';
import { createSettings } from './core/settings.mjs';
import { createSecrets } from './core/secrets.mjs';
import { createSource } from './core/source.mjs';
import { installCommand, uninstallCommand } from './core/userpath.mjs';
import { createHandlers } from './ipc.mjs';
import { appVersion } from './core/version.mjs';
import { textOf } from './core/text.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const uiDir = resolve(here, '..', 'app-ui');
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' blob:; worker-src 'self' blob:; connect-src 'self' https://codex-reset.com; base-uri 'none'; form-action 'none'";

// Squirrel.Windows runs the app with these flags during install, update and uninstall.
function handleSquirrel() {
  const flag = process.argv.find((a) => a.startsWith('--squirrel-'));
  if (!flag || flag === '--squirrel-firstrun') return false;
  const root = resolve(dirname(process.execPath), '..');
  const exe = basename(process.execPath);
  const shortcut = (option) => spawn(join(root, 'Update.exe'), [option, exe], { detached: true });
  try {
    if (flag === '--squirrel-install' || flag === '--squirrel-updated') { shortcut('--createShortcut'); installCommand(root, exe); }
    if (flag === '--squirrel-uninstall') { shortcut('--removeShortcut'); uninstallCommand(root); }
  } catch (error) {
    console.error(error.message);
  }
  setTimeout(() => app.quit(), 1000);
  return true;
}

// Everything that does not need the window; the capture script uses this with fake tools.
export function createApp({ dataDir, sourceDir, overrides = {}, emit, pick, chrome, openExternal = (url) => shell.openExternal(url) }) {
  const settings = createSettings(join(dataDir, 'settings.json'), {
    downloads: overrides.downloads ?? app.getPath('downloads'),
    language: /^zh-(hk|tw|mo|hant)/i.test(app.getLocale()) ? 'zh-HK' : 'en',
  });
  const source = createSource(sourceDir);
  const base = {
    dataDir,
    settings,
    source,
    registry: createRegistry(join(dataDir, 'instances.json')),
    secrets: createSecrets(join(dataDir, 'secrets.json'), safeStorage),
    openApp: async (path) => { spawn(path, [], { detached: true, stdio: 'ignore' }).unref(); },
    ...overrides,
  };
  const engine = createEngine({ targets, base, emit });
  // Deployed hosts update themselves at a quiet moment; Settings has the switch.
  startAutoUpdate({ engine, enabled: () => settings.get().autoUpdateHosts !== false, log: (line) => emit?.({ type: 'auto-update', line }) });
  const handlers = createHandlers({
    engine,
    settings,
    source,
    info: { version: appVersion() },
    shell: {
      openExternal,
      chrome,
      copy: (value) => clipboard.writeText(value),
      pick,
    },
  });
  for (const [name, handler] of Object.entries(handlers)) {
    ipcMain.handle(`deployer:${name}`, (event, ...args) => {
      if (!event.senderFrame?.url.startsWith('app://ui/')) throw new Error('Refused.');
      return handler(...args);
    });
  }
  return { engine, settings };
}

export function serveUi() {
  protocol.handle('app', async (request) => {
    let file = resolve(uiDir, `.${decodeURIComponent(new URL(request.url).pathname)}`);
    if (!file.startsWith(uiDir + sep) || !existsSync(file)) file = join(uiDir, 'index.html');
    const response = await net.fetch(pathToFileURL(file).toString());
    const headers = new Headers(response.headers);
    headers.set('content-security-policy', CSP);
    return new Response(response.body, { status: response.status, headers });
  });
}

export function registerScheme() {
  protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
}

export function windowOptions() {
  return {
    width: 1180, height: 800, minWidth: 450, minHeight: 320, backgroundColor: '#eef8f5', show: false, title: 'Material Radicle Deploy', autoHideMenuBar: true,
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#1f1f1f', height: 46 },
    webPreferences: { preload: join(here, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  };
}

function start() {
  if (handleSquirrel()) return;
  if (!app.requestSingleInstanceLock()) return app.quit();
  registerScheme();
  let win;
  let running = new Set();
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    serveUi();
    const sourceDir = app.isPackaged ? join(process.resourcesPath, 'source') : join(here, '..', 'resources');
    const { settings } = createApp({
      dataDir: app.getPath('userData'),
      sourceDir,
      emit: (event) => {
        if (event.job !== 'plan') {
          if (['result', 'failure', 'cancelled'].includes(event.type)) running.delete(event.jobId);
          else running.add(event.jobId);
        }
        if (!win || win.isDestroyed()) return;
        win.webContents.send('deployer:event', event);
        if (event.job === 'deploy' && ['result', 'failure'].includes(event.type) && !win.isFocused() && Notification.isSupported()) {
          const lang = settings.get().language;
          const body = event.type === 'result' ? event.result.url ?? '' : textOf(event.failure.message, lang);
          new Notification({ title: event.type === 'result' ? textOf({ en: 'Deployment ready', 'zh-HK': '部署完成' }, lang) : textOf({ en: 'Deployment failed', 'zh-HK': '部署失敗' }, lang), body, silent: true }).show();
        }
      },
      chrome: (colors) => { if (win && !win.isDestroyed() && process.platform !== 'darwin') win.setTitleBarOverlay({ ...colors, height: 43 }); },
      pick: async (kind) => {
        const chosen = await dialog.showOpenDialog(win, { properties: [kind === 'folder' ? 'openDirectory' : 'openFile'] });
        return chosen.canceled ? null : chosen.filePaths[0];
      },
    });
    win = new BrowserWindow(windowOptions());
    win.once('ready-to-show', () => win.show());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event, url) => { if (!url.startsWith('app://ui/')) event.preventDefault(); });
    win.on('close', (event) => {
      if (!running.size) return;
      const choice = dialog.showMessageBoxSync(win, { type: 'warning', buttons: ['Keep running', 'Quit anyway'], defaultId: 0, cancelId: 0, message: 'A task is still running.', detail: 'Quitting now can leave a half made instance. You can remove it from Instances next time.' });
      if (choice === 0) event.preventDefault();
    });
    win.loadURL('app://ui/index.html');
  });
  // SSH tunnels to AWS servers must not outlive the app.
  app.on('will-quit', closeTunnels);
  app.on('window-all-closed', () => app.quit());
}

if (!process.env.MRD_CAPTURE) start();
