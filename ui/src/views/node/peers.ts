// The node itself: running state, start and stop, peers, routing and inventory.
import { zh } from '../../cantonese';
import { nothing } from 'lit';
import { btn, textField } from '../../c';
import { canAct } from '../../bridge';
import { confirm, toast } from '../../ui';
import { empty } from '../parts';
import { parseStatus, parseSessions, parseRouting, parseRids, parseRunning } from '../../parse/network';
import { runBridge } from '../../bridge';
import { load } from '../../load';
import { act, copyValue, hostData, panel, redraw, reload, whyNoHost, original } from './shared';
import { html, say } from '../../words';

let address = '';
const ADDRESS = /^z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}@[A-Za-z0-9.\-:[\]]{1,255}:\d{1,5}$/;
const repoLink = (rid: string) => html`<a href="#/repo/${encodeURIComponent(rid)}/source"><code>${rid}</code></a>`;

export async function connect() {
  if (!ADDRESS.test(address)) { toast('An address looks like z6Mk…@seed.example.org:8776.', { tone: 'error' }); return; }
  if (await act({ op: 'node-connect', address }, 'Connecting', 'sessions')) { address = ''; redraw(); }
}

export const startNode = () => act({ op: 'node-start' }, say('Node started'), 'status', 'sessions', 'self');

export async function stopNode() {
  if (!(await confirm(say('Stop the node?'), say('All peer connections close. Nothing is fetched or announced until you start it again.'), say('Stop node')))) return;
  await act({ op: 'node-stop' }, say('Node stopped'), 'status', 'sessions', 'self');
}

function stateCard() {
  if (!canAct()) return panel(say('Node'), say('Whether your node runs.'), whyNoHost());
  // `rad node status` can exit with an error when the node is stopped, so both outcomes are read.
  return panel(say('Node'), '', load('people:status', () => runBridge({ op: 'status' }), (r) => {
    const text = `${r.output}\n${r.error ?? ''}`;
    const s = r.ok ? parseStatus(text) : { state: parseRunning(text), nid: '', listening: '' };
    return html`<p class="node-state" role="status"><span class="badge ${s.state === 'running' ? 'state-open' : 'state-closed'}">${say(s.state)}</span>
        ${s.state === 'running' ? say('Your node is online.') : s.state === 'stopped' ? say('Your node is not running.') : r.ok ? say('rad did not say clearly. See the original text.') : say`The state could not be read: ${r.error}`}</p>
      ${s.nid ? html`<p>${copyValue(s.nid, say('node id'))}</p>` : nothing}
      ${s.listening ? html`<p>Listening for connections on <code>${s.listening}</code></p>` : nothing}
      <div class="row">${s.state !== 'running' ? btn(say('Start node'), startNode, { icon: 'play_arrow' }) : nothing}
        ${s.state !== 'stopped' ? btn(say('Stop node'), () => stopNode(), { kind: 'outlined', icon: 'stop' }) : nothing}
        ${btn('Check again', () => reload('status'), { kind: 'text', icon: 'refresh' })}</div>
      ${original(r.output)}`;
  }));
}

function sessions(output: string) {
  const list = parseSessions(output);
  if (!list.length) return output.trim() ? html`<p class="help" role="note">No peers could be read into a table. See the original text.</p>` : empty(say('No peers yet.'), 'link_off');
  return html`<div class="table-wrap"><table class="data-table stack"><caption class="sr-only">Connected peers</caption>
    <thead><tr><th scope="col">Node</th><th scope="col">Address</th><th scope="col">State</th><th scope="col">Direction</th><th scope="col">For</th></tr></thead>
    <tbody>${list.map((s) => html`<tr><td data-label="Node">${copyValue(s.nid, say('node id'))}</td><td data-label="Address"><code>${s.address || 'unknown'}</code></td>
      <td data-label="State"><span class="badge ${s.state === 'connected' ? 'state-open' : 'state-closed'}">${say(s.state)}</span></td>
      <td data-label="Direction">${say(s.direction || 'unknown')}</td><td data-label="For">${s.since || say('unknown')}</td></tr>`)}</tbody></table></div>`;
}

function routing(output: string) {
  const list = parseRouting(output);
  if (!list.length) return output.trim() ? html`<p class="help" role="note">No routes could be read into a table. See the original text.</p>` : empty('The routing table is empty.', 'route');
  return html`<div class="table-wrap"><table class="data-table stack"><caption class="sr-only">Routing table</caption>
    <thead><tr><th scope="col">Repository</th><th scope="col">Seeded by node</th></tr></thead>
    <tbody>${list.map((r) => html`<tr><td data-label="Repository">${repoLink(r.rid)}</td><td data-label="Seeded by node">${copyValue(r.nid, say('node id'))}</td></tr>`)}</tbody></table></div>`;
}

function inventory(output: string) {
  const list = parseRids(output);
  if (!list.length) return output.trim() ? html`<p class="help" role="note">No repository ids were found. See the original text.</p>` : empty(say('Your node holds no repositories yet.'), 'inventory_2');
  return html`<ul class="rows">${list.map((rid) => html`<li>${repoLink(rid)}</li>`)}</ul>`;
}

const plainText = (output: string) => html`<pre class="cli-output" tabindex="0">${output || zh('Nothing to show.')}</pre>`;
const localRepos = () => load('people:ls', () => runBridge({ op: 'ls' }), (r) => plainText(r.ok ? r.output : `That did not work: ${r.error}`));

export function connectForm(label = say('Peer address'), button = 'Connect') {
  return html`<form class="row" @submit=${(e: Event) => { e.preventDefault(); void connect(); }}>
    ${textField(label, address, (v) => (address = v.trim()), { placeholder: 'z6Mk…@seed.example.org:8776' })}
    ${btn(button, () => connect(), { kind: 'tonal', icon: 'link', disabled: !canAct() })}</form>`;
}

export function overviewSection() {
  return html`${stateCard()}
    ${panel(say('Connected peers'), say('Every session your node has open with another node.'), html`
      ${connectForm()}
      ${hostData('sessions', { op: 'node-sessions' }, sessions)}`, 'sessions')}
    ${extraPanels()}`;
}

/** The panels below the connections; "Your server" keeps them in one closed group. */
export function extraPanels() {
  return html`${panel('Routing table', say('Which nodes seed which repositories, as far as your node knows.'), hostData('routing', { op: 'node-routing' }, routing), 'routing')}
    ${panel('Inventory', say('Repositories your node announces that it holds.'), hostData('inventory', { op: 'node-inventory' }, inventory), 'inventory')}
    ${panel('Local repositories', 'What is in local storage (rad ls).', canAct() ? localRepos() : whyNoHost(), 'ls')}
    ${panel(say('Where Radicle keeps data'), say('The folder with keys, storage and the node database (rad path).'), canAct() ? load('people:path', () => runBridge({ op: 'path' }), (r) => r.ok ? copyValue(r.output.trim(), 'folder path') : html`<p>That did not work: ${r.error}</p>`) : whyNoHost(), 'path')}`;
}
