import { restartPrompt } from '../node/restart';
// Viewing and editing the Radicle configuration through `rad config set`.
import { nothing } from 'lit';
import { btn, textField, disabledWhy } from '../../c';
import { canAct } from '../../bridge';
import { toast, confirm } from '../../ui';
import { newSearch, searchBox, matcher } from '../search';
import { flattenConfig, configValue, CONFIG_KEY, ConfigEntry } from '../../parse/config';
import { act, hostData, panel, redraw, whyNoHost } from './shared';
import { html, say } from '../../words';

const search = newSearch();
let editing: { key: string; text: string } | null = null;
const other = { key: '', value: '' };

const show = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));

async function save(key: string, typed: string, current: unknown): Promise<void> {
  const v = configValue(typed, current);
  if ('error' in v) { toast(v.error, { tone: 'error' }); return; }
  if (!(await confirm(`Change ${key}?`, say`The value becomes ${v.json}. The running node picks it up after a restart.`, 'Change'))) return;
  if (await act({ op: 'config-set', key, value: v.json }, say('Saved. Restart the node to apply it.'), 'config', 'node-config')) { editing = null; redraw(); restartPrompt(true); }
}

function row(e: ConfigEntry) {
  const open = editing?.key === e.key;
  return html`<li><div class="row-text"><strong><code>${e.key}</code></strong><br><code>${show(e.value) || '(empty)'}</code></div>
    ${open ? html`<form class="row" @submit=${(ev: Event) => { ev.preventDefault(); void save(e.key, editing!.text, e.value); }}>
        ${textField(typeof e.value === 'string' ? `New text for ${e.key}` : `New JSON value for ${e.key}`, editing!.text, (v) => (editing!.text = v))}
        ${btn('Save', () => save(e.key, editing!.text, e.value), { icon: 'save' })}${btn('Cancel', () => { editing = null; redraw(); }, { kind: 'text' })}</form>`
      : html`<div class="row">${btn('Edit', () => { editing = { key: e.key, text: show(e.value) }; redraw(); }, { kind: 'text', icon: 'edit', title: `Edit ${e.key}` })}</div>`}</li>`;
}

function view(output: string) {
  const entries = flattenConfig(output);
  if (!entries) return html`<p class="help" role="note">The configuration is not in the expected form. It is shown as rad printed it.</p>`;
  const m = matcher(search);
  const list = entries.filter((e) => m.test(`${e.key} ${show(e.value)}`));
  return html`${searchBox('Search settings', search, redraw)}
    ${list.length ? html`<ul class="rows">${list.map(row)}</ul>` : html`<p>No setting matches.</p>`}`;
}

export function configSection() {
  const badKey = other.key !== '' && !CONFIG_KEY.test(other.key);
  return html`${panel('Configuration', 'The settings in your Radicle configuration file.', hostData('config', { op: 'config' }, view), 'config')}
    ${panel('Set a key that is not listed', 'Use the key path and a JSON value, for example node.log and "DEBUG".', html`
      <form class="row" @submit=${(e: Event) => e.preventDefault()}>
        ${textField('Key', other.key, (v) => { other.key = v.trim(); redraw(); })}
        ${textField('JSON value', other.value, (v) => (other.value = v))}
        ${btn('Set', () => save(other.key, other.value, null), { kind: 'tonal', icon: 'save', disabled: !canAct() || badKey || !other.key })}</form>
      ${badKey ? disabledWhy('A key is words separated by dots, like node.alias.') : nothing}${whyNoHost()}`)}
    ${panel(say('Running node configuration'), say('What the node is using now (rad node config). It differs from the file until a restart.'), hostData('node-config', { op: 'node-config' }, (o) => { const n = flattenConfig(o); return n ? html`<dl class="facts people-facts">${n.map((e) => html`<dt><code>${e.key}</code></dt><dd><code>${show(e.value) || '(empty)'}</code></dd>`)}</dl>` : html`<p class="help">See the original text.</p>`; }), 'node-config')}`;
}
