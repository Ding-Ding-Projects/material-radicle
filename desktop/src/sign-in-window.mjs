// The sign-in window. Passwords are typed here, in a page that holds nothing else, and go
// straight to the main process. The app's own page never sees them.
import { BrowserWindow, ipcMain } from 'electron';
import { join } from 'node:path';

let open = false; // the window's message channels can serve only one window

const HEX = /^#[0-9a-f]{6}$/i;
/** The look the app's own window has now, so this one matches it: plain or glass, light or dark, and the accent. */
export async function lookOf(parent) {
  const seen = await parent?.webContents.executeJavaScript(`(() => { const r = document.documentElement, c = getComputedStyle(r); const v = (n) => c.getPropertyValue('--md-sys-color-' + n).trim();
    return { plain: r.dataset.look === 'plain', dark: r.dataset.dark === 'true', solid: r.dataset.glass === 'solid', still: r.dataset.motion === 'reduced', primary: v('primary'), onPrimary: v('on-primary') }; })()`).catch(() => null);
  if (!seen) return { plain: false };
  const colour = (v) => (typeof v === 'string' && HEX.test(v) ? v : undefined);
  return { plain: seen.plain === true, dark: seen.dark === true, solid: seen.solid === true, still: seen.still === true, primary: colour(seen.primary), onPrimary: colour(seen.onPrimary) };
}

/** Opens the window and resolves with the outcome. `submit` returns { ok, error }. */
export function openSignInWindow(parent, preload, config, submit) {
  if (open) return Promise.resolve({ ok: false, error: 'The sign-in window is already open.' });
  open = true;
  return new Promise((done) => {
    const win = new BrowserWindow({
      parent, modal: true, width: 440, height: 700, minWidth: 360, minHeight: 480, show: false,
      title: 'Sign in', autoHideMenuBar: true, minimizable: false, maximizable: false,
      webPreferences: { preload: join(preload), contextIsolation: true, sandbox: true, nodeIntegration: false },
    });
    const contents = win.webContents;
    let outcome = { ok: false, error: 'Cancelled.' };
    let working = false;
    const own = (event) => event.sender === contents;
    const look = lookOf(parent);
    const onConfig = async (event) => (own(event) ? { ...config, look: await look } : null);
    const onSubmit = async (event, values) => {
      if (!own(event) || working) return { ok: false, error: 'Please wait.' };
      working = true;
      const r = await submit(values ?? {}).catch((error) => ({ ok: false, error: error.message }));
      working = false;
      if (r.ok) { outcome = r; setImmediate(() => win.close()); }
      return r;
    };
    const onCancel = (event) => { if (own(event)) win.close(); };
    ipcMain.handle('prompt:config', onConfig);
    ipcMain.handle('prompt:submit', onSubmit);
    ipcMain.on('prompt:cancel', onCancel);
    contents.on('will-navigate', (event) => event.preventDefault());
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.once('ready-to-show', () => win.show());
    win.once('closed', () => {
      open = false;
      ipcMain.removeHandler('prompt:config');
      ipcMain.removeHandler('prompt:submit');
      ipcMain.removeListener('prompt:cancel', onCancel);
      done(outcome);
    });
    win.loadURL('app://prompt/index.html');
  });
}
