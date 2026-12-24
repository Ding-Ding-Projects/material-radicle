// Rows that glide to their new place. Wrap a redraw in moving(): elements marked data-m="key" are
// measured before and after, so filtering, sorting, staging, adding, removing and undo all show
// where things went. Also carries the things that travel with a redraw: data-n numbers, data-appear
// drawings, loading outlines, the gliding tab marks, and keyboard focus staying with its row.
import { ghost, insideScroller, onScreen, play, stop, timing } from './play';
import { roll } from './numbers';

export interface Placed { key: string; area: string }

/** Pairs what was there with what is there now. An item in the same area wins over one elsewhere. */
export function match<A extends Placed, B extends Placed>(before: A[], after: B[]): { moved: [A, B][]; entered: B[]; left: A[] } {
  const free = new Map<string, A[]>();
  for (const a of before) free.get(a.key)?.push(a) ?? free.set(a.key, [a]);
  const pairs = new Map<B, A>();
  const taken = new Set<A>();
  for (const sameArea of [true, false]) {
    for (const b of after) {
      if (pairs.has(b)) continue;
      const list = free.get(b.key);
      const at = list ? list.findIndex((x) => !sameArea || x.area === b.area) : -1;
      if (at < 0) continue;
      const [a] = list!.splice(at, 1);
      pairs.set(b, a);
      taken.add(a);
    }
  }
  return { moved: after.filter((b) => pairs.has(b)).map((b) => [pairs.get(b)!, b]), entered: after.filter((b) => !pairs.has(b)), left: before.filter((a) => !taken.has(a)) };
}

interface Item extends Placed { el: HTMLElement; rect: DOMRect; copy?: Element; parent?: Element | null; group: string }

const groupOf = (key: string) => key.split(':')[0];
const MARKS = ['.dv-tabs-container', '.sub-tabs', '.rail'];
const MARKED: Record<string, string> = { '.dv-tabs-container': '.dv-active-tab', '.sub-tabs': 'a.active', '.rail': 'a.active' };
const FOCUSABLE = 'button, a[href], input, md-checkbox, md-text-button, md-filled-button, md-outlined-button, md-icon-button';

function items(root: ParentNode, copies: boolean): Item[] {
  return [...root.querySelectorAll<HTMLElement>('[data-m]')].map((el) => {
    const rect = el.getBoundingClientRect();
    const key = el.dataset.m!;
    return { el, rect, key, area: el.dataset.area ?? '', group: groupOf(key), parent: el.parentElement, copy: copies && onScreen(rect) && insideScroller(el, rect) ? (el.cloneNode(true) as Element) : undefined };
  });
}

// Where each bar's mark was last drawn, measured inside the bar. Remembered between draws because a
// change of tab or section has often moved the mark by the time the page is drawn again.
const drawnMarks = new WeakMap<Element, { x: number; y: number; w: number }>();

/** After any draw: a mark that is somewhere new glides there from where it was. */
export function glideMarks(root: ParentNode): void {
  for (const sel of MARKS) for (const bar of root.querySelectorAll(sel)) {
    const on = bar.querySelector(MARKED[sel]);
    if (!on) continue;
    const r = on.getBoundingClientRect();
    if (!r.width) continue;
    const box = bar.getBoundingClientRect();
    const now = { x: r.left - box.left, y: r.top - box.top, w: r.width };
    const old = drawnMarks.get(bar);
    drawnMarks.set(bar, now);
    if (!old || (Math.abs(old.x - now.x) < 1 && Math.abs(old.y - now.y) < 1)) continue;
    play(on, 'tabs', [{ transform: `translate(${old.x - now.x}px, ${old.y - now.y}px) scaleX(${old.w / now.w})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], { pseudoElement: '::after' });
  }
}

let sendTo = '';
let sendUntil = 0;
/** For the next few seconds, rows that leave fly into this target instead of fading where they are. */
export function sendRemovedInto(selector: string): void { sendTo = selector; sendUntil = Date.now() + 4000; }

export function moving(root: HTMLElement, redraw: () => void): void {
  if (!timing('glide')) { redraw(); return; }
  const was = items(root, true);
  const numbers = new Map([...root.querySelectorAll<HTMLElement>('[data-n]')].map((el) => {
    return [el.dataset.n!, { text: el.textContent ?? '', copy: el.cloneNode(true) as Element }];
  }));
  const appeared = new Set([...root.querySelectorAll<HTMLElement>('[data-appear]')].map((el) => el.dataset.appear));
  const waiting = [...root.querySelectorAll('[data-loading]')].map((el) => el.parentElement!);
  const active = document.activeElement as HTMLElement | null;
  const row = active && root.contains(active) ? active.closest<HTMLElement>('[data-m]') : null;
  const focus = row ? { key: row.dataset.m!, at: [...row.querySelectorAll(FOCUSABLE)].indexOf(active!) } : null;

  redraw();

  if (focus) keepFocus(root, focus);
  // A row still gliding would be measured where it is drawn, not where it now belongs, and would
  // jump. Its old movement ends here; the new one starts from where it was seen.
  for (const el of root.querySelectorAll('[data-m]')) stop(el, 'mr-glide');
  glide(was, items(root, false));
  for (const el of root.querySelectorAll<HTMLElement>('[data-n]')) {
    const old = numbers.get(el.dataset.n!);
    if (old && old.text !== el.textContent && onScreen(el.getBoundingClientRect())) roll(el, old);
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-appear]')) if (!appeared.has(el.dataset.appear)) drawDown(el);
  for (const host of waiting) {
    if (!host.isConnected || host.querySelector('[data-loading]')) continue;
    for (const child of host.children) if (onScreen(child.getBoundingClientRect())) play(child, 'reveal', [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }]);
  }
  glideMarks(root);
}

function keepFocus(root: HTMLElement, focus: { key: string; at: number }): void {
  const now = document.activeElement as HTMLElement | null;
  const lost = !now || now === document.body;
  const elsewhere = !!now && root.contains(now) && now.closest<HTMLElement>('[data-m]')?.dataset.m !== focus.key;
  if (!lost && !elsewhere) return;
  const row = [...root.querySelectorAll<HTMLElement>('[data-m]')].find((el) => el.dataset.m === focus.key);
  const controls = row?.querySelectorAll<HTMLElement>(FOCUSABLE);
  controls?.[Math.min(Math.max(focus.at, 0), controls.length - 1)]?.focus({ preventScroll: true });
}

function glide(was: Item[], now: Item[]): void {
  const t = timing('glide');
  if (!t) return;
  const { moved, entered, left } = match(was, now);
  for (const [a, b] of moved) {
    const dx = a.rect.left - b.rect.left;
    const dy = a.rect.top - b.rect.top;
    if (Math.abs(dx) + Math.abs(dy) < 1 || !(onScreen(a.rect) || onScreen(b.rect))) continue;
    // A row changing lists is lifted above what it crosses.
    const lift = a.area === b.area ? {} : { zIndex: 2, background: 'var(--md-sys-color-surface-container-high)', boxShadow: '0 6px 16px rgba(0,0,0,.24)', borderRadius: '8px' };
    play(b.el, 'glide', [{ transform: `translate(${dx}px, ${dy}px)`, ...lift }, { transform: 'none', ...lift }], { duration: a.area === b.area ? t.duration : t.duration * 1.23 });
  }
  // A list that was not there before is arriving as a whole, which the page's own entrance covers.
  const known = new Set(was.map((x) => x.group));
  let n = 0;
  for (const b of entered) if (known.has(b.group) && onScreen(b.el.getBoundingClientRect())) {
    play(b.el, 'glide', [{ opacity: 0, transform: `translateY(${-8 * t.amount}px)` }, { opacity: 1, transform: 'none' }], { delay: Math.min(n++, 6) * t.stagger });
  }
  const target = sendTo && Date.now() < sendUntil ? document.querySelector(sendTo)?.getBoundingClientRect() : undefined;
  let g = 0;
  for (const a of left) {
    if (!a.copy) continue;
    const c = ghost(a.copy, a.rect, a.parent);
    c.classList.add('mr-gone');
    const to = target ? `translate(${target.left - a.rect.left}px, ${target.top - a.rect.top}px) scale(.8)` : 'translateX(0) scale(.98)';
    play(c, 'glide', [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: to }], { delay: target ? Math.min(g++, 6) * 30 : 0, duration: target ? t.duration * 1.23 : t.duration * 0.5, done: () => c.remove() });
  }
  if (target && left.length) sendTo = '';
}

/** Uncovers a drawing from the top, row by row, so the lines look drawn. Only rows on screen. */
function drawDown(el: HTMLElement): void {
  const t = timing('graph');
  if (!t) return;
  const rows = [...el.children].filter((c) => onScreen(c.getBoundingClientRect()));
  const each = t.duration / Math.max(1, rows.length);
  rows.forEach((row, i) => play(row.firstElementChild, 'graph', [{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0)' }], { duration: each * 2, delay: i * each, easing: 'linear' }));
}
