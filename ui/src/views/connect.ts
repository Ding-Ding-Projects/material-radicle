// The Hosts page: in the desktop app, choose whether actions run on this computer or on a remote
// Material Radicle host, and add, test, sign in to or remove hosts.
import { nothing, TemplateResult } from 'lit';
import { apiBase, isDemo } from '../api';
import { bridgeCapabilities, capabilities, resetBridgeCache } from '../bridge';
import { btn, textField } from '../c';
import { demoDocker, demoHosts, desktopDocker, desktopHosts, Hosts, HostList, LOCAL, Outcome, SavedHost } from '../hosts';
import { load, refresh } from '../load';
import { t } from '../i18n';
import { confirm, toast } from '../ui';
import { card, pageHeader } from './parts';
import { dockerCard } from './connect-docker';
import { html, say } from '../words';
import { phone } from '../phone';
import { drafts } from '../drafts';
import { qrPath } from '../personal/qr';

let name = '';
let url = '';
let busy = '';
const results = new Map<string, Outcome>();

export function connectView(update: () => void): TemplateResult {
  const hosts = isDemo() ? demoHosts : desktopHosts();
  const docker = isDemo() ? demoDocker : desktopDocker();
  return html`${pageHeader(t('nav.hosts'), say('Where your node actions run: this computer, or another Material Radicle host.'))}
    ${hosts ? load('hosts:list', async () => ({ list: await hosts.list(), can: await bridgeCapabilities() }), ({ list }) => html`
        ${isDemo() ? html`<p class="help">Sample hosts shown because demo data is on.</p>` : nothing}
        ${phone() ? nothing : localCard(hosts, list, update)}
        ${list.hosts.map((h) => hostCard(hosts, list, h, update))}
        ${addCard(hosts, update)}`)
      : webCard()}
    ${docker ? dockerCard(docker, update) : nothing}`;
}

/** The address as a code, so the phone app does not need it typed. Only addresses a phone can reach have one. */
function phoneCode(address: string): TemplateResult | typeof nothing {
  if (phone()) return nothing;
  if (/^https?:\/\/(localhost|127\.|\[::1\])/.test(address)) return html`<details class="phone-code"><summary>Use on a phone</summary><p class="help">This address only works on this computer. Open the host by its network address, such as http://192.168.1.20:8080, to get a code.</p></details>`;
  const code = qrPath(address);
  return html`<details class="phone-code"><summary>Use on a phone</summary><p class="help">In the Material Radicle phone app, open Hosts and scan this code. The phone has to reach this address, for example on the same network.</p>
    <svg class="qr" viewBox="0 0 ${code.size} ${code.size}" width="200" height="200" role="img" aria-label=${address} shape-rendering="crispEdges"><rect width=${code.size} height=${code.size} fill="#fff"></rect><path d=${code.d} fill="#000"></path></svg></details>`;
}

function webCard(): TemplateResult {
  return card(html`<h2 class="md-typescale-title-large">This web page</h2>
    <p>This page uses the host at <code>${apiBase() || location.origin}</code>. Choosing between hosts is part of the desktop app.</p>
    <p><a href="#/signin">Account and sign-in</a> · <a href="#/settings/connection">Data address</a></p>
    ${phoneCode(apiBase() || location.origin)}`);
}

/** Runs one host action, keeps its result beside the host and reloads what depends on it. */
async function run(key: string, action: () => Promise<Outcome>, done: string, update: () => void, reload = true): Promise<boolean> {
  busy = key;
  results.delete(key);
  update();
  const r = await action().catch((e): Outcome => ({ ok: false, error: String(e) }));
  busy = '';
  results.set(key, r);
  if (r.ok && done) toast(done);
  if (r.ok && reload) { resetBridgeCache(); refresh(); }
  update();
  return r.ok;
}

function outcome(key: string): TemplateResult | typeof nothing {
  if (busy === key) return html`<p class="host-result" role="status">Working…</p>`;
  const r = results.get(key);
  if (!r) return nothing;
  return r.ok
    ? (r.message ? html`<p class="host-result ok" role="status">${r.message}</p>` : nothing)
    : html`<p class="host-result bad" role="alert">${r.error}</p>`;
}

const inUse = html`<span class="badge state-open">In use</span>`;
const yesNo = (v: boolean) => say(v ? 'available' : 'not found');

function localCard(hosts: Hosts, list: HostList, update: () => void): TemplateResult {
  const active = list.active === LOCAL;
  // The sample matches the sample Docker card below it.
  const can = isDemo() ? { git: true, rad: false, docker: true } : capabilities();
  return card(html`<div class="host-head"><h2 class="md-typescale-title-large">This computer</h2>${active ? inUse : nothing}</div>
    ${active ? html`<dl class="facts"><dt>Git</dt><dd>${yesNo(can.git)}</dd><dt>Radicle (rad)</dt><dd>${can.rad ? say('available') : say('not found. There is no Radicle node for Windows; use a host for Radicle actions.')}</dd><dt>Docker</dt><dd>${yesNo(can.docker)}</dd></dl>`
      : html`<p>Run Git and Radicle actions with the tools installed here.</p>`}
    ${active ? nothing : html`<div class="row">${btn('Use this computer', () => run(LOCAL, () => hosts.select(LOCAL), 'Using this computer', update), { kind: 'tonal', icon: 'computer', disabled: Boolean(busy) })}</div>`}
    ${outcome(LOCAL)}`);
}

let editing: { id: string; name: string; url: string } | null = null;

function editForm(hosts: Hosts, h: SavedHost, update: () => void): TemplateResult {
  const e = editing!;
  return html`<form class="account-form host-edit" @submit=${async (ev: Event) => {
      ev.preventDefault();
      if (await run(h.id, () => hosts.edit!(h.id, { name: e.name.trim(), url: e.url.trim() }), '', update, false)) { editing = null; update(); }
    }}>
    ${textField('Name', e.name, (v) => { e.name = v; })}
    ${textField('Address', e.url, (v) => { e.url = v; }, { supporting: 'Address and port, such as https://radicle.example.org:8080. A new address is tested before it is saved.' })}
    <div class="row">${btn('Test and save', () => {}, { icon: 'save', important: true, disabled: Boolean(busy) })}${btn('Cancel', () => { editing = null; update(); }, { kind: 'text' })}</div></form>`;
}

function hostCard(hosts: Hosts, list: HostList, h: SavedHost, update: () => void): TemplateResult {
  if (editing?.id === h.id && hosts.edit) return card(html`<div class="host-head"><h2 class="md-typescale-title-large">Edit ${h.name}</h2></div>${editForm(hosts, h, update)}${outcome(h.id)}`);
  const active = list.active === h.id;
  const off = Boolean(busy);
  return card(html`<div class="host-head"><h2 class="md-typescale-title-large">${h.name}</h2>${active ? inUse : nothing}</div>
    <p><code>${h.url}</code></p>
    <p>${h.signedIn ? html`Signed in as <strong>${h.user}</strong>.` : say('Not signed in.')}${h.savedSignIn ? html` ${say('Stays signed in on this computer.')}` : nothing}</p>
    ${h.insecure ? html`<p class="host-warning">This address uses plain http, so your password and data cross the network unprotected. Use https outside a network you trust.</p>` : nothing}
    <div class="row">
      ${active ? nothing : btn('Use this host', () => run(h.id, () => hosts.select(h.id), `Using ${h.name}`, update), { kind: 'tonal', icon: 'lan', disabled: off })}
      ${btn('Test', () => run(h.id, () => hosts.test(h.id), '', update, false), { kind: 'tonal', icon: 'network_check', disabled: off })}
      ${h.signedIn
        ? btn('Sign out', () => run(h.id, () => hosts.signOut(h.id), 'Signed out', update), { kind: 'text', icon: 'logout', disabled: off })
        : btn('Sign in', () => run(h.id, () => hosts.signIn(h.id), 'Signed in', update), { kind: 'tonal', icon: 'login', disabled: off })}
      ${h.savedSignIn && hosts.copySignIn ? btn('Copy sign-in details', () => run(h.id, () => hosts.copySignIn!(h.id), '', update, false), { kind: 'text', icon: 'key', disabled: off }) : nothing}
      ${hosts.edit ? btn('Edit', () => { editing = { id: h.id, name: h.name, url: h.url }; update(); }, { kind: 'text', icon: 'edit', disabled: off }) : nothing}
      ${btn('Remove', async () => {
        if (await confirm(`Remove ${h.name}?`, 'The app forgets this address and signs out of it. Nothing on the host itself is deleted.', 'Remove')) await run(h.id, () => hosts.remove(h.id), 'Host removed', update);
      }, { kind: 'text', icon: 'delete', disabled: off })}
    </div>${phoneCode(h.url)}${outcome(h.id)}`);
}

function addCard(hosts: Hosts, update: () => void): TemplateResult {
  return card(html`<h2 class="md-typescale-title-large">Add a host</h2>
    <form class="account-form" @submit=${async (e: Event) => {
      e.preventDefault();
      if (await run('add', () => hosts.add({ name: name.trim(), url: url.trim() }), 'Host added', update)) { name = ''; url = ''; drafts.clear('connect'); update(); }
    }}>
      ${textField('Name', name, (v) => { name = v; }, { placeholder: 'Office server' })}
      ${textField('Address', url, (v) => { url = v; }, { placeholder: 'https://radicle.example.org:8080' })}
      <div class="row">${btn('Add host', () => {}, { kind: 'tonal', icon: 'add', disabled: Boolean(busy) })}${phone()?.scan ? btn('Scan its code', async () => { const got = await phone()!.scan!(); if (got) { url = got; update(); } }, { kind: 'text', icon: 'qr_code_scanner', disabled: Boolean(busy) }) : nothing}</div>
    </form>${outcome('add')}`);
}
