// The requests the app page may make of the main process. Every one checks that it comes from the
// app's own page.
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { existsSync, readdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { LOCAL } from './hosts.mjs';
import { VOLUME } from './docker-host.mjs';
import { registerVault } from './vault.mjs';
import { scheduleFetch } from './schedule-fetch.mjs';

export function registerHandlers({ hosts, dockerHost, localRun, localCapabilities, signInWindow, setup, copySignIn, editors, pathInfo, vault, machines, openCopy, liveMount, backupSchedule }) {
  const handle = (channel, fn) => ipcMain.handle(channel, (event, ...args) => {
    if (!event.senderFrame?.url.startsWith('app://ui/')) throw new Error('Refused.');
    return fn(event, ...args);
  });
  const windowOf = (event) => BrowserWindow.fromWebContents(event.sender);

  handle('bridge:capabilities', () => (hosts.activeHost() ? hosts.capabilities() : localCapabilities()));
  handle('bridge:run', (_e, op) => (hosts.activeHost() ? hosts.run(op) : localRun(op)));

  if (machines) handle('machines:run', (_e, request) => machines(request));
  if (vault) registerVault(handle, vault);
  handle('accessibility:screen-reader', () => app.accessibilitySupportEnabled);
  handle('schedule:fetch', (_e, request) => scheduleFetch(request ?? {}));

  handle('hosts:list', () => hosts.list());
  handle('hosts:add', (_e, host) => hosts.add(host));
  handle('hosts:remove', (_e, id) => hosts.remove(id));
  handle('hosts:edit', (_e, id, change) => hosts.edit(id, change));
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

  handle('editor:list', () => editors.list());
  handle('editor:choose', (_e, id) => editors.choose(id));
  handle('editor:add', async (event, args) => {
    // The program is picked in a dialog the main process opens, so the page cannot name one.
    const r = await dialog.showOpenDialog(windowOf(event), { title: 'Choose your editor program', properties: ['openFile'] });
    return r.canceled ? { ok: false, message: '' } : editors.add(r.filePaths[0], args || undefined);
  });
  // A working copy on another host is copied to this computer first, as File Explorer does.
  handle('editor:open', async (event, target) => {
    const { path, line } = target ?? {};
    if (!hosts.activeHost()) return editors.open({ path, line });
    if (!editors.list().editors.length) return { ok: false, message: 'No code editor was found on this computer. Install Visual Studio Code, or add your editor in Settings.' };
    const found = await openCopy.locate(path, (text) => { if (!event.sender.isDestroyed()) event.sender.send('folders:progress', text); });
    if (!found.ok) return { ok: false, older: found.older, message: found.error };
    const r = await editors.open({ path: found.path, line }, found.root);
    return r.ok ? { ...r, message: `${r.message} This is a copy in Documents\\Material Radicle. Changes there do not reach the host by themselves.` } : r;
  });
  // Opens a working copy in File Explorer; one on another host is copied to this computer first.
  handle('hosts:run-on', (_e, id, op) => hosts.runOn(id, op));
  if (backupSchedule) {
    handle('backups:schedule', () => backupSchedule.status());
    handle('backups:set', (_e, v) => backupSchedule.set(v ?? {}));
    handle('backups:now', () => backupSchedule.tick({ force: true }));
    handle('backups:pick-folder', async (event) => {
      const r = await dialog.showOpenDialog(windowOf(event), { title: 'Choose where to keep backups', properties: ['openDirectory', 'createDirectory'] });
      return r.canceled ? null : r.filePaths[0];
    });
  }
  if (liveMount) {
    handle('live:status', () => ({ ...liveMount.status(), free: liveMount.free() }));
    handle('live:mount', (_e, letter) => liveMount.mount(String(letter ?? '')));
    handle('live:unmount', () => liveMount.unmount());
  }
  if (openCopy) handle('folders:open-copy', (event, name) => openCopy(name, (line) => { if (!event.sender.isDestroyed()) event.sender.send('folders:progress', line); }));
  handle('editor:export', (_e, file) => editors.openExport(file ?? {}));
  handle('paths:info', (_e, path) => pathInfo(path));
  handle('paths:browse', async (event, kind) => {
    const r = await dialog.showOpenDialog(windowOf(event), { properties: [kind === 'folder' ? 'openDirectory' : 'openFile'] });
    return r.canceled ? { exists: false } : pathInfo(r.filePaths[0]);
  });

  // New hosts are made with the separate Material Radicle Deploy app. Opens it when it is installed,
  // otherwise its download page.
  handle('deploy:open', async () => {
    const folder = join(process.env.LOCALAPPDATA ?? '', 'MaterialRadicleDeploy');
    const exe = existsSync(folder) ? readdirSync(folder).find((f) => f.toLowerCase().endsWith('.exe') && f.toLowerCase() !== 'update.exe') : undefined;
    if (process.platform === 'win32' && exe) {
      const error = await shell.openPath(join(folder, exe));
      if (!error) return { ok: true, message: 'Material Radicle Deploy is opening.' };
    }
    // On Linux the .deb and .rpm put the app in /opt and a command in /usr/bin.
    if (process.platform === 'linux') {
      const found = ['/usr/bin/material-radicle-deploy', '/opt/Material Radicle Deploy/material-radicle-deploy'].find((f) => existsSync(f));
      if (found) {
        const child = spawn(found, [], { detached: true, stdio: 'ignore' });
        child.on('error', () => {});
        child.unref();
        return { ok: true, message: 'Material Radicle Deploy is opening.' };
      }
    }
    await shell.openExternal('https://github.com/Ding-Ding-Projects/material-radicle/releases');
    return { ok: true, message: process.platform === 'linux'
      ? 'Material Radicle Deploy is not installed here, so its download page opened. Pick the Material-Radicle-Deploy Linux .deb, .rpm, AppImage or tar.gz file.'
      : 'Material Radicle Deploy is not installed here, so its download page opened. Pick the Material-Radicle-Deploy Setup or portable file.' };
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
