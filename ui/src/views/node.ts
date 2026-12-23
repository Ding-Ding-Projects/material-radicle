import { html, nothing } from 'lit';
import { api } from '../api';
import { load } from '../load';
import { t } from '../i18n';
import { btn, textField, disabledWhy } from '../c';
import { pageHeader, card, idChip, empty } from './parts';
import { bridgeAvailable, runBridge, WHY_NO_BRIDGE } from '../bridge';
import { toast } from '../ui';
import { cliPanel } from './cli';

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
    ${btn('Connect', async () => { const r = await runBridge({ op: 'node-connect', address: connectAddr }); toast(r.ok ? 'Connected' : `Could not connect: ${r.error ?? r.output}`, { tone: r.ok ? 'info' : 'error' }); }, { kind: 'tonal', icon: 'link', disabled: !canAct, why: WHY_NO_BRIDGE })}</form>
    <div class="row">${btn('Start node', async () => { const r = await runBridge({ op: 'node-start' }); toast(r.ok ? 'Node started' : `${r.error ?? r.output}`, { tone: r.ok ? 'info' : 'error' }); }, { kind: 'text', icon: 'play_arrow', disabled: !canAct, why: WHY_NO_BRIDGE })}
    ${btn('Stop node', async () => { const r = await runBridge({ op: 'node-stop' }); toast(r.ok ? 'Node stopped' : `${r.error ?? r.output}`, { tone: r.ok ? 'info' : 'error' }); }, { kind: 'text', icon: 'stop', disabled: !canAct, why: WHY_NO_BRIDGE })}</div>`)}
  <div class="grid">
    ${cliPanel('Live events', 'What your node did in the last few seconds: connections, fetches and announcements.', { op: 'node-events', seconds: 5 } as any, canAct, 'events')}
    ${cliPanel('Node status', 'Whether your node runs, and how many peers it has.', { op: 'status' }, canAct, 'status')}
    ${cliPanel('Connected peers', 'Every session your node has open with another node.', { op: 'node-sessions' }, canAct, 'sessions')}
    ${cliPanel('Routing table', 'Which nodes seed which repositories, as far as your node knows.', { op: 'node-routing' }, canAct, 'routing')}
    ${cliPanel('Inventory', 'Repositories your node holds.', { op: 'node-inventory' }, canAct, 'inventory')}
    ${cliPanel('Node configuration', 'Seeding policy, addresses and limits.', { op: 'node-config' }, canAct, 'nodeconfig')}
    ${cliPanel('Node logs', 'The newest lines your node wrote.', { op: 'node-logs' }, canAct, 'logs')}
    ${cliPanel('Local repositories', 'Repositories in local storage (rad ls).', { op: 'ls' }, canAct, 'ls')}
    ${cliPanel('Where Radicle keeps data', 'Folder of keys, storage and the node database (rad path).', { op: 'path' }, canAct, 'path')}
  </div>`;
}
let connectAddr = '';

let followNid = '';
let followAlias = '';
let blockTarget = '';
export function identityView() {
  return html`${pageHeader(t('nav.identity'), 'Your Radicle identity: your DID, your node id and the alias other people see.')}
    ${card(html`<h2 class="md-typescale-title-large">Follow a person</h2><p class="help">Following means your node fetches what they publish.</p><form class="row" @submit=${(e: Event) => e.preventDefault()}>
      ${textField('Node id', followNid, (v) => (followNid = v.trim()), { placeholder: 'z6Mk…' })}${textField('Alias (optional)', followAlias, (v) => (followAlias = v.trim()))}
      ${btn('Follow', async () => { const r = await runBridge({ op: 'follow', nid: followNid, alias: followAlias || undefined }); toast(r.ok ? 'Following' : `${r.error ?? r.output}`, { tone: r.ok ? 'info' : 'error' }); }, { icon: 'person_add', disabled: !canAct, why: WHY_NO_BRIDGE })}
      ${btn('Unfollow', async () => { const r = await runBridge({ op: 'unfollow', nid: followNid }); toast(r.ok ? 'Unfollowed' : `${r.error ?? r.output}`, { tone: r.ok ? 'info' : 'error' }); }, { kind: 'text', disabled: !canAct, why: WHY_NO_BRIDGE })}</form>
      <h3 class="md-typescale-title-medium">Block</h3><form class="row" @submit=${(e: Event) => e.preventDefault()}>${textField('Node id or repository id', blockTarget, (v) => (blockTarget = v.trim()))}
      ${btn('Block', async () => { const r = await runBridge({ op: 'block', target: blockTarget }); toast(r.ok ? 'Blocked' : `${r.error ?? r.output}`, { tone: r.ok ? 'info' : 'error' }); }, { kind: 'outlined', icon: 'block', disabled: !canAct, why: WHY_NO_BRIDGE })}</form>`)}
    ${cliPanel('Configuration', 'Your Radicle settings (rad config).', { op: 'config' }, canAct, 'config')}
    ${load('bridge:self', async () => (await bridgeAvailable()) ? runBridge({ op: 'self' }) : null, (r) => r ? card(html`<pre class="cli-output">${r.ok ? r.output : r.error}</pre>`)
      : card(html`<p>Your identity lives on the machine that runs your node.</p>${disabledWhy(WHY_NO_BRIDGE)}<p>On that machine, run <code>rad self</code> to see it, or <code>rad auth</code> to create one.</p>`))}`;
}

export function inboxView() {
  return html`${pageHeader(t('nav.inbox'), 'Notifications from repositories you follow: new issues, comments, patches and reviews.')}
    ${load('bridge:inbox', async () => (await bridgeAvailable()) ? runBridge({ op: 'inbox' }) : null, (r) => r ? (r.ok && r.output.trim() ? card(html`<pre class="cli-output">${r.output}</pre>`) : empty('Your inbox is empty.', 'mark_email_read'))
      : card(html`<p>The inbox reads notifications from your own node.</p>${disabledWhy(WHY_NO_BRIDGE)}`))}`;
}
