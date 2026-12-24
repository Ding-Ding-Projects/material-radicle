import { html } from '../../words';
import { TemplateResult } from 'lit';
import { t } from '../../i18n';
import { icon, progress } from '../../c';
import { pageHeader } from '../parts';
import { TOOLS, Tool } from './registry';

const loaded = new Map<string, Awaited<ReturnType<Tool['load']>> | 'loading' | Error>();

export function toolsView(params: string[], draw: () => void): TemplateResult {
  const tool = TOOLS.find((x) => x.id === params[0]);
  if (!tool) {
    return html`${pageHeader(t('nav.tools'), t('tools.subtitle'))}
    <ul class="tool-list">${TOOLS.map((x) => html`<li><a href="#/tools/${x.id}">${icon(x.icon)}<span><strong>${t(x.titleKey)}</strong><small>${t(`${x.titleKey}.about`)}</small></span></a></li>`)}</ul>`;
  }
  const module = loaded.get(tool.id);
  if (!module) {
    loaded.set(tool.id, 'loading');
    tool.load().then((m) => { loaded.set(tool.id, m); draw(); }, (e) => { loaded.set(tool.id, e); draw(); });
  }
  if (module instanceof Error) return html`<p role="alert">${module.message}</p>`;
  if (!module || module === 'loading') return html`<div class="loading" aria-busy="true">${progress()}<p>${t('loading')}…</p></div>`;
  return module.view(params.slice(1), draw);
}
