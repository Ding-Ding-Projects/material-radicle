// Who wrote each line, the history of one file, and comparing two points.
import { t } from '../../i18n';
import { openInEditor } from '../../editor';
import { editorApi } from '../../local';
import { pathField } from '../../pathfield';
import { TemplateResult } from 'lit';
import { btn, textField } from '../../c';
import { card, empty } from '../parts';
import { parseBlame, parseLog } from './parse';
import { read } from './ops';
import { patchView, viewToggle } from './diffview';
import { commitRows } from './log';
import { html } from '../../words';

let path = '';
let asked: { dir: string; what: 'blame' | 'log'; path: string } | null = null;
let from = '';
let to = '';
let compared: { dir: string; from: string; to: string } | null = null;

export function files(dir: string, update: () => void): TemplateResult {
  const look = (what: 'blame' | 'log') => { asked = { dir, what, path }; update(); };
  const a = asked?.dir === dir ? asked : null;
  const c = compared?.dir === dir ? compared : null;
  return html`${card(html`<h2 class="md-typescale-title-large">One file</h2>
      <form class="row" @submit=${(e: Event) => { e.preventDefault(); if (path) look('blame'); }}>
        ${pathField({ id: 'git-file-path', label: 'File path', value: path, kind: 'file', within: dir, placeholder: 'src/main.rs', onChange: (v) => { path = v.trim(); update(); }, update })}
        ${editorApi() ? btn(t('editor.open'), () => void openInEditor(`${dir}/${path}`), { kind: 'text', icon: 'open_in_new', disabled: !path }) : ''}
        ${btn('Who wrote each line', () => look('blame'), { kind: 'tonal', icon: 'history_edu', disabled: !path, why: 'Type a file path first.' })}
        ${btn('File history', () => look('log'), { kind: 'tonal', icon: 'history', disabled: !path })}</form>
      ${a?.what === 'blame' ? read(`blame:${dir}:${a.path}`, { op: 'git-blame', dir, file: a.path }, parseBlame, (rows) => html`<pre class="code blame" tabindex="0" aria-label="Lines of ${a.path} with authors">${rows.slice(0, 3000).map((r) => html`<a class="who" href="#/git/${encodeURIComponent(dir)}/history/${r.oid}" title=${r.oid}>${r.author.padEnd(14).slice(0, 14)} ${r.oid.slice(0, 7)}</a> ${r.line}\n`)}</pre>`) : ''}
      ${a?.what === 'log' ? read(`filelog:${dir}:${a.path}`, { op: 'git-log', dir, file: a.path }, parseLog, (log) => log.length ? commitRows(dir, log, null) : empty('No commit has touched that file.', 'history')) : ''}`)}
    ${card(html`<h2 class="md-typescale-title-large">Compare two points</h2>
      <form class="row" @submit=${(e: Event) => { e.preventDefault(); if (from && to) { compared = { dir, from, to }; update(); } }}>
        ${textField('From', from, (v) => { from = v.trim(); update(); }, { placeholder: 'branch, tag or commit id' })}
        ${textField('To', to, (v) => { to = v.trim(); update(); }, { placeholder: 'branch, tag or commit id' })}
        ${btn('Compare', () => { compared = { dir, from, to }; update(); }, { kind: 'tonal', icon: 'compare_arrows', disabled: !from || !to, why: 'Fill in both boxes.' })}</form>
      ${c ? html`${viewToggle(update)}${read(`compare:${dir}:${c.from}:${c.to}`, { op: 'git-diff', dir, from: c.from, to: c.to }, (o) => o, patchView)}` : ''}`)}`;
}
