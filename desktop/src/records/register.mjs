// Wires updates, data folders, history and the problem log to the app page.
import { BrowserWindow, app, dialog, ipcMain, session } from 'electron';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { run } from './run.mjs';
import { createUpdater } from './updates.mjs';
import { createHistoryGit } from './history-git.mjs';
import { createProblemLog } from './problem-log.mjs';
import { createDataFolders } from './data-folder.mjs';

/** Call before the app is ready: it decides where the profile lives. */
export function setUpDataFolders() {
  const profile = app.getPath('userData');
  const folders = createDataFolders({
    pointer: join(app.getPath('appData'), 'material-radicle-data-folder.json'),
    defaults: { profile, saves: app.getPath('downloads') },
    forbidden: [process.env.SystemRoot, process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'MaterialRadicle')],
  });
  const active = folders.start();
  if (active !== profile) app.setPath('userData', active);
  return folders;
}

export function registerRecords(folders) {
  const profile = app.getPath('userData');
  const handle = (channel, fn) => ipcMain.handle(channel, (event, ...args) => {
    if (!event.senderFrame?.url.startsWith('app://ui/')) throw new Error('Refused.');
    return fn(event, ...args);
  });
  const updater = createUpdater({ version: app.getVersion(), execPath: process.execPath, stagingDir: join(profile, 'updates'), spawnFn: spawn, quit: () => app.quit() });
  handle('updates:status', () => updater.status());
  handle('updates:download', (_e, tag) => updater.download(tag));
  handle('updates:cancel', () => updater.cancel());
  handle('updates:restart', () => updater.restart());

  const saveHistory = createHistoryGit({ dir: profile, run });
  handle('records:history', (_e, entries) => saveHistory(entries));

  const problems = createProblemLog({ file: join(profile, 'problem-log.json'), gh: (args, input) => run('gh', args, input), spawnGh: (args) => spawn('gh', args, { windowsHide: true, env: { ...process.env, NO_COLOR: '1' } }) });
  handle('problems:status', () => problems.status());
  handle('problems:sign-in', () => problems.signIn());
  handle('problems:cancel-sign-in', () => problems.cancelSignIn());
  handle('problems:set-repo', (_e, name, create) => problems.setRepo(name, create === true));
  handle('problems:set-enabled', (_e, on) => problems.setEnabled(on === true));
  handle('problems:add', (_e, items) => problems.add(items));
  handle('problems:send', () => problems.send());
  handle('problems:clear', () => problems.clear());
  setInterval(() => { void problems.send(); }, 3_600_000).unref?.();

  // Only a folder the person picked in the system dialog can become a data folder.
  const picked = new Set();
  handle('data:get', () => folders.get());
  handle('data:choose', async (event, kind) => {
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), { properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return {};
    const path = r.filePaths[0];
    const why = kind === 'profile' ? folders.check(path) : '';
    if (why) return { error: why };
    picked.add(path);
    return { path };
  });
  handle('data:apply', (_e, kind, path, mode) => (path === null || picked.has(path) ? folders.apply(kind, path, mode) : { ok: false, error: 'Choose the folder first.' }));
  handle('data:restart', () => { app.relaunch(); app.quit(); });
  session.defaultSession.on('will-download', (_e, item) => item.setSaveDialogOptions({ defaultPath: join(folders.get().saves, item.getFilename()) }));
}
