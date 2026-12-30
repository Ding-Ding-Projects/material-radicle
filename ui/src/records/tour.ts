// The tour: a small coach card beside the real control, one step at a time.
import { render, nothing } from 'lit';
import { html } from '../words';
import { settings } from '../settings';
import { t, tf } from '../i18n';

/** A step points at a control. Its words come from the word list by key, or are given. */
export interface TourStep { hash: string; target: string; key: string; title?: () => string; body?: () => string }
export const TOUR: TourStep[] = [
  { hash: '#/home', target: '.rail', key: 'nav' },
  { hash: '#/home', target: '.palette-btn', key: 'search' },
  { hash: '#/home', target: '.bell', key: 'notices' },
  { hash: '#/history', target: '#content', key: 'history' },
  { hash: '#/help', target: '#content', key: 'help' },
];

let steps = TOUR;
/** The website and the deploy app bring their own steps. */
export const setTour = (list: TourStep[]): void => { steps = list; };

let host: HTMLElement | null = null;
let ring: HTMLElement | null = null;
let index = 0;
let before: HTMLElement | null = null;

export function endTour(finished = false): void {
  host?.remove(); ring?.remove(); host = ring = null;
  removeEventListener('keydown', onKey);
  settings.set({ tourStep: finished ? 0 : index, tourDone: finished || settings.get().tourDone });
  before?.focus?.();
}
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && host) endTour(); };

export function startTour(from = settings.get().tourStep): void {
  if (host) return;
  before = document.activeElement as HTMLElement | null;
  index = from >= 0 && from < steps.length ? from : 0;
  host = document.createElement('div');
  host.className = 'tour-card';
  host.setAttribute('role', 'dialog');
  ring = document.createElement('div');
  ring.className = 'tour-ring';
  ring.setAttribute('aria-hidden', 'true');
  document.body.append(ring, host);
  addEventListener('keydown', onKey);
  show();
}

function show(): void {
  const step = steps[index];
  if (step.hash && location.hash !== step.hash) location.hash = step.hash;
  settings.set({ tourStep: index });
  setTimeout(() => {
    if (!host || !ring) return;
    const el = document.querySelector<HTMLElement>(step.target);
    const box = el?.getBoundingClientRect();
    ring.hidden = !box;
    if (box) Object.assign(ring.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${Math.min(box.height, innerHeight - box.top)}px` });
    const last = index === steps.length - 1;
    const title = step.title?.() ?? t(`tour.${step.key}.title`);
    host.setAttribute('aria-label', title);
    render(html`<p class="muted">${tf('tour.step', { step: index + 1, of: steps.length })}</p>
      <h2>${title}</h2><p>${step.body?.() ?? t(`tour.${step.key}.body`)}</p>
      <div class="row">${index ? html`<button type="button" class="plain-btn" @click=${() => { index--; show(); }}>${t('ob.back')}</button>` : nothing}
        <button type="button" class="plain-btn primary" @click=${() => { if (last) endTour(true); else { index++; show(); } }}>${last ? t('tour.done') : t('ob.next')}</button>
        <button type="button" class="plain-btn" @click=${() => endTour()}>${t('action.close')}</button></div>`, host);
    host.querySelector<HTMLElement>('.primary')?.focus();
  }, 60);
}
