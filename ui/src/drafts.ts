// Keeps unsent text safe. Typing in a form is remembered per page, put back if the page is drawn
// again, and the browser warns before the window closes. A successful host action clears the page's
// drafts, and so does the person emptying the field.
import { jobs } from './jobs';

interface Draft { initial: string; value: string }
type Field = HTMLElement & { value: string; type?: string; label?: string; placeholder?: string };

const store = new Map<string, Draft>();
const seen = new WeakSet<Element>();
const SKIP_TYPES = ['search', 'password', 'checkbox', 'radio', 'range', 'color', 'file', 'time', 'button', 'submit'];
const NO_DRAFT_PAGES = ['settings', 'history', 'notifications'];

const route = () => location.hash.replace(/^#\/?/, '') || 'home';

function isField(el: Element): el is Field {
  if (!/^(INPUT|TEXTAREA|MD-OUTLINED-TEXT-FIELD|MD-FILLED-TEXT-FIELD)$/.test(el.tagName)) return false;
  if (el.closest('[data-no-draft], .search-box, .search-row') || el.hasAttribute('data-no-draft')) return false;
  if (NO_DRAFT_PAGES.includes(route().split('/')[0])) return false;
  return !SKIP_TYPES.includes((el as Field).type ?? el.getAttribute('type') ?? 'text');
}

function fieldKey(el: Field): string {
  const name = el.id || el.label || el.getAttribute('aria-label') || el.closest('label')?.querySelector('span')?.textContent || el.placeholder || el.tagName;
  // Several pages can be on screen at once, so the field's own panel says which page it is on.
  return `${el.closest<HTMLElement>('[data-route]')?.dataset.route ?? route()}::${name.trim()}`;
}

export const drafts = {
  /** Whether any page whose route starts with this has unsent text. */
  has(prefix = ''): boolean {
    return [...store.keys()].some((k) => k.startsWith(prefix));
  },
  clear(prefix = ''): void {
    for (const k of [...store.keys()]) if (k.startsWith(prefix)) store.delete(k);
  },
  /** Call after each draw: restores text into newly made fields and forgets fields that were emptied. */
  sync(root: ParentNode): void {
    for (const el of root.querySelectorAll<HTMLElement>('input, textarea, md-outlined-text-field, md-filled-text-field')) {
      if (!isField(el)) continue;
      const key = fieldKey(el);
      const d = store.get(key);
      if (seen.has(el)) {
        if (d && el.value === '' && d.initial === '') store.delete(key);
        continue;
      }
      seen.add(el);
      if (d && el.value === d.initial) {
        el.value = d.value;
        el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      }
    }
  },
  start(root: HTMLElement): void {
    const before = new WeakMap<Element, string>();
    const target = (e: Event) => e.composedPath().find((n): n is Field => n instanceof HTMLElement && isField(n));
    root.addEventListener('focusin', (e) => { const el = target(e); if (el && !before.has(el)) before.set(el, el.value); });
    root.addEventListener('input', (e) => {
      const el = target(e);
      if (!el) return;
      seen.add(el);
      const key = fieldKey(el);
      const initial = store.get(key)?.initial ?? before.get(el) ?? '';
      if (el.value === initial) store.delete(key);
      else store.set(key, { initial, value: el.value });
    });
    addEventListener('beforeunload', (e) => { if (store.size) { e.preventDefault(); e.returnValue = ''; } });
    const done = new Set<number>();
    jobs.subscribe(() => {
      for (const j of jobs.all()) {
        if (j.kind === 'Action' && j.state === 'done' && !done.has(j.id)) { done.add(j.id); drafts.clear(route()); }
      }
    });
  },
};
