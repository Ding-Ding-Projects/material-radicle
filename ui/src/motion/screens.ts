// One screen becoming the next: a pressed row becomes the heading of the page it opens and goes back
// into it, neighbouring pages slide the way you travelled, and anything else fades in. With no View
// Transitions support the page changes at once and fades in; nothing waits for a movement.
import { viewHash } from '../router';
import { play, timing } from './play';
import { step, travel, Journey } from './travel';

let trail: string[] = [];
let pressed: { href: string; title: string; at: number } | null = null;
let carry = '';
let carryTo = '';
// Which address opened which, and the words that were pressed, so that the way back can reverse it.
const opened = new Map<string, string>();
const edge = (from: string, to: string) => `${from}>${to}`;
// Only the newest change of address may draw or name anything.
let turn = 0;
let running: { skipTransition?: () => void } | null = null;
const scrolls = new Map<string, number>();

/** The heading carried over from the pressed row while its page, and no other, is still loading. */
export const carriedTitle = (): string => (viewHash() === carryTo ? carry : '');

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
/**
 * The pressed words on the new page, or the heading standing in for them while it loads. Some other
 * heading is never used: a commit's row must not turn into the name of its repository.
 */
const heading = (page: Element | undefined, title: string) => (title
  ? [...(page?.querySelectorAll<HTMLElement>('h1, h2, strong') ?? [])].find((h) => text(h) === title) ?? page?.querySelector<HTMLElement>('.carried')
  : page?.querySelector<HTMLElement>('[data-hero]'));

function name(el: Element | null | undefined, value: string): void {
  (el as HTMLElement | null | undefined)?.style.setProperty('view-transition-name', value);
}
const unname = () => { for (const el of document.querySelectorAll<HTMLElement>('[style*="view-transition-name"]')) el.style.removeProperty('view-transition-name'); };

export const scrollFor = (hash: string): number => scrolls.get(hash) ?? 0;

export function changeScreen(from: string, to: string, s: Screen): void {
  const old = s.page(from);
  if (old) scrolls.set(from, old.scrollTop);
  if (!trail.length) trail = [from];
  const mine = ++turn;
  // A change that arrives while pictures are still moving ends them; its own movement takes over.
  running?.skipTransition?.();
  running = null;
  const row = !!pressed && pressed.href === to && Date.now() - pressed.at < 1000;
  const journey: Journey = {
    from, to, trail, fromTab: s.tabs.from, toTab: s.tabs.to, tabs: s.tabs.order, row: row || opened.has(edge(from, to)), reverses: opened.has(edge(to, from)),
    sections: [...(old?.querySelectorAll('.sub-tabs a') ?? [])].map((a) => a.getAttribute('href')!),
  };
  const move = travel(journey);
  trail = step(trail, to);
  const back = move.way === 'back';
  // What the pressed row said, or on the way back the heading being left.
  const title = row ? pressed!.title : opened.get(back ? edge(to, from) : edge(from, to)) ?? '';
  carry = row ? title : '';
  carryTo = to;
  pressed = null;
  if (move.way === 'open') opened.set(edge(from, to), title);

  const arrive = () => s.render(back ? 'back' : 'other');
  const t = timing('open');
  const start = (document as any).startViewTransition?.bind(document);
  if ((move.way === 'open' || back) && t && start && old) {
    const root = document.documentElement;
    unname();
    root.dataset.travel = move.way;
    name(old, 'mr-page');
    const pressedLink = linkTo(old, to);
    name(back ? heading(old, title) : pressedLink && titleIn(pressedLink), 'mr-hero');
    const vt = start(async () => {
      if (mine !== turn) return;
      unname();
      arrive();
      // An answer that is already to hand draws in place of the outline; give it that moment. Never longer.
      for (let i = 0; i < 6 && mine === turn && s.page(to)?.querySelector('[data-loading]'); i++) await new Promise((r) => setTimeout(r, 20));
      if (mine !== turn) return;
      const page = s.page(to);
      name(page, 'mr-page');
      const link = back ? linkTo(page, from) : undefined;
      name(back ? (link && titleIn(link)) : heading(page, title), 'mr-hero');
    });
    running = vt;
    const tidy = () => { if (mine === turn) { unname(); delete root.dataset.travel; running = null; } };
    // A skipped transition rejects this one; skipping is ordinary here, not a fault.
    vt.ready?.catch(() => {});
    vt.finished.then(tidy, tidy);
    return;
  }
  delete document.documentElement.dataset.travel;
  unname();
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
