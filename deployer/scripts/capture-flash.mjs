// Draws the USB drive and Raspberry Pi screens off screen, at 1440 and 360 wide, with made up
// drives, releases and writer. No window is shown, no disk is opened and nothing is downloaded.
//   MRD_OUT=<folder> npx electron scripts/capture-flash.mjs
import { app, BrowserWindow } from 'electron';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fakeDrives, fakeReleases, disk, sampleDisks } from '../test/fakes-flash.mjs';
import { sleep } from '../src/core/errors.mjs';

process.env.MRD_CAPTURE = '1';
const { createApp, serveUi, registerScheme, windowOptions } = await import('../src/main.mjs');

const out = process.env.MRD_OUT ?? join(tmpdir(), 'material-radicle-deploy-flash-captures');
process.on('uncaughtException', (error) => { console.error(error); process.exit(1); });
const data = mkdtempSync(join(tmpdir(), 'mrd-capture-'));
const card = mkdtempSync(join(tmpdir(), 'mrd-card-'));
writeFileSync(join(card, 'config.txt'), '');
app.setPath('userData', data);
app.disableHardwareAcceleration();
registerScheme();
const problems = [];

async function main() {
  mkdirSync(out, { recursive: true });
  serveUi();
  const boot = { letter: 'F', label: 'system-boot', fs: 'FAT32', path: '', size: 5e8, used: 1e8 };
  const list = sampleDisks();
  list[2] = disk({ ...list[2], volumes: [boot] });
  const fake = fakeDrives({ disks: list, delay: 1400 });
  const releases = fakeReleases();
  let answering = false;
  let win;
  createApp({
    dataDir: data,
    sourceDir: fileURLToPath(new URL('../resources', import.meta.url)),
    emit: (event) => win?.webContents.send('deployer:event', event),
    pick: async () => null,
    overrides: {
      run: (tool, args, opts) => (tool === 'arp' || tool === 'powershell.exe' ? fake.run(tool, args, opts) : Promise.reject(Object.assign(new Error(`${tool} is not installed.`), { missing: true }))),
      fetch: async (url, options) => (String(url).includes('/api/v1/node')
        ? (answering ? new Response('{}') : Promise.reject(Object.assign(new TypeError('no'), { cause: { code: 'ECONNREFUSED' } })))
        : releases.fetchImpl(url, options)),
      bootRoot: () => card,
      platform: 'win32',
      downloads: join(data, 'downloads'),
    },
  });
  const options = windowOptions();
  win = new BrowserWindow({ ...options, minWidth: 0, minHeight: 0, width: 1440, height: 900, useContentSize: true, enableLargerThanScreen: true, webPreferences: { ...options.webPreferences, offscreen: true } });
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 2) problems.push(message); });
  const js = (code) => win.webContents.executeJavaScript(code).catch((error) => { throw new Error(`${error.message}\nwhile running: ${code}`); });
  const wait = (ms = 900) => sleep(ms);
  let width = 1440;
  // The whole page: the window grows to the page height for the picture.
  const shot = async (name) => {
    await wait();
    const height = Math.min(2600, Math.max(width < 500 ? 780 : 900, await js('document.documentElement.scrollHeight')));
    const tall = await js(`!document.querySelector('.scrim, .moment')`);
    win.setContentSize(width, tall ? height : width < 500 ? 780 : 900);
    await wait(500);
    const wide = await js('document.documentElement.scrollWidth - document.documentElement.clientWidth');
    if (wide > 1) problems.push(`${name}-${width}: ${wide}px of sideways scrolling`);
    writeFileSync(join(out, `${name}-${width}.png`), (await win.webContents.capturePage()).toPNG());
    win.setContentSize(width, width < 500 ? 780 : 900);
    console.log(`captured ${name}-${width}`);
  };
  const click = (text) => js(`(() => { const b = [...document.querySelectorAll('md-filled-button,md-outlined-button,md-text-button,md-filled-tonal-button')].find((b) => b.textContent.trim() === ${JSON.stringify(text)} && !b.closest('[inert]')); if (!b) return false; b.click(); return true; })()`).then((ok) => { if (!ok) problems.push(`button not found: ${text}`); });
  const nav = (hash) => js(`location.hash = ${JSON.stringify(hash)}`);
  const setUp = (label) => js(`[...document.querySelectorAll('md-filled-button')].find((b) => (b.ariaLabel || b.getAttribute('data-aria-label')) === ${JSON.stringify(label)}).click()`);
  const choose = (n) => js(`[...document.querySelectorAll('.drive')].find((d) => d.textContent.includes('Disk ${n},')).querySelector('input').click()`);
  const type = (selector, text) => js(`(() => { const f = document.querySelector(${JSON.stringify(selector)}); f.value = ${JSON.stringify(text)}; f.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const escape = () => js(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);

  await win.loadURL('app://ui/index.html');
  for (width of [1440, 360]) {
    answering = false;
    win.setContentSize(width, width < 500 ? 780 : 900);
    await nav('#/home');
    win.webContents.reload();
    await wait(2000);
    await js(`document.querySelector('.dim-sum')?.remove(); document.querySelector('.clean')?.remove()`);
    await shot('01-home');
    await setUp('Set up: USB drive');
    await wait(1200);
    await choose(3);
    await wait(1200);
    await shot('02-usb-drive');
    console.log(await js(`document.querySelector('.form')?.innerHTML ?? document.body.innerHTML.slice(0,3000)`)); app.exit(3); return;
    await type('.confirm', 'disk 3');
    await click('Review plan');
    await shot('03-usb-plan');
    await click('Erase disk 3 and write');
    await wait(2500);
    await shot('04-usb-writing');
    await click('Cancel');
    await shot('05-usb-stop-question');
    await click('Keep writing');
    await wait(9000);
    await escape();
    await shot('06-usb-result');
    await nav('#/home');
    await wait(600);
    await setUp('Set up: Raspberry Pi');
    await wait(1200);
    await choose(4);
    await wait(1200);
    await type('.confirm', 'disk 4');
    await shot('07-pi-options');
    await click('Review plan');
    await shot('08-pi-plan');
    await click('Erase disk 4 and write');
    await wait(14000);
    await escape();
    await shot('09-pi-first-boot');
    await nav('#/instances');
    await wait(1500);
    await shot('10-instances');
    await click('Find address');
    await shot('11-find-address');
    answering = true;
    await type('.scrim .after md-outlined-text-field', '192.168.1.57');
    await js(`[...document.querySelectorAll('.scrim .after md-outlined-button')].find((b) => b.textContent.trim() === 'Check')?.click()`);
    await shot('12-found');
    await click('Close');
  }
  width = 1440;
  await js(`window.deployer.settingsSet({ language: 'zh-HK', theme: 'dark' })`);
  for (width of [1440, 360]) {
    win.setContentSize(width, width < 500 ? 780 : 900);
    await nav('#/home');
    win.webContents.reload();
    await wait(2000);
    await js(`document.querySelector('.dim-sum')?.remove(); document.querySelector('.clean')?.remove()`);
    await setUp('開始設定: Raspberry Pi');
    await wait(1200);
    await js(`document.querySelector('.drive input:not([disabled])').click()`);
    await js(`(() => { const s = document.querySelector('.form mr-select'); s.value = 'wifi'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await shot('13-pi-options-zh-dark');
  }
  console.log(problems.length ? `PROBLEMS:\n${problems.join('\n')}` : 'No console errors.');
  app.exit(problems.length ? 1 : 0);
}

app.whenReady().then(main).catch((error) => { console.error(error); app.exit(1); });
// Windows can still hold a cache file here for a moment. Leaving the folder behind is harmless; an
// uncaught error is not, because Electron shows it as a message box on the desktop.
app.on('quit', () => {
  for (const folder of [data, card]) {
    try { rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (error) { console.warn(`Left behind: ${folder} (${error.code})`); }
  }
});
