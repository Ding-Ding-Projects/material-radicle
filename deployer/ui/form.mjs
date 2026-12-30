// The generic wizard form, built from a target's field descriptions. Short fields sit side by side,
// short choices become radio cards with a line each, longer ones use the shared dropdown.
import { html, nothing } from 'lit';
import { button, dropBox, icon, radio, select, tx, tr } from './common.mjs';

export const visible = (field, values) => field.type !== 'hidden' && [field.showIf ?? []].flat().every((rule) => (values[rule.name] ?? '') === rule.equals);

export const defaults = (fields, values = {}) => Object.fromEntries(fields.map((f) => [f.name, values[f.name] ?? f.default ?? (f.type === 'checkbox' ? false : '')]));

const SHORT = new Set(['text', 'port', 'number', 'secret']);
const inputType = { secret: 'password', port: 'number', number: 'number' };
let shownSecrets = new Set();

function input(f, value, set, browse) {
  const id = `f-${f.name}`;
  const help = tx(f.help);
  const secret = f.type === 'secret';
  return html`<div class="field"><label for=${id}>${tx(f.label)}${f.required ? html`<span aria-hidden="true"> *</span>` : nothing}</label>
    <div class="row nowrap"><input id=${id} name=${f.name} type=${secret && shownSecrets.has(f.name) ? 'text' : inputType[f.type] ?? 'text'} .value=${String(value)} ?required=${f.required}
      spellcheck="false" autocomplete="off" aria-describedby=${help ? `${id}-help` : nothing} @input=${(e) => set(f.name, e.target.value)}>
    ${f.type === 'file' || f.type === 'folder' ? button(tr('browse'), { kind: 'outlined', on: () => browse(f.name, f.type) }) : nothing}
    ${secret ? html`<button type="button" class="iconbtn" aria-label=${tr(shownSecrets.has(f.name) ? 'hidePassword' : 'showPassword')} @click=${() => { shownSecrets = new Set(shownSecrets); if (!shownSecrets.delete(f.name)) shownSecrets.add(f.name); set(f.name, value); }}>${icon(shownSecrets.has(f.name) ? 'visibility_off' : 'visibility')}</button>` : nothing}</div>
    ${f.type === 'file' || f.type === 'folder' ? dropBox(id, f.type, (path) => set(f.name, path)) : nothing}
    ${help ? html`<span class="help" id="${id}-help">${help}</span>` : nothing}</div>`;
}

export function form({ fields, values, set, browse, suggested = {}, touched = new Set() }) {
  const out = [];
  let short = [];
  const flush = () => { if (short.length) out.push(html`<div class="fields">${short}</div>`); short = []; };
  for (const f of fields.filter((x) => visible(x, values))) {
    const untouched = !touched.has(f.name) && f.name in suggested && !values[f.name];
    const value = untouched ? suggested[f.name] : values[f.name] ?? '';
    if (SHORT.has(f.type) || f.type === 'file' || f.type === 'folder') { short.push(input(f, value, set, browse)); continue; }
    flush();
    if (f.type === 'checkbox') {
      out.push(html`<label class="opt ${value === true ? 'on' : ''}"><input type="checkbox" name=${f.name} .checked=${value === true} @change=${(e) => set(f.name, e.target.checked)}>
        <span class="opt-text"><span class="opt-title">${tx(f.label)}</span>${f.help ? html`<span class="muted">${tx(f.help)}</span>` : nothing}</span></label>`);
    } else if (f.type === 'select' && f.options.length <= 3) {
      out.push(html`<fieldset class="group"><legend>${tx(f.label)}</legend>${f.help ? html`<p class="help">${tx(f.help)}</p>` : nothing}
        ${f.options.map((o) => radio({ name: f.name, title: tx(o.label), detail: o.detail ? tx(o.detail) : '', checked: String(o.value) === String(value), pick: () => set(f.name, String(o.value)) }))}</fieldset>`);
    } else if (f.type === 'select') {
      out.push(html`<div class="field">${select(tx(f.label), f.options.map((o) => [o.value, tx(o.label)]), value, (v) => set(f.name, v))}${f.help ? html`<span class="help">${tx(f.help)}</span>` : nothing}</div>`);
    }
  }
  flush();
  return out;
}
