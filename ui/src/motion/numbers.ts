// A changed number: the old one leaves upwards when it grew, downwards when it shrank.
import { ghost, insideScroller, play, running, timing } from './play';

const value = (s: string) => parseFloat(s.replace(/[^\d.-]/g, '')) || 0;
export const rollDirection = (before: string, after: string): 1 | -1 => (value(after) >= value(before) ? 1 : -1);

export function roll(el: Element, before: { text: string; copy: Element }): void {
  const t = timing('counts');
  if (!t) return;
  const by = 10 * t.amount * rollDirection(before.text, el.textContent ?? '');
  // The old number leaves from where the number is now, so a page that scrolled meanwhile strands nothing.
  const rect = el.getBoundingClientRect();
  // A row that is itself gliding takes its number with it; only the new one rolls in there.
  const row = el.closest('[data-m]');
  const riding = !!row && running(row, 'mr-glide');
  if (riding || !insideScroller(el, rect)) { play(el, 'counts', [{ transform: `translateY(${by}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }]); return; }
  const old = ghost(before.copy, rect);
  play(old, 'counts', [{ transform: 'none', opacity: 1 }, { transform: `translateY(${-by}px)`, opacity: 0 }], { done: () => old.remove() });
  play(el, 'counts', [{ transform: `translateY(${by}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }]);
}
