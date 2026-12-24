// Draws the AWS screens off screen against a fake AWS account, at 1440 and 360 pixels wide.
//   npm run prepare-app -w deployer && npx electron scripts/capture-aws.mjs   (MRD_OUT=<folder>)
// Nothing is signed in to or created: every tool and address is a stand-in.
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { capture, source } from './capture-kit.mjs';
import { fakeAws, fakeAwsFetch } from '../test/fake-aws.mjs';

process.env.MRD_POLL_MS = '200';

capture('aws', async ({ data, problems, open, createApp }) => {
  const fake = fakeAws({ delay: 1500, kinds: { default: 'login', 'work-sso': 'sso' } });
  const web = fakeAwsFetch();
  globalThis.fetch = web;
  let win;
  createApp({
    dataDir: data,
    sourceDir: source,
    emit: (event) => win?.webContents.send('deployer:event', event),
    pick: async () => null,
    openExternal: async () => {},
    overrides: { run: fake.run, fetch: web, probe: async () => true, downloads: join(data, 'downloads'), env: { USERNAME: 'owner', ProgramFiles: data, MRD_POLL_MS: '200' } },
  });

  for (const width of [1440, 360]) {
    // A fresh list for each size.
    rmSync(join(data, 'instances.json'), { force: true });
    const page = await open(width);
    ({ win } = page);
    const { js, wait, click, shot, nav, escape, start, settings } = page;
    const pick = (value) => js(`(() => { const r = [...document.querySelectorAll('input[name=aws-profile]')].find((i) => i.closest('label').textContent.includes(${JSON.stringify(value)})); r?.click(); return !!r; })()`);

    for (const [id, title] of [['aws-appliance', 'AWS virtual machine'], ['aws-container', 'AWS container']]) {
      await start(title);
      await shot(`${id}-1-sign-in`);
      await pick('default');
      await wait(900);
      await shot(`${id}-2-identity`);
      await click('Use this account');
      if (id === 'aws-container') {
        const chosen = await js(`(() => { const r = [...document.querySelectorAll('input[name=access]')].find((i) => i.closest('label').textContent.includes('Anyone on the internet')); r?.click(); return !!r; })()`);
        if (!chosen) problems.push(`${width}: access choice not found`);
        await wait(300);
        await js(`document.querySelector('input[name=publicOk]')?.click()`);
        await click('Find certificates in this region');
        await js(`(() => { const f = document.querySelector('[name=name]'); f.value = 'radicle-web'; f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true })); })()`);
      }
      await shot(`${id}-3-options`);
      await click('Review the plan');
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
      await escape();
      await wait(300);
      await shot(`${id}-9-result`);
    }
    await nav('#/instances');
    await wait(1500);
    await shot('instances');
    await js(`[...document.querySelectorAll('.menu-wrap > button')].find((b) => b.getAttribute('aria-label').includes('radicle-web'))?.click()`);
    await wait(400);
    await shot('instances-menu');
    await click('GitHub workflow');
    await wait(900);
    await shot('workflow');
    await click('Close');
    // Signed out, then in Cantonese and dark.
    fake.state.signedIn = false;
    await settings({ language: 'zh-HK', theme: 'dark', motion: 'reduced' });
    await start('AWS 虛擬機', '用AWS 虛擬機繼續');
    await pick('default');
    await wait(900);
    await shot('zh-dark-signed-out');
    fake.state.signedIn = true;
    win.destroy();
  }
});
