// The last part of the check: the real app, walked through page by page, so CI can take pictures and
// a page that breaks only on a phone is noticed. Like check.ts it is not in the apps people install.
import type { Phone } from '../../ui/src/phone';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export async function walk(phone: Phone, late: Pick<Phone, 'view' | 'lead'>, server: string, shot: (name: string) => Promise<void>, check: (what: string, work: () => Promise<unknown>) => Promise<void>): Promise<void> {
  document.body.innerHTML = '<div id="app"></div>';
  const seen = (re: RegExp) => [...document.querySelectorAll<HTMLElement>('.modal-host, .dock-page, .toast-host')].some((e) => re.test(e.innerText));
  const see = async (re: RegExp) => { for (let i = 0; i < 80; i++) { if (seen(re)) return; await wait(100); } throw new Error(`${re} did not appear`); };
  const button = async (re: RegExp) => {
    for (let i = 0; i < 40; i++) {
      const b = [...document.querySelectorAll<HTMLElement>('.modal-host button, .dock-page button, .dock-page md-filled-button, .dock-page md-filled-tonal-button, .dock-page a')].filter((e) => e.offsetParent && re.test((e.textContent ?? '').trim())).at(-1);
      if (b) { b.click(); return; }
      await wait(100);
    }
    throw new Error(`no button ${re}`);
  };
  const type = (el: Element | null | undefined, text: string) => { (el as HTMLInputElement).value = text; el!.dispatchEvent(new Event('input', { bubbles: true, composed: true })); };
  const at = async (hash: string, re: RegExp) => { location.hash = hash; await see(re); };
  const step = async (what: string, work: () => Promise<unknown>) => { await check(what, work); await wait(700); await shot(what); };

  await step('app: the first page', async () => { await (await import('./app.ts')).start(phone, late); await see(/Your code, on your own host/); });
  await step('app: add a host', async () => {
    await button(/Connect to my host/); await see(/Add a host/);
    const f = [...document.querySelectorAll('.dock-page md-outlined-text-field')].filter((e) => (e as HTMLElement).offsetParent).slice(-2);
    type(f[0], 'Home box'); type(f[1], server); await button(/Add host/); await see(/Not signed in/);
  });
  await step('app: sign in', async () => {
    await button(/Sign in/); await see(/Stay signed in on this phone/);
    type(document.querySelector('.phone-form input[name=username]'), 'swift'); type(document.querySelector('.phone-form .phone-pass input'), 'a long host password');
    (document.querySelector('.phone-form') as HTMLFormElement).requestSubmit(); await see(/Signed in as/);
  });
  await step('app: choose a password for Storage', async () => {
    await at('#/my-storage', /A locked place/); await button(/Choose a password/); await see(/no way back in/);
    for (const i of document.querySelectorAll('.dock-page .phone-pass input')) type(i, 'correct horse battery staple');
  });
  await step('app: files in Storage', async () => {
    const tick = document.querySelector<HTMLInputElement>('.dock-page .phone-sure input')!; tick.click();
    await wait(200); await button(/Make Storage/); await see(/Nothing here yet/);
    const c = document.createElement('canvas'); c.width = 1200; c.height = 900;
    const g = c.getContext('2d')!; g.fillStyle = '#a8d4ff'; g.fillRect(0, 0, 1200, 900); g.fillStyle = '#ffd66b'; g.beginPath(); g.arc(900, 240, 110, 0, 7); g.fill(); g.fillStyle = '#2f8f5b'; g.beginPath(); g.ellipse(500, 900, 800, 320, 0, 0, 7); g.fill();
    const photo = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg'));
    const { add } = await import('./vault.ts');
    const r = await add([new File([photo], 'Garden in June.jpg', { type: 'image/jpeg' }), new File(['Ask about the knee.\nBring the old letter.'], 'Notes for the doctor.txt', { type: 'text/plain' }), new File([new Uint8Array(860_000)], 'Lease 2027.pdf', { type: 'application/pdf' })]);
    if (r.added !== 3) throw new Error(`${r.added} added: ${r.problem}`);
    await see(/Lease 2027/);
  });
  await step('app: an open photo', async () => {
    [...document.querySelectorAll<HTMLElement>('.phone-rows a')].find((a) => /Garden/.test(a.textContent!))!.click();
    for (let i = 0; i < 60; i++) { const p = document.querySelector<HTMLImageElement>('.phone-picture'); if (p?.naturalWidth === 1200) return; await wait(100); }
    throw new Error('the photo did not show');
  });
  await step('app: Storage settings', () => at('#/my-storage/settings', /Change the password/));
  await step('app: repositories', () => at('#/repos', /Repositor/));
  await step('app: settings', () => at('#/settings', /Settings/));
  await step('app: tools', () => at('#/tools', /JSON editor/));
  await check('app: nothing is wider than the screen', async () => { const n = document.documentElement.scrollWidth - innerWidth; if (n > 0) throw new Error(`${n} px too wide`); });
}
