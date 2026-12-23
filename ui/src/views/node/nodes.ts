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

const SECTIONS = {
  overview: ['Node and peers', overviewSection],
  policies: ['Policies', policiesSection],
  activity: ['Activity', activitySection],
  config: ['Configuration', configSection],
  lookup: ['Look up', lookupSection],
} as const;
export type Section = keyof typeof SECTIONS;
let current: Section = 'overview';

export function showSection(s: Section): void { current = s; }

export function nodesView(update: () => void) {
  return html`${pageHeader(t('nav.nodes'), say('Your node, who it talks to, what it follows and seeds, and how it is set up.'))}
    <div class="row section-picker" role="group" aria-label="Node page sections">${(Object.keys(SECTIONS) as Section[]).map((id) => chip(say(SECTIONS[id][0]), id === current, () => { current = id; update(); }))}</div>
    ${SECTIONS[current][1]()}`;
}
