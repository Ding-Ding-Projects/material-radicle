import { html, nothing } from 'lit';
import { api } from '../api';
import { load } from '../load';
import { t } from '../i18n';
import { btn, textField, disabledWhy } from '../c';
import { pageHeader, card, idChip, empty } from './parts';
import { bridgeAvailable, runBridge, WHY_NO_BRIDGE } from '../bridge';
import { toast } from '../ui';

let lookup = '';
let shown = '';
let canAct = false;
bridgeAvailable().then((v) => (canAct = v));

export function nodesView(update: () => void) {
  return html`${pageHeader(t('nav.nodes'), 'Look up any Radicle node by its id to see what it seeds, or connect your node to a peer.')}
  ${card(html`<form class="row" @submit=${(e: Event) => { e.preventDefault(); shown = lookup.trim(); update(); }}>
    ${textField('Node id', lookup, (v) => { lookup = v; }, { placeholder: 'z6Mk…', supporting: 'The id starts with z6Mk. Your own is on the Home page.' })}
    ${btn('Look up', () => { shown = lookup.trim(); update(); }, { icon: 'search', important: true })}</form>`)}
  ${shown ? load(`peer:${shown}`, async () => ({ info: await api.peer(shown), inv: await api.inventory(shown).catch(() => [] as string[]) }), ({ info, inv }) => card(html`
    <h2 class="md-typescale-title-large">${info?.alias ?? 'Node'}</h2><p>${idChip(shown, 'Node id')}</p>
    ${info?.agent ? html`<p>Software: ${info.agent}</p>` : nothing}
    <h3 class="md-typescale-title-medium">Repositories it seeds (${inv.length})</h3>
    ${inv.length ? html`<ul class="link-list">${inv.map((rid) => html`<li><a href="#/repo/${encodeURIComponent(rid)}/source"><code>${rid}</code></a></li>`)}</ul>` : html`<p>None known to this node.</p>`}`)) : nothing}
  ${card(html`<h2 class="md-typescale-title-large">Connect to a peer</h2>
    <p>Give an address like <code>z6Mk…@seed.example.org:8776</code>.</p>
    <form class="row" @submit=${(e: Event) => e.preventDefault()}>${textField('Peer address', connectAddr, (v) => (connectAddr = v))}
    ${btn('Connect', async () => { const r = await runBridge({ op: 'node-connect', address: connectAddr }); toast(r.ok ? 'Connected' : `Could not connect: ${r.error ?? r.output}`, { tone: r.ok ? 'info' : 'error' }); }, { kind: 'tonal', icon: 'link', disabled: !canAct, why: WHY_NO_BRIDGE })}</form>`)}`;
}
let connectAddr = '';

export function identityView() {
  return html`${pageHeader(t('nav.identity'), 'Your Radicle identity: your DID, your node id and the alias other people see.')}
    ${load('bridge:self', async () => (await bridgeAvailable()) ? runBridge({ op: 'self' }) : null, (r) => r ? card(html`<pre class="cli-output">${r.ok ? r.output : r.error}</pre>`)
      : card(html`<p>Your identity lives on the machine that runs your node.</p>${disabledWhy(WHY_NO_BRIDGE)}<p>On that machine, run <code>rad self</code> to see it, or <code>rad auth</code> to create one.</p>`))}`;
}

export function inboxView() {
  return html`${pageHeader(t('nav.inbox'), 'Notifications from repositories you follow: new issues, comments, patches and reviews.')}
    ${load('bridge:inbox', async () => (await bridgeAvailable()) ? runBridge({ op: 'inbox' }) : null, (r) => r ? (r.ok && r.output.trim() ? card(html`<pre class="cli-output">${r.output}</pre>`) : empty('Your inbox is empty.', 'mark_email_read'))
      : card(html`<p>The inbox reads notifications from your own node.</p>${disabledWhy(WHY_NO_BRIDGE)}`))}`;
}
