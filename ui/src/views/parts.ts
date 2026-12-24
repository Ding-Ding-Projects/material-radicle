import { nothing, TemplateResult } from 'lit';
import { zh } from '../cantonese';
import { authorName, Author, shortId } from '../api';
import { copy, relTime } from '../ui';
import { icon, plain } from '../c';
import { html, say } from '../words';
import { parse } from '../router';
import { wordNotes } from './words-notes';

export function pageHeader(title: string, subtitle?: string | TemplateResult, actions?: TemplateResult): TemplateResult {
  title = zh(title);
  subtitle = zh(subtitle);
  return html`<header class="page-header"><div class="titles"><h1 data-hero class="md-typescale-headline-large">${title}</h1>${subtitle ? html`<p class="subtitle">${subtitle}</p>` : nothing}</div>${actions ? html`<div class="actions">${actions}</div>` : nothing}</header>${wordNotes(parse())}`;
}

export function idChip(id: string, label = 'Id'): TemplateResult {
  label = zh(label);
  return html`<button class="id-chip" title="Copy ${id}" @click=${() => copy(id, label)}>${icon('content_copy')}<code>${shortId(id)}</code></button>`;
}

export function avatar(a: Author): TemplateResult {
  // A stable colour from the id, so each person is easy to tell apart.
  let h = 0;
  for (const c of a.id) h = (h * 31 + c.charCodeAt(0)) % 360;
  const name = authorName(a);
  return html`<span class="avatar" style="--hue:${h}" aria-hidden="true">${name.slice(0, 1).toUpperCase()}</span>`;
}

export function person(a: Author): TemplateResult {
  const did = a.id.startsWith('did:') ? a.id : `did:key:${a.id}`;
  return html`<a class="person" title=${a.id} href="#/user/${encodeURIComponent(did)}">${avatar(a)}<span>${authorName(a)}</span></a>`;
}

export function when(ts: number): TemplateResult {
  return html`<time datetime=${new Date(ts * 1000).toISOString()} title=${new Date(ts * 1000).toLocaleString()}>${relTime(ts)}</time>`;
}

export function stateBadge(state: string): TemplateResult {
  return html`<span class="badge state-${state}">${say(state)}</span>`;
}

export function card(content: TemplateResult, cls = ''): TemplateResult {
  return html`<section class="card ${cls}">${content}</section>`;
}

export function empty(text: string, iconName = 'inbox', action?: TemplateResult): TemplateResult {
  text = zh(text);
  return html`<div class="empty">${icon(iconName)}<p>${text}</p>${action ?? nothing}</div>`;
}

export function labels(list: string[]): TemplateResult {
  return list.length ? html`<span class="labels">${list.map((l) => html`<span class="label-chip">${l}</span>`)}</span>` : html``;
}
