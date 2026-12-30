// Draws every screen off screen, with a fake Docker engine, and saves a PNG of each at 1440 and
// 360 pixels wide. No window is shown, no real tool or host is touched and no browser is opened.
//   npm run captures -w deployer            (writes into the system temp folder)
//   MRD_OUT=<folder> npm run captures -w deployer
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
app.commandLine.appendSwitch('force-device-scale-factor', '1');
registerScheme();
const problems = [];

async function main() {
  mkdirSync(out, { recursive: true });
  serveUi();
  let engine = 'good';
  const engines = { good: fakeDocker({ delay: 900 }), bad: fakeDocker({ failPull: true }), down: fakeDocker({ engineDown: true }) };
  const opened = [];
  let win;
  createApp({
    dataDir: data,
    sourceDir: fileURLToPath(new URL('../resources', import.meta.url)),
    emit: (event) => win?.webContents.send('deployer:event', event),
    pick: async () => null,
    openExternal: async (url) => { opened.push(url); },
    overrides: {
      run: (tool, args, opts) => engines[engine].run(tool, args, opts),
      fetch: fakeFetch(),
      probe: async () => true,
      lan: () => [{ address: '192.168.1.20', name: 'Ethernet', public: false }],
      downloads: join(data, 'downloads'),
    },
  });
  win = new BrowserWindow({ ...windowOptions(), width: 1440, height: 900, minWidth: 0, minHeight: 0, useContentSize: true, webPreferences: { ...windowOptions().webPreferences, offscreen: true } });
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 2) problems.push(message); });
  const js = (code) => win.webContents.executeJavaScript(code);
  const wait = (ms = 600) => sleep(ms);
  const size = async (width, height) => { win.setContentSize(width, height); await wait(400); };
  // Every screen at the wide size, then at the narrow one. A page that scrolls sideways is a fault.
  const shot = async (name, { sizes = [[1440, 900], [360, 780]] } = {}) => {
    for (const [width, height] of sizes) {
      await size(width, height);
      const wide = await js('[...document.querySelectorAll("html, main, .scroll, .side")].some((e) => e.scrollWidth > e.clientWidth + 1)');
      if (wide) problems.push(`${name} at ${width}: something scrolls sideways`);
      writeFileSync(join(out, `${name}-${width}.png`), (await win.webContents.capturePage()).toPNG());
    }
    await size(1440, 900);
    console.log(`captured ${name}`);
  };
  // The words of a control, without the icon ligatures inside it.
  const click = async (selector, text) => {
    const found = await js(`(() => {
      const words = (el) => { const copy = el.cloneNode(true); copy.querySelectorAll('.ms').forEach((i) => i.remove()); return copy.textContent.trim(); };
      const want = ${JSON.stringify(text ?? null)};
      const hit = [...document.querySelectorAll(${JSON.stringify(selector)})].find((el) => !el.closest('[inert]') && (want === null || words(el) === want));
      if (hit) hit.click();
      return !!hit;
    })()`);
    if (!found) problems.push(`not found: ${selector} ${text ?? ''}`);
    await wait(350);
  };
  const must = async (selector) => { const r = await js(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return 'missing'; const b = e.getBoundingClientRect(), s = getComputedStyle(e); return b.width && b.height && s.visibility !== 'hidden' && b.left >= 0 && b.top >= 0 && b.right <= innerWidth + 1 ? '' : JSON.stringify([b, s.position, s.display, s.zIndex]); })()`); if (r) problems.push(`not shown: ${selector} ${r}`); };
  const press = (text) => click('button', text);
  const nav = async (hash) => { await js(`location.hash = ${JSON.stringify(hash)}`); await wait(); };
  const escape = () => js(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
  const settings = async (patch) => { await js(`window.deployer.settingsSet(${JSON.stringify(patch)})`); win.webContents.reload(); await wait(2200); };

  await win.loadURL('app://ui/index.html');
  await wait(800);
  await shot('00-setup');
  await js(`document.querySelector('.modal-host .shine').click()`);
  await wait();
  await shot('00-setup-look', { sizes: [[1440, 900]] });
  await js(`document.querySelector('.modal-host [role=dialog]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await settings({ dimSum: false, cleanReminder: false, language: 'en' });
  await shot('01-target');
  await nav('#/instances');
  await shot('02-instances-empty');
  await nav('#/home');
  await press('Continue with Docker on this computer');
  await wait(600);
  await shot('03-options');
  await press('Review the plan');
  await shot('04-review');
  await press('Show commands');
  await shot('05-review-commands');
  await press('Deploy');
  await wait(100);
  await shot('06-progress', { sizes: [[1440, 900]] });
  await wait(5000);
  await shot('07-success-moment');
  await escape();
  await wait();
  await shot('08-success');
  if (opened.length !== 1) problems.push(`the new host should open once, opened ${opened.length} times`);
  // A second one, so several rows can be chosen at once.
  await nav('#/home');
  await press('Continue with Docker on this computer');
  await wait(600);
  await press('Review the plan');
  await wait(600);
  await press('Deploy');
  await wait(5000);
  await escape();
  await nav('#/instances');
  await wait(600);
  await shot('09-instances');
  await must('.bulk-bar');
  await js(`document.querySelectorAll('.row-check').forEach((c) => c.click())`);
  await wait(300);
  await shot('41-bulk');
  await js(`document.querySelectorAll('.row-check').forEach((c) => c.click())`);
  await click('.menu-wrap > button');
  await shot('10-row-menu', { sizes: [[1440, 900]] });
  await escape();
  await click('td a');
  await wait(800);
  await shot('11-details');
  // Tabs: the opened instance has one. Closing a page's tab lasts, and reopening brings it back.
  const tabs = () => js(`[...document.querySelectorAll('.ctab')].map((t) => t.dataset.tab)`);
  if (!(await tabs()).some((k) => k.startsWith('instance/'))) problems.push('the opened instance has no tab');
  await js(`document.querySelector('.ctab[data-tab="source"] .ctab-close').click()`);
  await wait(300);
  if ((await tabs()).includes('source')) problems.push('a closed tab came back');
  await js(`document.querySelector('.ctab.on').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 420, clientY: 90 }))`);
  await wait(300);
  await shot('42-tab-menu', { sizes: [[1440, 900]] });
  await js(`document.querySelector('.context-menu').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await wait(300);
  if (await js(`!!document.querySelector('.context-menu')`)) problems.push('Escape did not close the tab menu');
  await js(`dispatchEvent(new KeyboardEvent('keydown', { key: 'T', code: 'KeyT', altKey: true, shiftKey: true }))`);
  await wait(300);
  if (!(await js(`location.hash`)).startsWith('#/source')) problems.push('the closed tab did not reopen');
  await js(`document.querySelector('.ctab[data-tab^="instance/"] .ctab-name').click()`);
  await wait(800);
  if (!(await js(`(() => { const t = document.querySelector('.ctab.on').getBoundingClientRect(), r = document.querySelector('.ctab-row').getBoundingClientRect(); return t.left >= r.left - 1 && t.right <= r.right + 1; })()`))) problems.push('the open tab is cut off');
  await press('Remove instance');
  await wait();
  await shot('12-remove');
  await js(`document.querySelectorAll('input[name=data]')[1].click()`);
  await wait(300);
  await shot('13-remove-data');
  // Two keys, then the slider all the way. One key, or a slider let go halfway, does nothing.
  await press('Remove and delete the data');
  await wait();
  await shot('43-two-keys');
  const slide = async (...to) => { for (const v of to) { await js(`(() => { const r = document.querySelector('.sc-slide input'); if (r.disabled) return; r.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); r.value = ${v}; r.dispatchEvent(new Event('input', { bubbles: true })); })()`); await wait(60); } };
  const letGo = async () => { await js(`document.querySelector('.sc-slide input')?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))`); await wait(500); };
  const there = async () => (await js(`location.hash`)).startsWith('#/remove/');
  await js(`(() => { const i = document.querySelector('.sc-key input'); i.value = document.querySelector('.super-confirm strong').textContent; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await wait(200);
  await slide(30, 60, 100); await letGo();
  if (!(await there())) problems.push('one key alone removed the instance');
  await click('.sc-turn');
  await wait(200);
  await slide(100); await letGo();
  if (!(await there())) problems.push('a press at the end of the slider removed the instance');
  await slide(30, 60); await letGo();
  if (!(await there()) || (await js(`document.querySelector('.sc-slide input').value`)) !== '0') problems.push('a slider let go halfway did not go back');
  await slide(30, 60);
  writeFileSync(join(out, '44-sliding-1440.png'), (await win.webContents.capturePage()).toPNG());
  await slide(90, 100);
  await wait(900);
  if (await there()) problems.push('the two keys and the slider did not remove the instance');
  await wait(1500);
  await nav('#/settings');
  await shot('14-settings');
  await js(`document.querySelector('mr-select').open()`);
  await wait(300);
  await shot('15-dropdown', { sizes: [[1440, 900]] });
  await escape();
  await js(`document.querySelector('mr-select').close(false)`);
  await nav('#/source');
  await press('Check now');
  await shot('16-source');
  await nav('#/confusion');
  await shot('17-confusion');
  engine = 'bad';
  await nav('#/home');
  await nav('#/home');
  await press('Continue with Docker on this computer');
  await wait(600);
  await press('Review the plan');
  await press('Deploy');
  await wait(1500);
  await shot('18-failure-moment');
  await press('Dismiss');
  await wait();
  await shot('19-failure');
  engine = 'down';
  await nav('#/home');
  await press('Check again');
  await wait(600);
  await click('input[name=target]');
  await press('See what is needed');
  await shot('20-tool-missing');
  engine = 'good';
  // Every other choice on the first screen: its options, or what it still needs.
  await nav('#/home');
  await press('Check again');
  await wait(1200);
  const count = await js(`document.querySelectorAll('input[name=target]').length`);
  for (let i = 1; i < count; i += 1) {
    await nav('#/home');
    await js(`document.querySelectorAll('input[name=target]')[${i}].click()`);
    await wait(300);
    await click('.foot .btn.filled');
    await wait(1200);
    await shot(`27-choice-${i}`);
  }
  await settings({ theme: 'dark', language: 'both', motion: 'reduced' });
  await nav('#/home');
  await shot('21-target-both-dark');
  await nav('#/instances');
  await wait(800);
  await shot('22-instances-both-dark');
  await settings({ language: 'zh-HK', theme: 'light', motion: 'system' });
  await nav('#/home');
  await click('.foot .btn.filled');
  await wait(600);
  await shot('23-options-zh');
  await settings({ language: 'en', look: 'modern' });
  // The parts shared with the main app.
  const keys = (init) => js(`dispatchEvent(new KeyboardEvent('keydown', ${JSON.stringify(init)}))`);
  const leave = () => js(`(document.querySelector('.modal-host [role=dialog], .context-menu') ?? window).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await nav('#/home');
  await keys({ key: 'F', ctrlKey: true, shiftKey: true });
  await wait();
  await shot('28-search');
  await leave();
  await keys({ key: 'A', code: 'KeyA', altKey: true, shiftKey: true });
  await wait();
  await shot('29-access');
  await leave();
  const menuAt = () => js(`(() => { const el = document.querySelector('.box .line, .opt'); const r = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: r.left + 80, clientY: r.top + 20 })); })()`);
  await menuAt();
  await wait();
  await must('.context-menu');
  writeFileSync(join(out, '30-menu-1440.png'), (await win.webContents.capturePage()).toPNG());
  await leave();
  for (const [name, hash] of [['31-personal', '#/settings/appearance'], ['32-language', '#/settings/language'], ['33-appearance', '#/appearance'], ['34-locks', '#/locks'], ['35-questions', '#/questions'], ['36-changelog', '#/changelog'], ['37-history', '#/history'], ['38-schedules', '#/settings/schedules'], ['41-meter', '#/meter']]) {
    await nav(hash);
    await shot(name);
  }
  await nav('#/settings');
  await js(`document.querySelector('.btn[aria-disabled=true]').scrollIntoView({ block: 'center' }), document.querySelector('.btn[aria-disabled=true]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true, composed: true }))`);
  await wait();
  await must('.explainer');
  await shot('39-why-off', { sizes: [[1440, 900]] });
  await settings({ language: 'en', look: 'plain' });
  await nav('#/home');
  await shot('24-target-plain');
  await nav('#/settings/appearance');
  await shot('40-personal-plain', { sizes: [[1440, 900]] });
  await settings({ look: 'modern' });
  await nav('#/home');
  await shot('25-small', { sizes: [[900, 640]] });
  // 200% scale: the same window shows half as many CSS pixels.
  win.webContents.setZoomFactor(2);
  await shot('26-zoom-200', { sizes: [[1180, 800]] });
  writeFileSync(join(out, 'problems.txt'), problems.join('\n'));
  console.log(problems.length ? `PROBLEMS:\n${problems.join('\n')}` : 'No console errors and nothing scrolls sideways.');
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
