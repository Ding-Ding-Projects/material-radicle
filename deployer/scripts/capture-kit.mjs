// What the AWS and drive capture scripts share: an off screen window over the real main process, and
// the few moves they need. No window is shown and nothing throws while cleaning up.
import { app, BrowserWindow } from 'electron';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sleep } from '../src/core/errors.mjs';

process.env.MRD_CAPTURE = '1';
const { createApp, serveUi, registerScheme, windowOptions } = await import('../src/main.mjs');

export const source = fileURLToPath(new URL('../resources', import.meta.url));

export function capture(name, run) {
  const out = process.env.MRD_OUT ?? join(tmpdir(), `material-radicle-deploy-${name}-captures`);
  process.on('uncaughtException', (error) => { console.error(error); process.exit(1); });
  const folders = [mkdtempSync(join(tmpdir(), 'mrd-capture-'))];
  const [data] = folders;
  app.setPath('userData', data);
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('force-device-scale-factor', '1');
  registerScheme();
  const problems = [];

  async function open(width) {
    const height = width < 500 ? 780 : 900;
    const options = windowOptions();
    const win = new BrowserWindow({ ...options, width, height, minWidth: 0, minHeight: 0, useContentSize: true, enableLargerThanScreen: true, webPreferences: { ...options.webPreferences, offscreen: true } });
    win.setContentSize(width, height);
    win.webContents.on('console-message', (_e, level, message) => { if (level >= 2) problems.push(message); });
    const js = (code) => win.webContents.executeJavaScript(code).catch((error) => { throw new Error(`${error.message} in ${code.slice(0, 200)}`); });
    const wait = (ms = 700) => sleep(ms);
    const click = async (text) => {
      const ok = await js(`(() => {
        const words = (el) => { const copy = el.cloneNode(true); copy.querySelectorAll('.ms').forEach((i) => i.remove()); return copy.textContent.trim(); };
        const hit = [...document.querySelectorAll('button')].find((b) => !b.closest('[inert]') && !b.disabled && words(b) === ${JSON.stringify(text)});
        if (hit) hit.click();
        return !!hit;
      })()`);
      if (!ok) problems.push(`${width}: button not found: ${text}`);
      await wait(500);
    };
    // The window grows until nothing is left to scroll, so the whole screen is in the picture.
    const shot = async (label) => {
      await wait();
      const extra = await js(`document.querySelector('.scrim, .moment') ? 0 : Math.max(0, ...[...document.querySelectorAll('main, .scroll, .side')].map((e) => e.scrollHeight - e.clientHeight))`);
      win.setContentSize(width, Math.min(height + extra, 2800));
      await wait(400);
      const wide = await js('[...document.querySelectorAll("html, main, .scroll, .side, .dialog")].some((e) => e.scrollWidth > e.clientWidth + 1)');
      if (wide) problems.push(`${label} at ${width}: something scrolls sideways`);
      writeFileSync(join(out, `${label}-${width}.png`), (await win.webContents.capturePage()).toPNG());
      win.setContentSize(width, height);
      console.log(`captured ${label}-${width}`);
    };
    const nav = async (hash) => { await js(`location.hash = ${JSON.stringify(hash)}`); await wait(); };
    const escape = () => js(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
    // Picks a target on the first screen and goes to its options.
    const start = async (title, button) => {
      await nav('#/home');
      const ok = await js(`(() => { const row = [...document.querySelectorAll('label.target')].find((l) => l.querySelector('.opt-title').textContent.trim() === ${JSON.stringify(title)}); row?.querySelector('input').click(); return !!row; })()`);
      if (!ok) problems.push(`${width}: target not found: ${title}`);
      await wait(300);
      await click(button ?? `Continue with ${title}`);
      await wait(900);
    };
    const settings = async (patch) => { await js(`window.deployer.settingsSet(${JSON.stringify(patch)})`); win.webContents.reload(); await wait(2500); };
    await win.loadURL('app://ui/index.html');
    await wait(800);
    await settings({ dimSum: false, cleanReminder: false, language: 'en', theme: 'system', motion: 'system' });
    return { win, js, wait, click, shot, nav, escape, start, settings };
  }

  app.on('window-all-closed', () => {});
  app.whenReady().then(async () => {
    mkdirSync(out, { recursive: true });
    serveUi();
    await run({ data, folders, problems, open, createApp });
    console.log(problems.length ? `PROBLEMS:\n${problems.join('\n')}` : 'No console errors and nothing scrolls sideways.');
    console.log(`Saved to ${out}`);
    app.exit(problems.length ? 1 : 0);
  }).catch((error) => { console.error(error); app.exit(1); });
  // Windows can still hold a cache file here for a moment. Leaving the folder behind is harmless; an
  // uncaught error is not, because Electron shows it as a message box on the desktop.
  app.on('quit', () => {
    for (const folder of folders) {
      try { rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (error) { console.warn(`Left behind: ${folder} (${error.code})`); }
    }
  });
}
