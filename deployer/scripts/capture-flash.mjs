// Draws the USB drive and Raspberry Pi screens off screen, at 1440 and 360 wide, with made up
// drives, releases and writer. No window is shown, no disk is opened and nothing is downloaded.
//   npm run prepare-app -w deployer && npx electron scripts/capture-flash.mjs   (MRD_OUT=<folder>)
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { capture, source } from './capture-kit.mjs';
import { fakeDrives, fakeReleases, disk, sampleDisks } from '../test/fakes-flash.mjs';

capture('flash', async ({ data, folders, open, createApp }) => {
  const card = mkdtempSync(join(tmpdir(), 'mrd-card-'));
  folders.push(card);
  writeFileSync(join(card, 'config.txt'), '');
  const boot = { letter: 'F', label: 'system-boot', fs: 'FAT32', path: '', size: 5e8, used: 1e8 };
  const list = sampleDisks();
  list[2] = disk({ ...list[2], volumes: [boot] });
  const fake = fakeDrives({ disks: list, delay: 1400 });
  const releases = fakeReleases();
  let answering = false;
  let win;
  createApp({
    dataDir: data,
    sourceDir: source,
    emit: (event) => win?.webContents.send('deployer:event', event),
    pick: async () => null,
    openExternal: async () => {},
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

  for (const width of [1440, 360]) {
    answering = false;
    rmSync(join(data, 'instances.json'), { force: true });
    const page = await open(width);
    ({ win } = page);
    const { js, wait, click, shot, nav, escape, start, settings } = page;
    const choose = (n) => js(`[...document.querySelectorAll('.drives label')].find((d) => d.textContent.includes('Disk ${n},'))?.querySelector('input').click()`);
    const type = (selector, text) => js(`(() => { const f = document.querySelector(${JSON.stringify(selector)}); f.value = ${JSON.stringify(text)}; f.dispatchEvent(new Event('input', { bubbles: true })); })()`);

    await start('USB drive');
    await wait(1200);
    await choose(3);
    await wait(900);
    await shot('01-usb-drive');
    await type('#drive-confirm', 'disk 3');
    await click('Review the plan');
    await shot('02-usb-plan');
    await click('Erase disk 3 and write');
    await wait(2500);
    await shot('03-usb-writing');
    await click('Cancel');
    await shot('04-usb-stop-question');
    await click('Keep writing');
    await wait(9000);
    await shot('05-usb-moment');
    await escape();
    await shot('06-usb-result');

    await start('Raspberry Pi');
    await wait(1200);
    await choose(4);
    await wait(900);
    await type('#drive-confirm', 'disk 4');
    await shot('07-pi-options');
    await click('Review the plan');
    await shot('08-pi-plan');
    await click('Erase disk 4 and write');
    await wait(14000);
    await escape();
    await shot('09-pi-first-boot');
    await nav('#/instances');
    await wait(1500);
    await shot('10-instances');
    await js(`[...document.querySelectorAll('.menu-wrap > button')].at(-1)?.click()`);
    await click('Find address');
    await shot('11-find-address');
    answering = true;
    await type('.dialog #found-address', '192.168.1.57');
    await js(`document.querySelector('.dialog #found-address').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
    await wait(900);
    await shot('12-found');
    await click('Close');

    await settings({ language: 'zh-HK', theme: 'dark' });
    await start('Raspberry Pi', '用Raspberry Pi繼續');
    await wait(1200);
    await js(`document.querySelector('.drives input:not([disabled])')?.click()`);
    await js(`[...document.querySelectorAll('input[name=network]')].at(-1)?.click()`);
    await wait(900);
    await shot('13-pi-options-zh-dark');
    win.destroy();
  }
});
