import { look, PUBLIC_SERVERS } from './explore';
import { publicView } from '../api';
import { nothing } from 'lit';
import { api, apiBase, isDemo, RepoSummary } from '../api';
import { load } from '../load';
import { meterCard } from '../meter/view';
import { t } from '../i18n';
import { btn } from '../c';
import { card, idChip, pageHeader } from './parts';
import { go } from '../router';
import { jobs } from '../jobs';
import { liveChart } from './chart';
import { canAct } from '../bridge';
import { parseInbox } from '../parse/inbox';
import { hostData, panel } from './node/shared';
import { html, say } from '../words';
import { hub } from './github/l';
import { safeFact, safePanel } from './copies/view';
import { dashboard } from './github/dashboard';

function inboxSummary(output: string) {
  const inbox = parseInbox(output);
  const text = inbox.empty ? say('Your inbox is empty.') : inbox.total ? say`${inbox.unread} unread of ${inbox.total} notifications.` : say('There are notifications. Open the inbox to read them.');
  return html`<p>${text}</p><div class="row">${btn(say('Open inbox'), () => go('inbox'), { kind: 'tonal', icon: 'inbox' })}</div>`;
}

/** For someone with no host yet: the public network to look around, so the app is never empty. */
function firstLook() {
  if (canAct() || isDemo() || publicView()) return nothing;
  return card(html`<h2 class="md-typescale-title-large">${say('New here? Look around the public network')}</h2>
    <p class="help">${say('Read public repositories on a Radicle server right away. To make your own, connect a host or set one up.')}</p>
    <div class="row">${btn(say('Look around'), () => look(PUBLIC_SERVERS[0].url), { icon: 'travel_explore', kind: 'tonal' })}${btn(say('Open a Radicle link'), () => { location.hash = '#/explore'; }, { kind: 'text', icon: 'link' })}</div>`, 'first-look');
}

export function homeView(update: () => void) {
  if (hub()) return html`${firstLook()}${dashboard(serverDetails(), update, safePanel())}`;
  return html`${pageHeader(t('home.title'), html`${t('home.connected')} <code>${isDemo() ? 'demo data' : apiBase() || location.origin}</code>`,
    html`${btn(t('empty.browse'), () => go('repos'), { icon: 'folder_open', important: true })}${btn(say('Node settings'), () => go('settings', 'connection'), { kind: 'tonal', icon: 'tune' })}`)}
  ${firstLook()}
  ${safePanel()}
  ${serverDetails()}`;
}

function serverDetails() {
  return html`<div class="home-grid">
    ${load('home:node', async () => ({ node: await api.node(), root: await api.root(), stats: await api.stats() }), ({ node, root, stats }) => card(html`
      <div class="node-head"><h2 class="node-name">${node.alias ?? say('Unnamed node')}</h2><span class="badge state-${node.state === 'running' ? 'open' : 'closed'}">${say(node.state ?? 'unknown')}</span></div>
      <dl class="tiles">
        <div class="wide"><dt>Node id</dt><dd>${idChip(node.id, say('Node id'))}</dd></div>
        <div><dt>${say('Repositories')}</dt><dd class="big">${stats.repos}</dd></div>
        <div><dt>HTTP service</dt><dd>${root.service ?? 'radicle-httpd'} ${root.version ?? ''}</dd></div>
        <div><dt>${say('Seeding policy')}</dt><dd>${node.seedingPolicy ? say(node.seedingPolicy) : say('not shared by this node')}</dd></div>
        ${safeFact() ? html`<div><dt>${t('safe.fact')}</dt><dd>${safeFact()}</dd></div>` : nothing}
        ${node.externalAddresses.length ? html`<div class="wide"><dt>Addresses</dt><dd>${node.externalAddresses.map((a) => html`<code>${a}</code> `)}</dd></div>` : nothing}
      </dl>`, 'node-card'))}
    ${card(html`<h2 class="md-typescale-title-large">Response times</h2><p class="help">How long this node takes to answer, live, in milliseconds.</p>${liveChart(() => {
      const done = jobs.all().filter((j) => j.kind === 'Fetch' && j.ended).slice(0, 40).reverse();
      return done.map((j) => ({ at: j.ended!, v: j.ended! - j.started }));
    })}`, 'chart-card')}
    ${meterCard()}
    ${canAct() ? panel(say('Inbox'), '', hostData('inbox', { op: 'inbox' }, inboxSummary), 'inbox') : nothing}
    ${load('home:pinned', () => api.repos('pinned').catch(() => api.repos('all')), (repos: RepoSummary[]) => card(html`
      <h2 class="md-typescale-title-large">${say('Pinned repositories')}</h2>
      ${repos.length ? html`<ul class="link-list">${repos.slice(0, 8).map((r) => html`<li><a href="#/repo/${encodeURIComponent(r.rid)}/source">${r.name}</a><span class="muted">${r.description}</span></li>`)}</ul>` : html`<p>${t('empty.repos')}</p>`}`, 'pinned-card'))}
    ${card(html`<h2 class="md-typescale-title-large">${say('Get started with Radicle')}</h2>
      <ol class="steps">
        <li>${say('Get a host:')} <a href="#/connect">${say('connect one or set one up')}</a>. ${say('It installs Radicle and makes your key for you.')}</li>
        <li>${say('Make your own repository:')} <a href="#/git/new">${say('New repository')}</a></li>
        <li>${say('Get someone else\'s:')} <a href="#/explore">${say('Look around')}</a> ${say('and press Clone.')}</li>
        <li>${say('Send it out:')} ${say('press Upload on its page.')}</li>
      </ol>`, 'start-card')}
  </div>`;
}
