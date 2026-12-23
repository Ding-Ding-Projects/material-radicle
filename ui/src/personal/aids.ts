// The strip that the focus aids add above the page: how long you have been here, your one next
// thing, and a gentle, dismissible nudge. Nothing is scored and nothing is hidden.
import { html, nothing, TemplateResult } from 'lit';
import { createStore, obj, text, num } from './store';
import { settings } from '../settings';
import { history } from '../history';
import { notifications } from '../notifications';
import { tp } from '../i18n';
import { btn } from '../c';

export const aids = createStore<{ next: string; snoozedUntil: number }>('material-radicle.aids.v1', (raw) => ({ next: text(obj(raw).next, '', 200), snoozedUntil: num(obj(raw).snoozedUntil, 0, 1e15, 0) }));
const started = Date.now();
export const SNOOZE = 24 * 3600_000;
export const STALE = 24 * 3600_000;

export const minutes = (ms: number) => { const m = Math.max(0, Math.floor(ms / 60_000)); return m < 60 ? tp(`${m} min`, `${m} 分鐘`) : tp(`${Math.floor(m / 60)} h ${m % 60} min`, `${Math.floor(m / 60)} 個鐘 ${m % 60} 分`); };

/** Something that has waited a day without being looked at, or nothing. */
export function nudge(now = Date.now()): { label: string; href: string } | null {
  if (now < aids.get().snoozedUntil) return null;
  const old = notifications.all().filter((n) => !n.read && now - n.at >= STALE);
  return old.length ? { label: old[old.length - 1].title, href: '#/notifications' } : null;
}

export function aidStrip(update: () => void, now = Date.now()): TemplateResult | typeof nothing {
  const a = settings.effective().adhd;
  if (!a.timeAwareness && !a.oneThing && !a.momentum) return nothing;
  const changed = history.all()[0]?.at;
  const waiting = a.momentum ? nudge(now) : null;
  const next = aids.get().next;
  return html`<aside class="aid-strip" aria-label=${tp('Focus aids', '專注輔助')}>
    ${a.timeAwareness ? html`<span>${tp('Here for', '開咗')} ${minutes(now - started)}${changed ? html` · ${tp('last change', '上次改動')} ${minutes(now - changed)} ${tp('ago', '前')}` : nothing}</span>` : nothing}
    ${a.oneThing ? html`<label class="one-thing">${tp('One next thing', '下一件事')} <input maxlength="200" .value=${next} placeholder=${tp('What is it?', '係乜？')} @change=${(e: Event) => { aids.update((x) => ({ ...x, next: (e.target as HTMLInputElement).value })); update(); }}></label>
      ${next ? btn(tp('Done', '做完'), () => { aids.update((x) => ({ ...x, next: '' })); update(); }, { kind: 'text' }) : nothing}` : nothing}
    ${waiting ? html`<span class="nudge">${tp('Still waiting when you are ready', '等緊你有空')}: <a href=${waiting.href}>${waiting.label}</a> ${btn(tp('Not now', '遲啲先'), () => { aids.update((x) => ({ ...x, snoozedUntil: now + SNOOZE })); update(); }, { kind: 'text' })}</span>` : nothing}
  </aside>`;
}
