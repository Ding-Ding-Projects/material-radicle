// Editing the labels and assignees of an issue or patch.
import { nothing, TemplateResult } from 'lit';
import { api, authorName, RepoSummary, Author } from '../../api';
import { load } from '../../load';
import { toast } from '../../ui';
import { canAct, WHY_NO_BRIDGE } from '../../bridge';
import { person } from '../parts';
import { actionBtn, didOf } from './common';
import { html, say } from '../../words';

export const LABEL = /^(?!-)[\w\-. ]{1,50}$/;
export const DID = /^did:key:z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const drafts = new Map<string, string>();

function field(label: string, key: string, list?: string) {
  return html`<label class="plain-field"><span>${label}</span><input list=${list ?? nothing} .value=${drafts.get(key) ?? ''} @input=${(e: Event) => drafts.set(key, (e.target as HTMLInputElement).value.trim())}></label>`;
}

function removeButton(what: string, onClick: () => void) {
  return html`<button class="remove-btn" aria-label="Remove ${what}" title=${canAct() ? `Remove ${what}` : say(WHY_NO_BRIDGE)} ?disabled=${!canAct()} @click=${onClick}>×</button>`;
}

export function labelEditor(key: string, current: string[], change: (add: string[], remove: string[]) => Promise<boolean>, update: () => void): TemplateResult {
  const k = `label:${key}`;
  return html`<div class="editor"><h3 class="md-typescale-title-small">Labels</h3>
    <p class="chips-list">${current.length ? current.map((l) => html`<span class="label-chip">${l} ${removeButton(`label ${l}`, () => change([], [l]))}</span>`) : 'None'}</p>
    <div class="row">${field('New label', k)}${actionBtn('Add label', async () => {
      const l = drafts.get(k) ?? '';
      if (!LABEL.test(l)) { toast('A label is up to 50 letters, digits, spaces, dots or dashes, and cannot start with a dash.'); return; }
      if (await change([l], [])) { drafts.delete(k); update(); }
    }, { kind: 'text' })}</div></div>`;
}

export function assigneeEditor(repo: RepoSummary, key: string, current: Author[], change: (add: string[], remove: string[]) => Promise<boolean>, update: () => void): TemplateResult {
  const k = `assignee:${key}`;
  const listId = `people-${key.replace(/\W/g, '-')}`;
  return html`<div class="editor"><h3 class="md-typescale-title-small">Assignees</h3>
    <p class="chips-list">${current.length ? current.map((a) => html`<span>${person(a)}${removeButton(`assignee ${authorName(a)}`, () => change([], [didOf(a.id)]))}</span>`) : 'Nobody'}</p>
    ${load(`remotes:${repo.rid}`, () => api.remotes(repo.rid), (remotes) => {
      const known = new Map<string, string>();
      for (const a of [...repo.delegates, ...remotes]) known.set(didOf(a.id), authorName(a));
      return html`<datalist id=${listId}>${[...known].map(([did, name]) => html`<option value=${did}>${name}</option>`)}</datalist>`;
    }, () => html``)}
    <div class="row">${field('Person (did:key:…)', k, listId)}${actionBtn('Assign', async () => {
      const d = drafts.get(k) ?? '';
      if (!DID.test(d)) { toast(say('Enter a full DID, which starts with did:key:z6Mk.')); return; }
      if (await change([d], [])) { drafts.delete(k); update(); }
    }, { kind: 'text' })}</div></div>`;
}
