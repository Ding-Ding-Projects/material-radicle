// Uses the real Android app the way a person does, against a real host with a real Radicle node:
// ui.mjs <debug apk> <screenshot script>. Playwright presses the page's own buttons over the debug
// connection of the web view; the phone's own dialogs are pressed through adb.
import { _android } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const P = 'dev.dingding.materialradicle.phone', HOST = 'http://10.0.2.2:8080', PASSWORD = 'correct horse battery staple';
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 64e6, timeout: 60_000 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const [device] = await _android.devices();
let page, failed = 0;

async function open() {
  adb('shell', 'am', 'start', '-W', '-n', `${P}/.MainActivity`);
  const view = await device.webView({ pkg: P }, { timeout: 60_000 });
  page = await view.page();
  page.setDefaultTimeout(20_000);
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  await page.waitForSelector('.bottom-bar');
}
/** The screen as the phone shows it, printed small, because the log is what everybody can read. */
function shot(name) {
  adb('shell', 'screencap', '-p', '/sdcard/s.png'); adb('pull', '/sdcard/s.png', 's.png');
  execFileSync('python3', ['-c', "from PIL import Image; i=Image.open('s.png').convert('RGB'); i.resize((360, round(i.height*360/i.width))).save('s.jpg', quality=60)"]);
  console.log(`SHOT ${name} ${readFileSync('s.jpg').toString('base64')}`);
}
/** A page or a phone that stopped answering ends the step, not the whole build. */
const within = (ms, work) => { let t; return Promise.race([work, new Promise((_, no) => { t = setTimeout(() => no(new Error(`no answer in ${ms / 1000} seconds`)), ms); })]).finally(() => clearTimeout(t)); };
async function step(what, work) {
  if (!/emulator-/.test(adb('devices'))) { console.log('RESULT the emulator is gone'); process.exit(3); }
  try { await within(480_000, work()); console.log(`ok   ${what}`); } catch (e) { failed++; console.log(`FAIL ${what}: ${String(e.message).split('\n').slice(0, 6).join(' / ')}`); console.log(`PAGE SAYS ${(await within(15_000, page.evaluate(() => document.body.innerText)).catch(() => '')).replace(/\s+/g, ' ').slice(0, 1500)}`); }
  await wait(600); try { shot(what.replace(/\W+/g, '-')); } catch (e) { console.log(`no picture: ${e.message.split('\n')[0]}`); }
}
const go = async (hash) => { await within(30_000, page.evaluate((h) => { location.hash = h; }, hash)); await wait(700); };
const press = (name) => page.locator('.modal-host, .dock-page').getByRole('button', { name }).locator('visible=true').last().click();
const see = (text, timeout = 20_000) => page.getByText(text).locator('visible=true').first().waitFor({ timeout });
/** Presses a button of the phone itself, found by its words. */
async function phonePress(re) {
  let seen = [];
  for (let i = 0; i < 40; i++) {
    seen = [];
    // While the screen still moves there is nothing to read yet.
    const found = [...adb('shell', 'rm -f /sdcard/ui.xml; uiautomator dump /sdcard/ui.xml > /dev/null 2>&1; cat /sdcard/ui.xml 2> /dev/null; true').matchAll(/<node [^>]*?(?:text|content-desc)="([^"]+)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g)];
    // The slow emulator may still put its own box about another app on top. Its Wait button closes it.
    const m = found.find((x) => { seen.push(x[1]); return re.test(x[1]); }) ?? (seen.some((x) => /isn't responding/.test(x)) ? found.find((x) => x[1] === 'Wait') : undefined);
    if (m) { adb('shell', 'input', 'tap', String((+m[2] + +m[4]) / 2), String((+m[3] + +m[5]) / 2)); if (re.test(m[1])) return; }
    await wait(500);
  }
  throw new Error(`no ${re} on the phone's screen, which showed: ${seen.join(', ').slice(0, 400) || 'nothing that could be read'}`);
}

// The emulator is slow, and the phone's own "isn't responding" box would cover its buttons.
adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1');
adb('install', '-r', process.argv[2]);
await open();
await step('the first start', () => see('Your code, on your own host'));
await step('add a host', async () => {
  await press('Connect to my host');
  await page.getByLabel('Name', { exact: true }).last().fill('Home box'); await page.getByLabel('Address', { exact: true }).last().fill(HOST);
  await press('Add host'); await see(HOST);
});
await step('make the owner account', async () => {
  await press('Sign in');
  await page.locator('.phone-form input[name=username]').fill('swift'); const p = page.locator('.phone-form .phone-pass input');
  await p.nth(0).fill('a long host password'); await p.nth(1).fill('a long host password');
  await page.locator('.phone-form .phone-big').click(); await see('Signed in as');
});
await step('the home page shows the node', async () => { await go('#/home'); await page.locator('.node-name').first().waitFor(); });
await step('make a repository', async () => {
  await go('#/git/new'); await page.getByLabel('Repository name').last().fill('from-a-phone');
  await press('Create repository');
  // A node that is still finding its peers can take longer than the app waits. Then a person presses Try again.
  for (let i = 0; ; i++) {
    const again = page.getByRole('button', { name: 'Try again' }).locator('visible=true').first(), open = page.getByRole('button', { name: 'Open the repository' }).locator('visible=true').first();
    await again.or(open).first().waitFor({ timeout: 150_000 });
    if (await open.count()) break;
    if (i === 2) throw new Error('the repository was not made in three tries');
    console.log('The node took too long: pressing Try again.'); await again.click(); await wait(1500);
  }
});
await step('the repository is listed', async () => { await go('#/repos'); await see('from-a-phone'); });
await step('make Storage', async () => {
  await go('#/my-storage'); await press('Choose a password');
  const p = page.locator('.phone-pass input'); await p.nth(0).fill(PASSWORD); await p.nth(1).fill(PASSWORD);
  await page.locator('.phone-sure input').check(); await press('Make Storage'); await see('Nothing here yet');
});
await step('add a file with the file chooser of the phone', async () => {
  adb('shell', 'echo hello from the phone > /sdcard/Download/hello.txt'); adb('shell', 'content', 'call', '--method', 'scan_volume', '--uri', 'content://media', '--arg', 'external_primary');
  await page.locator('.phone-fab').click(); await press('Choose files or photos');
  await phonePress(/^hello\.txt/); await see('1 file encrypted', 30_000); await see('hello.txt');
});
await step('open it', async () => { await page.getByText('hello.txt').locator('visible=true').first().click(); await see('hello from the phone'); });
await step('save a backup copy where the phone asks', async () => {
  await go('#/my-storage/backup'); await press('Make the backup copy'); await phonePress(/^save$/i); await see('Backup copy saved', 30_000);
  const got = adb('shell', 'find /sdcard/ -name "*.mrstorage" -size +0 2>/dev/null; true'); if (!got.trim()) throw new Error('no file was saved'); console.log(got.trim());
});
await step('after a restart: signed in, and Storage open', async () => {
  await wait(3000); adb('shell', 'am', 'force-stop', P); await wait(1500); await open();
  await go('#/my-storage'); await see('hello.txt'); await go('#/connect'); await see('Signed in as', 30_000);
});
await step('the Back button of the phone', async () => { await go('#/my-storage'); await go('#/my-storage/settings'); await see('Storage settings'); adb('shell', 'input', 'keyevent', 'BACK'); await see('hello.txt'); });
await step('lock', async () => { await press('Lock'); await see('Storage is locked'); });
for (const [name, hash] of [['repositories', '#/repos'], ['settings', '#/settings'], ['updates', '#/updates']]) await step(name, () => go(hash));
await device.close();
console.log(failed ? `RESULT ${failed} failed` : 'RESULT passed');
process.exit(failed ? 1 : 0);
