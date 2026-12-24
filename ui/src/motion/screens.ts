// One screen becoming the next: a pressed row becomes the heading of the page it opens and goes back
// into it, neighbouring pages slide the way you travelled, and anything else fades in. With no View
// Transitions support the page changes at once and fades in; nothing waits for a movement.
import { play, timing } from './play';
import { step, travel, Journey } from './travel';

let trail: string[] = [];
let pressed: { href: string; title: string; at: number } | null = null;
let carry = '';
const scrolls = new Map<string, number>();

/** The heading carried over from the pressed row while its page is still loading. */
export const carriedTitle = (): string => carry;

const text = (el: Element | null | undefined) => (el?.textContent ?? '').trim();
const titleIn = (a: Element): Element => a.querySelector('h2, strong, code') ?? a;

export function watchPresses(): void {
  addEventListener('click', (e) => {
    const a = (e.target as Element).closest?.('a[href^="#/"]');
    if (!a || !a.closest('.dock-page') || a.closest('nav, .sub-tabs, .chip-row, .page-header')) return;
    pressed = { href: a.getAttribute('href')!, title: text(titleIn(a)), at: Date.now() };
  }, true);
}

export interface Screen {
  /** The panel showing that address, once it has been drawn. */
  page: (hash: string) => HTMLElement | undefined;
  tabs: { from: string; to: string; order: string[] };
  render: (way: 'back' | 'other') => void;
}

const linkTo = (page: Element | undefined, href: string) => [...(page?.querySelectorAll<HTMLAnchorElement>('a[href]') ?? [])].find((a) => a.getAttribute('href') === href);
/** The pressed words on the new page, or its marked heading when they are not there. */
const heading = (page: Element | undefined, title: string) => [...(page?.querySelectorAll<HTMLElement>('h1, h2, strong') ?? [])].find((h) => text(h) === title)
  ?? page?.querySelector<HTMLElement>('[data-hero]');

function name(el: Element | null | undefined, value: string): void {
  (el as HTMLElement | null | undefined)?.style.setProperty('view-transition-name', value);
}
const unname = () => { for (const el of document.querySelectorAll<HTMLElement>('[style*="view-transition-name"]')) el.style.removeProperty('view-transition-name'); };

export const scrollFor = (hash: string): number => scrolls.get(hash) ?? 0;

export function changeScreen(from: string, to: string, s: Screen): void {
  const old = s.page(from);
  if (old) scrolls.set(from, old.scrollTop);
  if (!trail.length) trail = [from];
  const row = !!pressed && pressed.href === to && Date.now() - pressed.at < 1000;
  const journey: Journey = {
    from, to, trail, fromTab: s.tabs.from, toTab: s.tabs.to, tabs: s.tabs.order, row,
    sections: [...(old?.querySelectorAll('.sub-tabs a') ?? [])].map((a) => a.getAttribute('href')!),
  };
  const move = travel(journey);
  trail = step(trail, to);
  const back = move.way === 'back';
  // What the pressed row said, or on the way back the heading being left.
  const title = row ? pressed!.title : back ? text(old?.querySelector('[data-hero], h2.git-title, h1')) : '';
  carry = row ? title : '';
  pressed = null;

  const arrive = () => s.render(back ? 'back' : 'other');
  const t = timing('open');
  const start = (document as any).startViewTransition?.bind(document);
  if ((move.way === 'open' || back) && t && start && old) {
    const root = document.documentElement;
    unname();
    root.dataset.travel = move.way;
    name(old, 'mr-page');
    const leaving = back ? [...old.querySelectorAll<HTMLElement>('h1, h2')].pop() : linkTo(old, to);
    if (leaving) name(back ? old.querySelector('[data-hero]') ?? old.querySelector('h2') ?? old.querySelector('h1') : titleIn(leaving), 'mr-hero');
    const vt = start(async () => {
      unname();
      arrive();
      // An answer that is already to hand draws in place of the outline; give it that moment. Never longer.
      for (let i = 0; i < 6 && s.page(to)?.querySelector('[data-loading]'); i++) await new Promise((r) => setTimeout(r, 20));
      const page = s.page(to);
      name(page, 'mr-page');
      const link = back ? linkTo(page, from) : undefined;
      name(back ? (link && titleIn(link)) : heading(page, title), 'mr-hero');
    });
    const tidy = () => { if (root.dataset.travel) { unname(); delete root.dataset.travel; } };
    vt.finished.then(tidy, tidy);
    return;
  }
  arrive();
  const page = s.page(to)?.firstElementChild;
  if (move.way === 'slide') {
    const far = 40 * (timing('tabs')?.amount ?? 0) * move.dir;
    play(page, 'tabs', [{ transform: `translateX(${far}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }]);
  } else if (move.way !== 'none') {
    const down = (move.way === 'back' ? -12 : 12) * (timing('page')?.amount ?? 0);
    play(page, 'page', [{ transform: `translateY(${down}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }]);
  }
}
