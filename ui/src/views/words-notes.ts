// Where Radicle really differs from what a GitHub word suggests, one sentence says so. Each sentence
// is shown on one page only: the page where it matters. Nothing shows with Radicle words.
import { html, nothing, TemplateResult } from 'lit';
import { settings } from '../settings';
import { t } from '../i18n';
import { truths, wordsMode } from '../words';
import { Location } from '../router';

/** Page pattern (the route without repository and item ids) to the terms explained there. */
export const NOTES: Record<string, string[]> = {
  home: ['radicle'],
  repos: ['rid'],
  inbox: ['inbox'],
  notifications: ['device-notices'],
  git: ['init', 'push-radicle', 'publish'],
  nodes: ['node', 'seed', 'seeding-policy', 'block', 'follow'],
  identity: ['identity', 'alias', 'node-id'],
  'repo/issues': ['cob'],
  'repo/patches': ['patch'],
  'repo/patch': ['revision', 'accept', 'reject', 'threshold', 'redact'],
  'repo/peers': ['repo-peers'],
  'repo/network': ['seed-count', 'unseed', 'announce'],
  'repo/activity': ['delegate', 'identity-revision'],
};

export function pageOf(l: Location): string {
  return l.name === 'repo' ? `repo/${(l.params[1] ?? 'source').replace(/\?.*$/, '')}` : l.name;
}

export function wordNotes(l: Location): TemplateResult | typeof nothing {
  if (wordsMode() !== 'github') return nothing;
  const list = (NOTES[pageOf(l)] ?? []).filter((id) => truths[id]);
  if (!list.length) return nothing;
  const s = settings.effective();
  const lang = s.schoolMode ? 'en' : s.language;
  return html`<aside class="words-notes" aria-label=${t('words.note')}>${list.map((id) => html`<p class="words-note" data-term=${id}>${lang === 'yue' ? truths[id].zh : truths[id].en}${lang === 'both' ? html`<span lang="zh-HK">${truths[id].zh}</span>` : nothing}</p>`)}</aside>`;
}
