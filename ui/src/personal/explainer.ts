// Every greyed-out control can say why. Pointing at it, focusing it or holding it opens a card with
// the reason, what to do about it and a way there. The card closes when the control wakes up.
import { html, render, nothing } from 'lit';
import { tp } from '../i18n';

const DISABLED = '[disabled], [soft-disabled], [aria-disabled="true"]';
let card: HTMLElement | null = null;
let target: Element | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
let hold: ReturnType<typeof setTimeout> | undefined;

export function reasonFor(el: Element): string {
  const given = el.getAttribute('data-why') || el.getAttribute('title');
  if (given) return given;
  const next = el.nextElementSibling;
  if (next?.classList.contains('why')) return next.textContent?.trim() ?? '';
  return tp('This cannot be changed from here right now.', '而家喺呢度改唔到。');
}

type Way = { label: string; href: string };
let ways: ((reason: string) => Way[]) | null = null;
/** Another program names its own places to go. */
export const setWays = (fn: typeof ways): void => { ways = fn; };

export function stepsFor(reason: string): Way[] {
  if (ways) return ways(reason);
  const steps: { label: string; href: string }[] = [];
  if (/sign in/i.test(reason)) steps.push({ label: tp('Open the sign-in page', '去登入頁'), href: '#/signin' });
  if (/desktop app|docker|host|git installed|\brad\b/i.test(reason)) steps.push({ label: tp('Choose a host', '揀主機'), href: '#/connect' });
  steps.push({ label: tp('See what the app can reach', '睇下個 app 連到啲乜'), href: '#/activity' });
  return steps;
}

const woke = (el: Element) => !el.isConnected || !el.matches(DISABLED);

export function hideExplainer(): void {
  clearInterval(timer);
  target?.removeAttribute('aria-describedby');
  card?.remove();
  card = null;
  target = null;
}

export function showExplainer(el: Element): void {
  if (el === target) return;
  hideExplainer();
  if (el.hasAttribute('data-locked')) return; // a locked thing opens its own unlock prompt
  target = el;
  card = document.createElement('div');
  card.className = 'explainer';
  card.id = 'why-off';
  card.setAttribute('role', 'tooltip');
  const draw = () => {
    const reason = reasonFor(el);
    render(html`<strong>${tp('Why this is off', '點解用唔到')}</strong><p>${reason}</p>
      <ul>${stepsFor(reason).map((s) => html`<li><a href=${s.href} @click=${() => hideExplainer()}>${s.label}</a></li>`)}</ul>${nothing}`, card!);
  };
  draw();
  document.body.append(card);
  el.setAttribute('aria-describedby', 'why-off');
  const r = el.getBoundingClientRect(), h = card.offsetHeight || 120, w = card.offsetWidth || 280;
  // Under the control, or above it when there is no room, never on top of it.
  card.style.top = `${r.bottom + 6 + h < innerHeight ? r.bottom + 6 : Math.max(4, r.top - h - 6)}px`;
  card.style.left = `${Math.max(4, Math.min(r.left, innerWidth - w - 4))}px`;
  timer = setInterval(() => (woke(el) ? hideExplainer() : draw()), 500);
}

const off = (e: Event): Element | null => (e.composedPath().find((n) => n instanceof Element && n.matches(DISABLED)) as Element) ?? null;

export function installExplainer(): () => void {
  const over = (e: Event) => { const el = off(e); if (el) showExplainer(el); else if (card && !e.composedPath().includes(card)) hideExplainer(); };
  const focus = (e: Event) => { const el = off(e); if (el) showExplainer(el); else if (card && !e.composedPath().includes(card)) hideExplainer(); };
  const down = (e: Event) => { const el = off(e); if (el) hold = setTimeout(() => showExplainer(el), 400); };
  const up = () => clearTimeout(hold);
  const click = (e: Event) => { const el = off(e); if (el && !el.hasAttribute('data-locked')) { e.preventDefault(); e.stopImmediatePropagation(); showExplainer(el); } };
  const key = (e: Event) => { if ((e as KeyboardEvent).key === 'Escape' && card) { const back = target as HTMLElement | null; hideExplainer(); back?.focus(); e.stopPropagation(); } };
  const list: [string, (e: Event) => void][] = [['pointerover', over], ['focusin', focus], ['pointerdown', down], ['pointerup', up], ['click', click], ['keydown', key], ['hashchange', hideExplainer]];
  for (const [t, f] of list) addEventListener(t, f, true);
  return () => { for (const [t, f] of list) removeEventListener(t, f, true); hideExplainer(); };
}
