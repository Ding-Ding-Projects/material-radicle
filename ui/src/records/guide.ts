// The small information button. It opens a panel beside its control with an explanation, steps,
// an example and, where useful, a box to try things in that changes nothing real.
import { render, nothing } from 'lit';
import { html } from '../words';
import { t } from '../i18n';

export interface Guide { text: string; steps?: string[]; example?: string; tryOut?: { label: string; check: (value: string) => string } }
let count = 0;

export function toggleGuide(button: HTMLElement, guide: Guide): void {
  const open = button.getAttribute('aria-controls');
  if (open && document.getElementById(open)) { close(button); return; }
  const host = document.createElement('div');
  host.id = `guide-${++count}`;
  host.className = 'guide-panel';
  host.setAttribute('role', 'note');
  let tried = '';
  const draw = () => render(html`<p>${guide.text}</p>
    ${guide.steps ? html`<ol>${guide.steps.map((s) => html`<li>${s}</li>`)}</ol>` : nothing}
    ${guide.example ? html`<p>${t('guide.example')} <code>${guide.example}</code></p>` : nothing}
    ${guide.tryOut ? html`<label class="plain-field"><span>${guide.tryOut.label}</span><input data-no-draft .value=${tried} @input=${(e: Event) => { tried = (e.target as HTMLInputElement).value; draw(); }}></label>
      <p role="status">${tried ? guide.tryOut.check(tried) : t('guide.try.hint')}</p>
      <button type="button" class="plain-btn" @click=${() => { tried = ''; draw(); }}>${t('guide.reset')}</button>` : nothing}
    <button type="button" class="plain-btn" @click=${() => close(button)}>${t('action.close')}</button>`, host);
  draw();
  host.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(button); } });
  button.after(host);
  button.setAttribute('aria-expanded', 'true');
  button.setAttribute('aria-controls', host.id);
}

function close(button: HTMLElement): void {
  document.getElementById(button.getAttribute('aria-controls') ?? '')?.remove();
  button.setAttribute('aria-expanded', 'false');
  button.removeAttribute('aria-controls');
  button.focus();
}
