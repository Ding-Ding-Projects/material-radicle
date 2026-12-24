// The one renderer for text written elsewhere: commit messages, release notes, articles. It adds
// emoji names, resolves relative links, says when something was removed and when there is nothing.
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { TemplateResult } from 'lit';
import { html } from '../words';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { t } from '../i18n';

export const EMOJI_NAMES: Record<string, string> = {
  smile: '😄', tada: '🎉', rocket: '🚀', sparkles: '✨', bug: '🐛', fire: '🔥', memo: '📝', lock: '🔒', warning: '⚠️', white_check_mark: '✅', x: '❌', heart: '❤️', thumbsup: '👍', '+1': '👍', eyes: '👀', construction: '🚧', wrench: '🔧', art: '🎨', zap: '⚡', recycle: '♻️', books: '📚', package: '📦', seedling: '🌍',
};

export interface CleanText { html: string; removed: number }

/** Sanitised HTML of a Markdown text. `base` turns relative links into real ones. */
export function cleanMarkdown(src: string, o: { base?: string; link?: (href: string) => string | null } = {}): CleanText {
  const raw = marked.parse(src, { async: false, gfm: true }) as string;
  const clean = DOMPurify.sanitize(raw, { FORBID_TAGS: ['style', 'iframe', 'form', 'input', 'button', 'select', 'textarea'], FORBID_ATTR: ['style', 'class'] });
  // Attributes DOMPurify drops on harmless input are not worth a warning, so only elements count.
  const removed = DOMPurify.removed.filter((r: any) => r.element && r.element.nodeName !== 'BODY' && r.element.nodeName !== '#comment').length
    + DOMPurify.removed.filter((r: any) => /^on/i.test(r.attribute?.name ?? '')).length;
  const box = document.createElement('template');
  box.innerHTML = clean;
  const walk = document.createTreeWalker(box.content, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walk.nextNode()) texts.push(walk.currentNode as Text);
  for (const n of texts) {
    if (n.parentElement?.closest('code, pre')) continue;
    n.data = n.data.replace(/:([a-z0-9_+-]+):/g, (m, name) => EMOJI_NAMES[name] ?? m);
  }
  for (const a of box.content.querySelectorAll('a[href]')) {
    const href = a.getAttribute('href')!;
    const inside = o.link?.(href);
    if (inside) { a.setAttribute('href', inside); continue; }
    if (href.startsWith('#')) continue;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(href)) {
      if (!o.base) { a.removeAttribute('href'); continue; }
      // An address too broken to resolve loses its link; it must not stop the whole page drawing.
      try { a.setAttribute('href', new URL(href, o.base).toString()); } catch { a.removeAttribute('href'); continue; }
    }
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noreferrer noopener');
  }
  return { html: box.innerHTML, removed };
}

export function rendered(src: string, o: { label: string; base?: string; link?: (href: string) => string | null }): TemplateResult {
  if (!src.trim()) return html`<p class="muted">${t('rendered.empty')}</p>`;
  const c = cleanMarkdown(src, o);
  return html`<article class="markdown" role="region" aria-label=${o.label}>${unsafeHTML(c.html)}</article>${c.removed ? html`<p class="help" role="note">${t('rendered.removed')}</p>` : ''}`;
}
