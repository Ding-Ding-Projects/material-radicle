// Accounts: every host you use, whether you are signed in, and the Radicle identity on it, with
// switching, signing in and out, renaming and adding in one place. A Radicle identity is a key on
// its host, not a website account: signing out never deletes it.
import { nothing, type TemplateResult } from 'lit';
import { btn, icon, textField } from '../c';
import { desktopHosts, type HostList, type SavedHost } from '../hosts';
import { parseSelf } from '../parse/self';
import { pageHeader, card } from './parts';
import { toast } from '../ui';
import { html, say } from '../words';

interface Who { alias: string; nid: string }
const who = new Map<string, Who | null>();
let list: HostList | null = null;
let renaming = '';
let newName = '';

/** A steady colour per identity, so each account is easy to tell apart. */
const hue = (nid: string) => [...nid].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
const short = (nid: string) => (nid ? `${nid.slice(0, 8)}…${nid.slice(-6)}` : '');

async function refresh(update: () => void) {
  const h = desktopHosts();
  if (!h) return;
  list = await h.list();
  update();
  for (const x of list.hosts) {
    if (!x.signedIn) { who.set(x.id, null); continue; }
    const r = x.id === list.active || !h.runOn ? await (await import('../bridge')).runBridge({ op: 'self' }) : await h.runOn(x.id, { op: 'self' });
    const s = r.ok ? parseSelf(r.output) : null;
    who.set(x.id, s ? { alias: s.alias, nid: s.nid } : null);
    update();
  }
}

async function act(label: string, f: () => Promise<{ ok: boolean; error?: string }>, update: () => void) {
  const r = await f();
  if (r.ok) toast(label); else toast(r.error ?? say('That did not work.'), { tone: 'error' });
  void refresh(update);
}

function row(h: SavedHost, active: boolean, update: () => void): TemplateResult {
  const hosts = desktopHosts()!;
  const w = who.get(h.id);
  return card(html`<div class="account-row">
    <span class="avatar" style=${`background:hsl(${hue(w?.nid ?? h.id)} 60% 45%)`} aria-hidden="true">${(w?.alias || h.name).slice(0, 1).toUpperCase()}</span>
    <div class="account-text"><strong>${w?.alias || say('No key seen yet')}</strong> ${active ? html`<span class="badge state-open">${say('In use')}</span>` : nothing}
      <small>${h.name} · ${h.signedIn ? say('signed in') : say('signed out')}${w?.nid ? html` · <code>${short(w.nid)}</code>` : nothing}</small></div>
    <div class="row">
      ${active ? nothing : btn(say('Switch to this'), () => act(say(`Now using ${h.name}`), () => hosts.select(h.id), update), { kind: 'tonal', icon: 'switch_account' })}
      ${h.signedIn
        ? btn(say('Sign out'), () => act(say('Signed out. The key stays on the host.'), () => hosts.signOut(h.id), update), { kind: 'text', icon: 'logout' })
        : btn(say('Sign in'), () => act(say('Signed in'), () => hosts.signIn(h.id), update), { kind: 'tonal', icon: 'login' })}
      ${hosts.edit ? btn(say('Rename'), () => { renaming = h.id; newName = h.name; update(); }, { kind: 'text', icon: 'edit' }) : nothing}</div></div>
    ${renaming === h.id ? html`<form class="row" @submit=${(e: Event) => { e.preventDefault(); renaming = ''; void act(say('Renamed'), () => hosts.edit!(h.id, { name: newName.trim() }), update); }}>
      ${textField(say('Name'), newName, (v) => (newName = v))}
      ${btn(say('Save'), () => { renaming = ''; void act(say('Renamed'), () => hosts.edit!(h.id, { name: newName.trim() }), update); }, { kind: 'tonal', icon: 'check' })}
      ${btn(say('Cancel'), () => { renaming = ''; update(); }, { kind: 'text' })}</form>` : nothing}`, 'account-card');
}

export function accountsView(update: () => void): TemplateResult {
  const hosts = desktopHosts();
  if (!list && hosts) void refresh(update);
  return html`${pageHeader(say('Accounts'), say('Each host you use, whether you are signed in, and the key that is you on it.'),
      btn(say('Add an account'), () => { location.hash = '#/connect'; }, { icon: 'person_add', important: true }))}
    ${card(html`<p class="help">${icon('key')} ${say('Who you are on Radicle is a key kept on its host, not a website account. Signing out of a host never deletes the key. To bring a key to a new host, use Restore on the Backup page.')}</p>`, 'account-note')}
    ${!hosts ? card(html`<p>${say('Accounts are in the desktop app. In the browser you are signed in to this host only.')}</p>`)
      : !list ? html`<p class="help">${say('Reading your accounts…')}</p>`
      : html`${list.hosts.map((h) => row(h, h.id === list!.active, update))}
        <div class="row">${btn(say('Make a new key'), () => { location.hash = '#/identity'; }, { kind: 'text', icon: 'key' })}${btn(say('Bring in a key from a backup'), () => { location.hash = '#/backup'; }, { kind: 'text', icon: 'restore' })}</div>`}`;
}
