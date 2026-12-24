// A dialog, menu or sheet grows out of the control that opened it and goes back into it.
import { ghost, onScreen, play, timing } from './play';
import type { Kind } from '../motion-model';

let last: { el: Element; rect: DOMRect; at: number } | null = null;
const remember = (e: Event) => {
  const el = (e.composedPath()[0] as Element)?.closest?.('button, a, summary, [role="tab"], li') ?? (e.target as Element);
  if (el?.getBoundingClientRect) last = { el, rect: el.getBoundingClientRect(), at: Date.now() };
};
if (typeof addEventListener === 'function') {
  addEventListener('pointerdown', remember, true);
  addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ContextMenu') remember(e); }, true);
}

/** Where the control just used is drawn, if there was one in the last moment. */
export const opener = (): DOMRect | null => (last && Date.now() - last.at < 1500 && last.rect.width ? last.rect : null);

const fromTo = (from: DOMRect, to: DOMRect) => `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${Math.max(0.05, from.width / to.width)}, ${Math.max(0.05, from.height / to.height)})`;

export function growFrom(surface: HTMLElement | null, kind: Kind, from: DOMRect | null = opener()): void {
  if (!surface || !timing(kind)) return;
  surface.style.animation = 'none';
  const r = surface.getBoundingClientRect();
  if (!r.width) return;
  const start = from ? fromTo(from, r) : 'scale(.94)';
  play(surface, kind, [{ transform: start, transformOrigin: '0 0', opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'none', transformOrigin: '0 0', opacity: 1 }]);
}

/** Call before the surface is removed: a copy goes back into the control while the real one is gone. */
export function shrinkTo(surface: HTMLElement | null, kind: Kind, to: DOMRect | null): void {
  const t = timing(kind);
  if (!surface || !t) return;
  const r = surface.getBoundingClientRect();
  if (!onScreen(r)) return;
  const copy = surface.cloneNode(true) as HTMLElement;
  copy.style.cssText += ';position:static;margin:0;width:100%;height:100%;animation:none;overflow:hidden';
  const box = ghost(copy, r);
  const end = to ? fromTo(to, r) : 'scale(.94)';
  play(box, kind, [{ transform: 'none', transformOrigin: '0 0', opacity: 1 }, { opacity: 1, offset: 0.5 }, { transform: end, transformOrigin: '0 0', opacity: 0 }], { duration: t.duration * 0.75, done: () => box.remove() });
}
