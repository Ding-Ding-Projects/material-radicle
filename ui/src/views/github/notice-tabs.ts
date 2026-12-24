// The two lists of notifications: the ones from your server and the ones the app made itself.
import { nothing, TemplateResult } from 'lit';
import { icon } from '../../c';
import { html } from '../../words';
import { bi, hub } from './l';

export function noticeTabs(current: 'inbox' | 'notifications'): TemplateResult | typeof nothing {
  if (!hub()) return nothing;
  const tabs = [['inbox', 'inbox', bi('From repositories', '嚟自倉庫')], ['notifications', 'devices', bi('App activity', '程式動態')]];
  return html`<nav class="sub-tabs" aria-label=${bi('Notification lists', '通知清單')}>${tabs.map(([id, ic, label]) => html`<a href="#/${id}" class=${current === id ? 'active' : ''} aria-current=${current === id ? 'page' : nothing}>${icon(ic)}${label}</a>`)}</nav>`;
}
