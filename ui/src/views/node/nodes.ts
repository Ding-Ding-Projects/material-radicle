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
let current: Section = 'overview';

export function showSection(s: Section): void { current = s; }

export function nodesView(update: () => void) {
  return html`${pageHeader(t('nav.nodes'), say('Your node, who it talks to, what it follows and seeds, and how it is set up.'))}
    <div class="row section-picker ${hub() ? 'hub-sections' : ''}" role="group" aria-label="Node page sections">${(Object.keys(SECTIONS) as Section[]).map((id) => chip(hub() ? bi(...GITHUB[id]) : say(SECTIONS[id][0]), id === current, () => { current = id; update(); }))}</div>
    ${SECTIONS[current][1]()}`;
}
