// Quick entries: wherever the app says a value belongs in Settings, the value can be set right there.
// Each writes the very same stored value as its Settings row.
import { html, nothing } from 'lit';
import { settings } from '../settings';
import { t } from '../i18n';
import { btn } from '../c';
import { toast, record, sound } from '../ui';
import { refresh } from '../load';
import { resetBridgeCache } from '../bridge';
import { validAddress } from './settings-items';
import { phone } from '../phone';

let draft: string | null = null;
let problem = '';

export function saveAddress(value: string): boolean {
  const v = value.trim();
  if (!validAddress(v)) { problem = t('quick.bad'); sound('invalid'); return false; }
  problem = '';
  draft = null;
  settings.set({ apiBase: v });
  record('setting', 'api address');
  toast(t('quick.saved'));
  return true;
}

function reload(): void {
  resetBridgeCache();
  refresh();
}

export function quickAddress(o: { retry?: boolean; sample?: boolean } = {}) {
  if (phone()) return html`<div class="row">${btn(t('nav.hosts'), () => { location.hash = '#/connect'; }, { kind: 'tonal', icon: 'lan' })}</div>`;
  return html`<form class="quick-add" data-quick="apiBase" @submit=${(e: Event) => {
      e.preventDefault();
      const input = (e.currentTarget as HTMLFormElement).querySelector('input')!;
      saveAddress(input.value);
      reload();
    }}>
    <label><span>${t('quick.address')}</span><input class="field mono" type="text" data-no-draft placeholder="https://" .value=${draft ?? settings.get().apiBase} @input=${(e: Event) => { draft = (e.target as HTMLInputElement).value; }}></label>
    <button type="submit" class="pill">${o.retry ? t('quick.saveTry') : t('quick.save')}</button>
    ${o.sample ? btn(t('quick.sample'), () => { settings.set({ demo: true }); record('setting', 'demo'); reload(); }, { kind: 'text' }) : nothing}
    ${problem ? html`<p class="regex-error" role="alert">${problem}</p>` : nothing}
  </form>`;
}
