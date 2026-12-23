// Draws every page off screen, with a fake Docker engine, and saves a PNG of each.
//   npm run captures -w deployer            (writes into the system temp folder)
//   MRD_OUT=<folder> npm run captures -w deployer
// No window is shown and no real tool or host is touched.
import { app, BrowserWindow } from 'electron';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fakeDocker, fakeFetch } from '../test/fakes.mjs';
import { sleep } from '../src/core/errors.mjs';

process.env.MRD_CAPTURE = '1';
const { createApp, serveUi, registerScheme, windowOptions } = await import('../src/main.mjs');

const out = process.env.MRD_OUT ?? join(tmpdir(), 'material-radicle-deploy-captures');
process.on('uncaughtException', (error) => { console.error(error); process.exit(1); });
const data = mkdtempSync(join(tmpdir(), 'mrd-capture-'));
app.setPath('userData', data);
app.disableHardwareAcceleration();
registerScheme();
const problems = [];

async function main() {
  mkdirSync(out, { recursive: true });
  serveUi();
  let failPull = false;
  const good = fakeDocker({ delay: 1500 });
  const bad = fakeDocker({ failPull: true });
  let win;
  createApp({
    dataDir: data,
    sourceDir: fileURLToPath(new URL('../resources', import.meta.url)),
    emit: (event) => win?.webContents.send('deployer:event', event),
    pick: async () => null,
    overrides: {
      run: (tool, args, opts) => (failPull ? bad : good).run(tool, args, opts),
      fetch: fakeFetch(),
      probe: async () => true,
      lan: () => [{ address: '192.168.1.10', name: 'Ethernet', public: false }],
      downloads: join(data, 'downloads'),
    },
  });
  win = new BrowserWindow({ ...windowOptions(), width: 900, height: 640, useContentSize: true, webPreferences: { ...windowOptions().webPreferences, offscreen: true } });
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 2) problems.push(message); });
  const js = (code) => win.webContents.executeJavaScript(code);
  const wait = (ms = 700) => sleep(ms);
  const shot = async (name) => { await wait(); writeFileSync(join(out, `${name}.png`), (await win.webContents.capturePage()).toPNG()); console.log(`captured ${name}`); };
  const click = (text, nth = 0) => js(`(() => { const all = [...document.querySelectorAll('md-filled-button,md-outlined-button,md-text-button,md-filled-tonal-button')].filter((b) => b.textContent.trim() === ${JSON.stringify(text)} && !b.closest('[inert]')); if (!all[${nth}]) return false; all[${nth}].click(); return true; })()`).then((ok) => { if (!ok) problems.push(`button not found: ${text}`); });
  const nav = (hash) => js(`location.hash = ${JSON.stringify(hash)}`);
  const escape = () => js(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);

  await win.loadURL('app://ui/index.html');
  await wait(1500);
  await shot('01-home');
  await click('Set up');
  await shot('02-options');
  await click('Review plan');
  await shot('03-review');
  await click('Deploy');
  await wait(100);
  await shot('04-progress');
  await wait(2500);
  await shot('05-success-moment');
  await escape();
  await shot('06-result');
  await nav('#/instances');
  await wait(800);
  await shot('07-instances');
  await click('Logs');
  await shot('08-logs');
  await click('Close');
  await click('Remove');
  await shot('09-remove');
  await click('Cancel');
  await nav('#/settings');
  await shot('10-settings');
  await nav('#/source');
  await click('Check the included source');
  await shot('11-source');
  failPull = true;
  await nav('#/home');
  await wait();
  await click('Set up');
  await wait(300);
  await click('Review plan');
  await wait(300);
  await click('Deploy');
  await wait(1200);
  await shot('12-failure-moment');
  await click('Dismiss');
  await shot('13-failure-result');
  failPull = false;
  // 200% scale: the same window shows half as many CSS pixels.
  win.webContents.setZoomFactor(2);
  await nav('#/home');
  await shot('14-home-200');
  await nav('#/instances');
  await shot('15-instances-200');
  win.webContents.setZoomFactor(1);
  await js(`window.deployer.settingsSet({ language: 'zh-HK', theme: 'dark', motion: 'reduced' })`);
  await nav('#/home');
  win.webContents.reload();
  await wait(2500);
  await shot('16-home-zh-dark');
  await click('開始設定');
  await shot('17-options-zh-dark');
  await nav('#/instances');
  await shot('18-instances-zh-dark');
  console.log(problems.length ? `PROBLEMS:\n${problems.join('\n')}` : 'No console errors.');
  console.log(`Saved to ${out}`);
  app.exit(problems.length ? 1 : 0);
}

app.whenReady().then(main).catch((error) => { console.error(error); app.exit(1); });
// Windows can still hold a cache file here for a moment. Leaving the folder behind is harmless; an
// uncaught error is not, because Electron shows it as a message box on the desktop.
app.on('quit', () => {
  for (const folder of [data]) {
    try { rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (error) { console.warn(`Left behind: ${folder} (${error.code})`); }
  }
});
