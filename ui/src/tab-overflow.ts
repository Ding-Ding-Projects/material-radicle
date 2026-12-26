// Rows that do not fit (tab strips, section tabs): the row fades only on a side with more to
// scroll to, arrows at its ends scroll it, a "More" button with a count lists what does not fit
// (with a search), the mouse wheel scrolls it sideways, and the active tab is brought into view.
// The controls float over the row in their own layer, so the pages that draw the rows need no
// change. Rows that fit show every tab whole, with no fade and no controls.
const ROWS = '.sub-tabs, .tab-strip';
const ITEMS = 'a, button, [role="tab"]';

const label = (el: Element): string => (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim();

function hiddenItems(row: HTMLElement): HTMLElement[] {
  const box = row.getBoundingClientRect();
  return [...row.querySelectorAll<HTMLElement>(ITEMS)].filter((el) => {
    if (el.closest(ROWS) !== row) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && (r.left < box.left - 1 || r.right > box.right + 1);
  });
}

interface Controls { back: HTMLButtonElement; next: HTMLButtonElement; more: HTMLButtonElement }
const controls = new Map<HTMLElement, Controls>();
let layer: HTMLElement | null = null;
let menu: HTMLElement | null = null;

function closeMenu(): void { menu?.remove(); menu = null; }

function openMenu(row: HTMLElement, at: DOMRect): void {
  closeMenu();
  const items = hiddenItems(row);
  menu = document.createElement('div');
  menu.className = 'overflow-menu';
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', 'Tabs that do not fit');
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = 'Search these tabs';
  search.setAttribute('aria-label', 'Search these tabs');
  const list = document.createElement('ul');
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    list.replaceChildren(...items.filter((el) => label(el).toLowerCase().includes(q)).map((el) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label(el);
      b.addEventListener('click', () => { closeMenu(); el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); el.click(); });
      li.append(b);
      return li;
    }));
  };
  search.addEventListener('input', draw);
  menu.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMenu(); controls.get(row)?.more.focus(); } });
  draw();
  menu.append(search, list);
  document.body.append(menu);
  const width = Math.min(320, innerWidth - 16);
  menu.style.width = `${width}px`;
  menu.style.left = `${Math.max(8, Math.min(at.right - width, innerWidth - width - 8))}px`;
  menu.style.top = `${Math.min(at.bottom + 6, innerHeight - 120)}px`;
  search.focus();
}

function makeButton(text: string, aria: string, cls: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `overflow-btn ${cls}`;
  b.textContent = text;
  b.setAttribute('aria-label', aria);
  b.addEventListener('click', onClick);
  return b;
}

function place(row: HTMLElement): void {
  const more = row.isConnected && row.offsetParent !== null && row.scrollWidth - row.clientWidth > 1;
  const start = more && row.scrollLeft > 1;
  const end = more && row.scrollLeft < row.scrollWidth - row.clientWidth - 1;
  if (row.dataset.fadeStart !== String(start)) row.dataset.fadeStart = String(start);
  if (row.dataset.fadeEnd !== String(end)) row.dataset.fadeEnd = String(end);
  let c = controls.get(row);
  if (!more) { if (c) { c.back.remove(); c.next.remove(); c.more.remove(); controls.delete(row); row.style.paddingInlineEnd = ''; row.style.scrollPaddingInline = ''; } return; }
  if (!layer) { layer = document.createElement('div'); layer.className = 'overflow-layer'; document.body.append(layer); }
  if (!c) {
    const step = () => Math.max(120, row.clientWidth * 0.7);
    const made: Controls = {
      back: makeButton('‹', 'Scroll the tabs back', 'overflow-back', () => row.scrollBy({ left: -step(), behavior: 'smooth' })),
      next: makeButton('›', 'Scroll the tabs on', 'overflow-next', () => row.scrollBy({ left: step(), behavior: 'smooth' })),
      more: makeButton('', 'More tabs', 'overflow-more', () => openMenu(row, made.more.getBoundingClientRect())),
    };
    layer.append(made.back, made.next, made.more);
    controls.set(row, made);
    c = made;
  }
  const box = row.getBoundingClientRect();
  const count = hiddenItems(row).length;
  if (c.more.textContent !== `More ${count}`) { c.more.textContent = `More ${count}`; c.more.setAttribute('aria-label', `${count} more tabs`); }
  const y = `${box.top + box.height / 2}px`;
  c.back.hidden = !start;
  c.next.hidden = !end;
  c.back.style.cssText = `left:${box.left + 2}px;top:${y}`;
  c.more.style.cssText = `left:${box.right - 2}px;top:${y}`;
  c.next.style.cssText = `left:${box.right - 6 - c.more.offsetWidth}px;top:${y}`;
  // Room at the end, so the last tab and the open tab can always come out from under the buttons.
  const reserve = c.more.offsetWidth + c.next.offsetWidth + 16;
  if (row.style.paddingInlineEnd !== `${reserve}px`) { row.style.paddingInlineEnd = `${reserve}px`; row.style.scrollPaddingInline = `40px ${reserve}px`; }
  const active = row.querySelector<HTMLElement>('.active, [aria-current="page"], [aria-pressed="true"], [aria-selected="true"]');
  if (active && !row.dataset.placed) {
    row.dataset.placed = '1';
    const a = active.getBoundingClientRect();
    if (a.right > box.right - reserve || a.left < box.left) active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

const seen = new WeakSet<HTMLElement>();
const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver((list) => { for (const e of list) place(e.target as HTMLElement); }) : null;

function watch(row: HTMLElement): void {
  if (seen.has(row)) { place(row); return; }
  seen.add(row);
  sizes?.observe(row);
  row.addEventListener('scroll', () => place(row), { passive: true });
  row.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || row.scrollWidth <= row.clientWidth) return;
    row.scrollLeft += e.deltaY;
    e.preventDefault();
  }, { passive: false });
  // Keyboard: a tab that gets focus is scrolled into view.
  row.addEventListener('focusin', (e) => (e.target as HTMLElement).scrollIntoView?.({ block: 'nearest', inline: 'nearest' }));
  row.querySelector<HTMLElement>('.active, [aria-selected="true"], [aria-current="page"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  place(row);
}

export function startTabOverflow(): void {
  let queued = false;
  const scan = () => {
    queued = false;
    for (const row of [...controls.keys()]) if (!row.isConnected) place(row);
    document.querySelectorAll<HTMLElement>(ROWS).forEach(watch);
  };
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(scan); } };
  scan();
  if (typeof MutationObserver === 'function') new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
  addEventListener('resize', later);
  addEventListener('scroll', later, { capture: true, passive: true });
  addEventListener('pointerdown', (e) => { if (menu && !menu.contains(e.target as Node) && !(e.target as Element).closest?.('.overflow-more')) closeMenu(); });
}
