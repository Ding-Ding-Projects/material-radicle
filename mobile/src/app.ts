// Starts the shared app on a phone: hosts and secrets through the phone, its own pages, the Back
// button, downloads, and the colours of the bars around the page.
import { SystemBars, SystemBarsStyle } from '@capacitor/core';
import type { Phone } from '../../ui/src/phone';
import { html } from '../../ui/src/words';
import { tp } from '../../ui/src/i18n';
import { icon, plain } from '../../ui/src/c';
import { isDemo, publicView } from '../../ui/src/api';
import { settings } from '../../ui/src/settings';
import { catchDownloads } from './downloads.ts';
import { phoneHosts } from './hosts.ts';
import { hostFetch, native } from './native.ts';
import { leavePage, storagePage } from './storage-page.ts';
import { scanHost } from './scan.ts';
import { startPage } from './start-page.ts';
import { updatesPage, type About } from './updates-page.ts';
import { watchAway } from './vault.ts';
import css from './phone.css?inline';

/** The addresses seen, so Back knows whether there is a page before this one inside the app. */
const seen: string[] = [];
const here = () => location.hash || '#/home';
function back(): void {
  const dialog = [...document.querySelectorAll<HTMLElement>('.modal-host [role="dialog"], .modal-host [role="alertdialog"], .context-menu')].at(-1);
  if (dialog) { dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return; }
  if (seen.length > 1) history.back();
  else if (here() !== '#/home') location.replace('#/home');
  else void native.leave();
}

const SECRET = 'secret.';
const vault = {
  available: async () => true,
  put: async (id: string, value: string) => { await native.keySave({ name: SECRET + id, value, guarded: false }); return true; },
  get: async (id: string) => (await native.keyLoad({ name: SECRET + id })).value,
  remove: (id: string) => native.keyRemove({ name: SECRET + id }),
};

/** Reads a schedule's value: https anywhere, plain http only for Home Assistant on the home network. */
async function scheduleFetch({ url, token, lan }: { url: string; token?: string; lan?: boolean }) {
  try {
    const u = new URL(url), home = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|\.local$/.test(u.hostname);
    if (u.username || u.password) throw new Error('Do not put a name or password in the address.');
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && lan && home)) throw new Error('Plain http is only allowed for Home Assistant on the local network.');
    const r = await hostFetch(u.href, { timeout: 5000, headers: { accept: 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } });
    const body = await r.text();
    if (!r.ok) return { ok: false, error: `The address answered ${r.status}.` };
    return body.length > 16 * 1024 ? { ok: false, error: 'The answer is larger than 16 KiB.' } : { ok: true, body };
  } catch (e) { return { ok: false, error: String((e as Error)?.message ?? e) }; }
}

export async function start(phone: Phone, late: Pick<Phone, 'view' | 'lead'>): Promise<void> {
  // A new install begins with an empty key store; on an iPhone the old keys would still be there.
  if (!localStorage.getItem('mr.phone.installed')) { await native.keyReset().catch(() => {}); localStorage.setItem('mr.phone.installed', '1'); }
  const about = (await native.info()) as About;
  phone.version = about.version;
  const hosts = await phoneHosts();
  Object.assign((globalThis as any).materialRadicle, { hosts: hosts.hosts, bridge: hosts.bridge, vault, schedule: { fetch: scheduleFetch } });
  late.view = (l, draw) => {
    if (l.name === 'my-storage') return storagePage(l, draw);
    if (l.name === 'updates') return updatesPage(about);
    if (l.name === 'home' && !hosts.active() && !isDemo() && !publicView()) return startPage(draw);
    return undefined;
  };
  late.lead = (l) => (phone.bar.includes(l.name) && !l.params.length ? html`` : html`<button type="button" class="phone-back" aria-label=${tp('Back', '返')} title=${tp('Back', '返')} @click=${back}>${plain() ? tp('Back', '返') : icon('arrow_back')}</button>`);
  phone.scan = scanHost;
  if (!settings.get().onboarded) settings.set({ onboarded: true });
  document.documentElement.dataset.phone = phone.kind;
  seen.push(here());
  addEventListener('hashchange', () => { const at = here(); if (seen.at(-2) === at) seen.pop(); else if (seen.at(-1) !== at) seen.push(at); leavePage(); });
  addEventListener('phone-back', back);
  catchDownloads(hosts);
  watchAway();
  await import('../../ui/src/main');
  const sheet = document.createElement('style');
  sheet.id = 'phone-look';
  sheet.textContent = css;
  document.head.append(sheet);
  const bars = () => void SystemBars.setStyle({ style: document.documentElement.dataset.dark === 'true' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
  if (phone.kind !== 'web') { new MutationObserver(bars).observe(document.documentElement, { attributeFilter: ['data-dark'] }); bars(); }
}
