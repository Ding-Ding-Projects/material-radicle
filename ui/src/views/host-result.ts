// The full screen shown when starting a host succeeds or fails.
import { html, nothing } from 'lit';
import { openModal } from '../modal';
import { t } from '../i18n';
import { btn } from '../c';

export function showHostResult(r: { ok: boolean; url?: string; error?: string; retry?: () => void }): void {
  openModal((m) => html`<div class="result-body ${r.ok ? 'ok' : 'bad'}">
    <span class="result-mark" aria-hidden="true">${r.ok ? '✓' : '!'}</span>
    <h2>${r.ok ? t('result.ok') : t('result.fail')}</h2>
    ${r.ok && r.url ? html`<p><code>${r.url}</code></p>` : nothing}
    <p>${r.ok ? t('result.ok.body') : r.error}</p>
    <div class="row">${r.ok
      ? html`${r.url ? btn(t('result.owner'), () => { window.open(r.url, '_blank', 'noopener'); m.close(); }, { important: true, icon: 'person_add' }) : nothing}${btn(t('result.later'), () => m.close(), { kind: 'text' })}`
      : html`${r.retry ? btn(t('result.retry'), () => { m.close(); r.retry!(); }, { important: true, icon: 'refresh' }) : nothing}${btn(t('result.close'), () => m.close(), { kind: 'text' })}`}</div>
  </div>`, { label: r.ok ? t('result.ok') : t('result.fail'), className: 'result-screen', alert: !r.ok });
}
