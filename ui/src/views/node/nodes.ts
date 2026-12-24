// The Nodes page: one section at a time, so only what is on screen is asked of the node.
import { chip } from '../../c';
import { pageHeader } from '../parts';
import { t } from '../../i18n';
import { overviewSection } from './peers';
import { policiesSection } from './policies';
import { activitySection } from './activity';
import { configSection } from './config';
import { lookupSection } from './lookup';
import { html, say } from '../../words';
import { bi, hub } from '../github/l';
import { serverHeaderActions, serverOverview } from '../github/server';

const SECTIONS = {
  overview: ['Node and peers', overviewSection],
  policies: ['Policies', policiesSection],
  activity: ['Activity', activitySection],
  config: ['Configuration', configSection],
  lookup: ['Look up', lookupSection],
} as const;
const GITHUB: Record<keyof typeof SECTIONS, [string, string]> = {
  overview: ['Overview', '概覽'], policies: ['Following and blocked', '追蹤同封鎖'], activity: ['Activity', '動態'], config: ['Advanced', '進階'], lookup: ['Look up', '查詢'],
};
export type Section = keyof typeof SECTIONS;
const HUB_ORDER: Section[] = ['overview', 'policies', 'activity', 'lookup', 'config'];
let current: Section = 'overview';

export function showSection(s: Section): void { current = s; }

export function nodesView(update: () => void) {
  return html`${hub()
    ? pageHeader(bi('Your server', '你嘅伺服器'), bi('It keeps your repositories and shares them with other servers.', '幫你收住倉庫，再分享俾其他伺服器。'), serverHeaderActions())
    : pageHeader(t('nav.nodes'), say('Your node, who it talks to, what it follows and seeds, and how it is set up.'))}
    ${hub()
      ? html`<div class="sub-tabs hub-sections" role="group" aria-label="Node page sections">${HUB_ORDER.map((id) => html`<button type="button" class=${id === current ? 'active' : ''} aria-pressed=${id === current} @click=${() => { current = id; update(); }}>${bi(...GITHUB[id])}</button>`)}</div>`
      : html`<div class="row section-picker" role="group" aria-label="Node page sections">${(Object.keys(SECTIONS) as Section[]).map((id) => chip(say(SECTIONS[id][0]), id === current, () => { current = id; update(); }))}</div>`}
    ${hub() && current === 'overview' ? serverOverview() : SECTIONS[current][1]()}`;
}
