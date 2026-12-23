// The generic wizard form, built from a target's field descriptions.
import { html, nothing } from 'lit';

export const visible = (field, values) => field.type !== 'hidden' && [field.showIf ?? []].flat().every((rule) => (values[rule.name] ?? '') === rule.equals);

export const defaults = (fields, values = {}) => Object.fromEntries(fields.map((f) => [f.name, values[f.name] ?? f.default ?? (f.type === 'checkbox' ? false : '')]));

export function form({ fields, values, tx, tr, set, browse }) {
  return fields.filter((f) => visible(f, values)).map((f) => {
    const value = values[f.name] ?? '';
    if (f.type === 'checkbox') {
      return html`<label class="check"><md-checkbox touch-target="wrapper" .checked=${value === true} @change=${(e) => set(f.name, e.target.checked)}></md-checkbox>
        <span>${tx(f.label)}${f.help ? html`<br><span class="muted">${tx(f.help)}</span>` : nothing}</span></label>`;
    }
    if (f.type === 'select') {
      return html`<div><mr-select block label=${tx(f.label)} ?plain=${document.documentElement.dataset.look === 'plain'} .options=${f.options.map((o) => ({ value: String(o.value), label: tx(o.label) }))} .value=${String(value)} @change=${(e) => set(f.name, e.target.value)}></mr-select>${f.help ? html`<span class="muted">${tx(f.help)}</span>` : nothing}</div>`;
    }
    const input = html`<md-outlined-text-field
      label=${tx(f.label)} .value=${String(value)} ?required=${f.required} supporting-text=${tx(f.help) || nothing}
      type=${f.type === 'secret' ? 'password' : f.type === 'port' || f.type === 'number' ? 'number' : 'text'}
      @input=${(e) => set(f.name, e.target.value)}></md-outlined-text-field>`;
    if (f.type !== 'file' && f.type !== 'folder') return input;
    return html`<div class="pick">${input}<md-outlined-button type="button" @click=${() => browse(f.name, f.type)}>${tr('browse')}</md-outlined-button></div>`;
  });
}
