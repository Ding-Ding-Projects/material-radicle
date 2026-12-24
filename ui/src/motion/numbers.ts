// A changed number: the old one leaves upwards when it grew, downwards when it shrank.
import { ghost, play, timing } from './play';

const value = (s: string) => parseFloat(s.replace(/[^\d.-]/g, '')) || 0;
export const rollDirection = (before: string, after: string): 1 | -1 => (value(after) >= value(before) ? 1 : -1);

export function roll(el: Element, before: { text: string; rect: DOMRect; copy: Element }): void {
  const t = timing('counts');
  if (!t) return;
  const by = 10 * t.amount * rollDirection(before.text, el.textContent ?? '');
  const old = ghost(before.copy, before.rect);
  play(old, 'counts', [{ transform: 'none', opacity: 1 }, { transform: `translateY(${-by}px)`, opacity: 0 }], { done: () => old.remove() });
  play(el, 'counts', [{ transform: `translateY(${by}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }]);
}
