// The requests the app page may make of the main process. Every one checks that it comes from the
// app's own page.
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { LOCAL } from './hosts.mjs';
import { VOLUME } from './docker-host.mjs';
import { registerVault } from './vault.mjs';
import { scheduleFetch } from './schedule-fetch.mjs';

export function registerHandlers({ hosts, dockerHost, localRun, localCapabilities, signInWindow, setup, copySignIn, vault }) {
  const handle = (channel, fn) => ipcMain.handle(channel, (event, ...args) => {
    if (!event.senderFrame?.url.startsWith('app://ui/')) throw new Error('Refused.');
    return fn(event, ...args);
  });
  const windowOf = (event) => BrowserWindow.fromWebContents(event.sender);

  handle('bridge:capabilities', () => (hosts.activeHost() ? hosts.capabilities() : localCapabilities()));
  handle('bridge:run', (_e, op) => (hosts.activeHost() ? hosts.run(op) : localRun(op)));

  if (vault) registerVault(handle, vault);
  handle('accessibility:screen-reader', () => app.accessibilitySupportEnabled);
  handle('schedule:fetch', (_e, request) => scheduleFetch(request ?? {}));

  handle('hosts:list', () => hosts.list());
  handle('hosts:add', (_e, host) => hosts.add(host));
  handle('hosts:remove', (_e, id) => hosts.remove(id));
  handle('hosts:select', (_e, id) => hosts.select(id ?? LOCAL));
  handle('hosts:test', (_e, id) => hosts.test(id));
  handle('hosts:sign-in', async (event, id) => {
    const what = await hosts.prepareSignIn(id);
    if (!what.ok) return what;
    return signInWindow(windowOf(event), what, (values) => hosts.signIn(id, values));
  });
  handle('hosts:change-password', async (event, id) => {
    const what = await hosts.prepareSignIn(id);
    if (!what.ok) return what;
    return signInWindow(windowOf(event), { ...what, mode: 'password' }, (values) => hosts.changePassword(id, values));
  });
  handle('hosts:sign-out', (_e, id) => hosts.signOut(id));
  handle('hosts:set-require-sign-in', (_e, id, on) => hosts.setRequireSignIn(id, on));
  handle('hosts:copy-sign-in', (_e, id) => copySignIn(id));
  handle('setup:run', (event) => setup.run((line) => { if (!event.sender.isDestroyed()) event.sender.send('setup:progress', line); }));
  handle('hosts:api', (_e, path) => hosts.api(path));

  // New hosts are made with the separate Material Radicle Deploy app. Opens it when it is installed,
  // otherwise its download page.
  handle('deploy:open', async () => {
    const folder = join(process.env.LOCALAPPDATA ?? '', 'MaterialRadicleDeploy');
    const exe = existsSync(folder) ? readdirSync(folder).find((f) => f.toLowerCase().endsWith('.exe') && f.toLowerCase() !== 'update.exe') : undefined;
    if (process.platform === 'win32' && exe) {
      const error = await shell.openPath(join(folder, exe));
      if (!error) return { ok: true, message: 'Material Radicle Deploy is opening.' };
    }
    await shell.openExternal('https://github.com/Ding-Ding-Projects/material-radicle/releases');
    return { ok: true, message: 'Material Radicle Deploy is not installed here, so its download page opened. Pick the Material-Radicle-Deploy Setup or portable file.' };
  });
  handle('docker:status', () => dockerHost.status());
  handle('docker:start', async (event, options) => {
    const r = await dockerHost.start(options ?? {}, (line) => { if (!event.sender.isDestroyed()) event.sender.send('docker:progress', line); });
    if (!r.ok) return r;
    await hosts.remember('This computer (Docker)', r.url);
    return { ok: true, message: 'The host is running. It is in your list of hosts: sign in to create its owner account.' };
  });
  handle('docker:stop', () => dockerHost.stop());
  handle('docker:remove', () => dockerHost.remove());
  handle('docker:delete-data', async (event) => {
    // Asked by the main process itself, so the page cannot skip the question.
    const { response } = await dialog.showMessageBox(windowOf(event), {
      type: 'warning', buttons: ['Cancel', 'Delete the data'], defaultId: 0, cancelId: 0,
      message: 'Delete the local host data?',
      detail: `The Docker volume ${VOLUME} holds this host's Radicle identity and key, its repositories, working copies and owner account. It cannot be recovered.`,
    });
    return dockerHost.deleteData(response === 1);
  });
}
