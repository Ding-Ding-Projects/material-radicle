// The one way anything is moved from script. Every movement names a kind from motion-model.ts, so
// its length, curve and switch are the person's. No configured timing means no movement at all.
import { Kind, KindPrefs, shipped } from '../motion-model';

export interface Timing { duration: number; delay: number; stagger: number; easing: string; amount: number }

export const toTiming = (p: KindPrefs, speed = 1): Timing => ({ duration: p.duration / speed, delay: p.delay / speed, stagger: p.stagger / speed, easing: `cubic-bezier(${p.curve.join(', ')})`, amount: p.amount });

const systemReduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
let source: (kind: Kind) => Timing | null = (kind) => (systemReduced() ? null : toTiming(shipped(kind)));

/** The app says how long each kind takes, or null when it should not move. */
export function configure(fn: (kind: Kind) => Timing | null): void { source = fn; }
export const timing = (kind: Kind): Timing | null => source(kind);

export interface PlayOptions { delay?: number; duration?: number; easing?: string; pseudoElement?: string; id?: string; done?: () => void }

/** Moves an element. A second movement with the same id takes over from the first. */
export function play(el: Element | null | undefined, kind: Kind, frames: Keyframe[], o: PlayOptions = {}): Animation | null {
  const t = source(kind);
  if (!t || !el || typeof el.animate !== 'function') { o.done?.(); return null; }
  const id = o.id ?? `mr-${kind}`;
  stop(el, id);
  const mine = started.get(el) ?? new Map<string, Animation>();
  started.set(el, mine);
  const a = el.animate(frames, {
    duration: o.duration ?? t.duration, delay: t.delay + (o.delay ?? 0), easing: o.easing ?? t.easing, fill: 'backwards',
    ...(o.pseudoElement ? { pseudoElement: o.pseudoElement } : {}),
  });
  a.id = id;
  mine.set(id, a);
  if (o.done) a.finished.then(o.done, o.done);
  return a;
}

// Kept here rather than asked of the element: getAnimations() recalculates styles, which on a long
// list costs far more than the movement itself.
const started = new WeakMap<Element, Map<string, Animation>>();

export const running = (el: Element, id: string): boolean => started.get(el)?.get(id)?.playState === 'running';

export function stop(el: Element, id: string): void {
  started.get(el)?.get(id)?.cancel();
}

/** Only what can be seen is worth moving. */
export const onScreen = (r: DOMRect | { width: number; height: number; top: number; bottom: number }): boolean =>
  r.width > 0 && r.height > 0 && r.bottom > -40 && r.top < (globalThis.innerHeight || 800) + 40;

/** The part of the window a scrolled area shows; a copy drawn outside it would cover the chrome. */
export function insideScroller(el: Element, r: DOMRect): boolean {
  const box = el.closest('.dock-page, .scroll, .sheet')?.getBoundingClientRect();
  return !box || !box.height || (r.top >= box.top - 1 && r.bottom <= box.bottom + 1);
}

let layerEl: HTMLElement | null = null;
/** Copies of things that have left are drawn here, above the page. They take no clicks. */
export function layer(): HTMLElement {
  if (!layerEl?.isConnected) {
    layerEl = document.createElement('div');
    layerEl.className = 'mr-layer';
    layerEl.setAttribute('aria-hidden', 'true');
    layerEl.setAttribute('inert', '');
    document.body.append(layerEl);
  }
  return layerEl;
}

/** A still copy of an element, placed exactly where it was drawn. */
export function ghost(copy: Element, r: DOMRect, parent?: Element | null): HTMLElement {
  const box = (parent ? parent.cloneNode(false) : document.createElement('div')) as HTMLElement;
  box.removeAttribute('id');
  box.append(copy);
  for (const x of [box, ...box.querySelectorAll('[id],[data-m],[data-n]')]) for (const a of ['id', 'data-m', 'data-n', 'role']) x.removeAttribute(a);
  Object.assign(box.style, { position: 'fixed', margin: '0', padding: '0', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, animation: 'none' });
  layer().append(box);
  return box;
}
