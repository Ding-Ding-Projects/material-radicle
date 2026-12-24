// What the node has been doing: recent events and its log.
import { nothing } from 'lit';
import { select } from '../../c';
import { empty } from '../parts';
import { newSearch, searchBox, matcher } from '../search';
import { parseEvents, parseLogs, filterLogs, LEVELS, Level } from '../../parse/activity';
import { hostData, panel, redraw } from './shared';
import { html, say } from '../../words';

let level: Level | 'all' = 'all';
const search = newSearch();

function events(output: string) {
  const list = parseEvents(output);
  if (!list.length) return empty('Nothing happened while we listened. Refresh to listen again.', 'bolt');
  return html`<ol class="rows feed">${list.map((e) => html`<li>${e.kind
    ? html`<strong>${e.kind}</strong><dl class="facts">${e.details.map(([k, v]) => html`<dt>${k}</dt><dd><code>${v}</code></dd>`)}</dl>`
    : html`<code>${e.text}</code>`}</li>`)}</ol>`;
}

function logs(output: string) {
  const all = parseLogs(output);
  if (!all.length) return empty('The log is empty.', 'article');
  const m = matcher(search);
  const list = filterLogs(all, level, m.test);
  return html`<div class="row">
      ${select('Level', level, [['all', 'All levels'], ...LEVELS.map((l): [string, string] => [l, l === 'ERROR' ? 'Errors only' : `${l} and worse`])], (v) => { level = v as Level | 'all'; redraw(); })}
    </div>
    ${searchBox('Search the log', search, redraw)}
    <p class="help" role="status">${list.length} of ${all.length} lines, newest last.</p>
    ${list.length ? html`<ol class="rows log" tabindex="0" aria-label="Node log">${list.map((e) => html`<li class="log-${e.level.toLowerCase()}" data-user-text>
      ${e.level ? html`<span class="log-level">${e.level}</span> <time datetime=${e.time}>${e.time.slice(11, 19)}</time> <span class="muted">${e.target}</span>` : nothing}
      <span class="log-message">${e.message}</span></li>`)}</ol>` : html`<p>No line matches.</p>`}`;
}

export function activitySection() {
  return html`${panel('Live events', 'Listens for five seconds: connections, fetches and announcements.', hostData('events', { op: 'node-events', seconds: 5 }, events), 'events')}
    ${panel(say('Node log'), say('The newest lines your node wrote.'), hostData('logs', { op: 'node-logs' }, logs), 'logs')}`;
}
