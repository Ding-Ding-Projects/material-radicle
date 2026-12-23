// Draws the AWS screens off screen against a fake AWS account, at a wide and a narrow size.
//   npm run prepare-app -w deployer && npx electron scripts/capture-aws.mjs   (MRD_OUT=<folder>)
// Nothing is signed in to or created: every tool and address is a stand-in.
import { app, BrowserWindow } from 'electron';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fakeAws, fakeAwsFetch, ACCOUNT } from '../test/fake-aws.mjs';
import { sleep } from '../src/core/errors.mjs';

process.env.MRD_CAPTURE = '1';
process.env.MRD_POLL_MS = '200';
const { createApp, serveUi, registerScheme, windowOptions } = await import('../src/main.mjs');

const out = process.env.MRD_OUT ?? join(tmpdir(), 'material-radicle-deploy-aws-captures');
process.on('uncaughtException', (error) => { console.error(error); process.exit(1); });
const data = mkdtempSync(join(tmpdir(), 'mrd-capture-'));
app.setPath('userData', data);
app.disableHardwareAcceleration();
registerScheme();
const problems = [];

async function main() {
  mkdirSync(out, { recursive: true });
  serveUi();
  const fake = fakeAws({ delay: 1500, kinds: { default: 'login', 'work-sso': 'sso' } });
  const web = fakeAwsFetch();
  globalThis.fetch = web;
  let win;
  createApp({
    dataDir: data,
    sourceDir: fileURLToPath(new URL('../resources', import.meta.url)),
    emit: (event) => win?.webContents.send('deployer:event', event),
    pick: async () => null,
    overrides: { run: fake.run, fetch: web, probe: async () => true, downloads: join(data, 'downloads'), env: { USERNAME: 'owner', ProgramFiles: data, MRD_POLL_MS: '200' } },
  });

  for (const [width, height, size] of [[1440, 900, '1440'], [360, 780, '360']]) {
    win = new BrowserWindow({ ...windowOptions(), width, height, minWidth: 0, minHeight: 0, useContentSize: true, webPreferences: { ...windowOptions().webPreferences, offscreen: true } });
    win.setContentSize(width, height);
    win.webContents.on('console-message', (_e, level, message) => { if (level >= 2) problems.push(message); });
    const js = (code) => win.webContents.executeJavaScript(code).catch((error) => { throw new Error(`${error.message} in ${code.slice(0, 160)}`); });
    const wait = (ms = 700) => sleep(ms);
    const click = async (text) => {
      const ok = await js(`(() => { const b = [...document.querySelectorAll('md-filled-button,md-outlined-button,md-text-button,md-filled-tonal-button')].find((b) => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled); if (b) b.click(); return !!b; })()`);
      if (!ok) problems.push(`${size}: button not found: ${text}`);
      await wait(500);
    };
    // Tall pictures, so the whole page is seen rather than only the first screenful.
    const shot = async (name) => {
      await wait();
      const [full, wide] = await js('[Math.ceil(document.documentElement.scrollHeight), Math.ceil(document.documentElement.scrollWidth)]');
      if (wide > width) problems.push(`${size} ${name}: the page is ${wide} wide`);
      const overlay = await js(`!!document.querySelector('.moment, .scrim')`);
      win.setContentSize(width, overlay ? height : Math.min(Math.max(full, height), 3200));
      await wait(400);
      writeFileSync(join(out, `${name}-${size}.png`), (await win.webContents.capturePage()).toPNG());
      win.setContentSize(width, height);
      console.log(`captured ${name}-${size}`);
    };
    const pick = (value) => js(`(() => { const r = [...document.querySelectorAll('input[name=aws-profile]')].find((i) => i.closest('label').textContent.includes(${JSON.stringify(value)})); r?.click(); return !!r; })()`);
    const choose = (label, value) => js(`(() => { const s = [...document.querySelectorAll('mr-select')].find((e) => e.getAttribute('label') === ${JSON.stringify(label)}); if (!s) return false; s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event('change', { bubbles: true, composed: true })); return true; })()`);
    const nav = (hash) => js(`location.hash = ${JSON.stringify(hash)}`);

    await win.loadURL('app://ui/index.html');
    await wait(1500);
    for (const [id, title] of [['aws-appliance', 'AWS virtual machine'], ['aws-container', 'AWS container']]) {
      await nav('#/home');
      await wait();
      if (!(await js(`(() => { const b = document.querySelector('[aria-label="Set up: ${title}"]'); b?.click(); return !!b; })()`))) console.log(await js('document.body.innerText.slice(0, 1500)'));
      await wait(1000);
      await shot(`${id}-1-sign-in`);
      await pick('default');
      await wait(900);
      await shot(`${id}-2-identity`);
      await click('Use this account');
      if (id === 'aws-container') {
        if (!(await choose('Who can reach it', 'public'))) problems.push(`${size}: access list not found`);
        await wait();
        if (!(await js(`(() => { const c = document.querySelector('form md-checkbox'); c?.click(); return !!c; })()`))) problems.push(`${size}: no public tick box`);
        await click('Find certificates in this region');
      }
      await shot(`${id}-3-options`);
      await click('Review plan');
      await wait(900);
      await shot(`${id}-4-plan`);
      await click('Deploy');
      await wait(400);
      await shot(`${id}-5-question`);
      await click('Create and pay AWS');
      await wait(600);
      await shot(`${id}-6-progress`);
      await wait(2500);
      if (id === 'aws-appliance') {
        await wait(1500);
        await shot(`${id}-7-delete-upload`);
        await click('Delete them');
      }
      await wait(3000);
      await shot(`${id}-8-moment`);
      await js(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
      await shot(`${id}-9-result`);
    }
    await nav('#/instances');
    await wait(1500);
    await shot('instances');
    await click('GitHub workflow');
    await wait(700);
    await shot('workflow');
    await click('Close');
    // Signed out, then in Cantonese and dark.
    await nav('#/settings');
    await wait();
    await js(`window.deployer.settingsSet({ language: 'zh-HK', theme: 'dark', motion: 'reduced' })`);
    await nav('#/home');
    win.webContents.reload();
    await wait(2500);
    fake.state.signedIn = false;
    await js(`document.querySelector('[aria-label="開始設定: AWS 虛擬機"]')?.click()`);
    await wait(1000);
    await pick('default');
    await wait(900);
    await shot('zh-dark-signed-out');
    await js(`window.deployer.settingsSet({ language: 'en', theme: 'system', motion: 'system' })`);
    fake.state.signedIn = true;
    win.destroy();
    // A fresh list for the next size.
    rmSync(join(data, 'instances.json'), { force: true });
  }
  console.log(problems.length ? `PROBLEMS:\n${problems.join('\n')}` : 'No console errors.');
  console.log(`Saved to ${out}`);
  app.exit(problems.length ? 1 : 0);
}

app.on('window-all-closed', () => {});
app.whenReady().then(main).catch((error) => { console.error(error); app.exit(1); });
// Windows can still hold a cache file here for a moment. Leaving the folder behind is harmless; an
// uncaught error is not, because Electron shows it as a message box on the desktop.
app.on('quit', () => {
  for (const folder of [data]) {
    try { rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (error) { console.warn(`Left behind: ${folder} (${error.code})`); }
  }
});
