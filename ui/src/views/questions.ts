// The questions people ask, each with its own address.
import { copyLink } from '../share';
import { nothing } from 'lit';
import { html } from '../words';
import { questions } from '../records/faq';
import { rendered } from '../records/rendered';
import { newSearch, searchBox, filterBy } from '../regex/search-box';
import { pageHeader, card, empty } from './parts';
import { btn } from '../c';
import { t } from '../i18n';
import { copy } from '../ui';

const search = newSearch();
let scrolled = '';

export function questionsView(params: string[], update: () => void) {
  const want = params[0] ?? '';
  if (want && want !== scrolled) requestAnimationFrame(() => document.getElementById(`q-${want}`)?.scrollIntoView({ block: 'start' }));
  scrolled = want;
  const found = filterBy(search, questions(), (q) => `${q.q}\n${q.a}`, update);
  return html`${pageHeader(t('nav.questions'), t('questions.about'))}
    ${card(searchBox({ label: t('questions.search'), state: search, onChange: update }))}
    ${found.items.length ? card(html`${found.items.map((q) => html`<details data-user-text class="question" id="q-${q.id}" ?open=${q.id === want}>
        <summary>${q.q}</summary>${rendered(q.a, { label: q.q })}
        ${btn(t('questions.link'), () => void copyLink(`#/questions/${q.id}`, t('questions.link')), { kind: 'text', icon: 'link' })}</details>`)}`)
      : found.pending ? nothing : card(empty(t('questions.none'), 'quiz'))}`;
}
