// Control factories. In the modern look they render Material 3 components; in the plain look they
// render the browser's own stock controls, with the same labels, values and handlers.
import { toggleGuide, Guide } from './records/guide';
import { nothing, TemplateResult } from 'lit';
import { settings } from './settings';
import { t } from './i18n';
import { say, html } from './words';
import './select-box';
import { zh } from './cantonese';

export const plain = () => settings.effective().look === 'plain';

type Kind = 'filled' | 'tonal' | 'outlined' | 'text';
interface BtnOpts { kind?: Kind; icon?: string; disabled?: boolean; why?: string; important?: boolean; id?: string; title?: string; shortcut?: string }

export function icon(name: string): TemplateResult {
  return plain() ? html`<span class="plain-icon" aria-hidden="true"></span>` : html`<md-icon aria-hidden="true">${name}</md-icon>`;
}

export function btn(label: string, onClick: (e: Event) => void, o: BtnOpts = {}): TemplateResult {
  const kind = o.kind ?? 'filled';
  label = zh(label);
  const title = o.disabled && o.why ? say(o.why) : zh(o.title) ?? (o.shortcut ? `${label} (${o.shortcut})` : nothing);
  const cls = o.important ? 'shine' : '';
  if (plain()) {
    return html`<button id=${o.id ?? nothing} class="plain-btn" ?disabled=${o.disabled} title=${title} @click=${onClick}>${label}</button>${o.disabled && o.why ? disabledWhy(o.why) : nothing}`;
  }
  const content = html`${o.icon ? html`<md-icon slot="icon">${o.icon}</md-icon>` : nothing}${label}`;
  const wrap = (t: TemplateResult) => html`${t}${o.disabled && o.why ? disabledWhy(o.why) : nothing}`;
  switch (kind) {
    case 'tonal': return wrap(html`<md-filled-tonal-button id=${o.id ?? nothing} class=${cls} ?disabled=${o.disabled} title=${title} @click=${onClick}>${content}</md-filled-tonal-button>`);
    case 'outlined': return wrap(html`<md-outlined-button id=${o.id ?? nothing} class=${cls} ?disabled=${o.disabled} title=${title} @click=${onClick}>${content}</md-outlined-button>`);
    case 'text': return wrap(html`<md-text-button id=${o.id ?? nothing} class=${cls} ?disabled=${o.disabled} title=${title} @click=${onClick}>${content}</md-text-button>`);
    default: return wrap(html`<md-filled-button id=${o.id ?? nothing} class=${cls} ?disabled=${o.disabled} title=${title} @click=${onClick}>${content}</md-filled-button>`);
  }
}

/** A greyed-out control always says why it is grey and how to make it usable. */
export function disabledWhy(why: string): TemplateResult {
  return html`<span class="why" role="note">${say(why)}${wayOut(why)}</span>`;
}

/** Lets setup.ts offer a button beside the reasons it can fix. */
let wayOut: (why: string) => TemplateResult | typeof nothing = () => nothing;
export function setWayOut(fn: typeof wayOut): void { wayOut = fn; }

export function iconBtn(iconName: string, label: string, onClick: (e: Event) => void, disabled = false): TemplateResult {
  label = zh(label);
  if (plain()) return html`<button class="plain-btn" aria-label=${label} title=${label} ?disabled=${disabled} @click=${onClick}>${label}</button>`;
  return html`<md-icon-button aria-label=${label} title=${label} ?disabled=${disabled} @click=${onClick}><md-icon>${iconName}</md-icon></md-icon-button>`;
}

export function toggle(label: string, checked: boolean, onChange: (v: boolean) => void, help?: string, id?: string): TemplateResult {
  label = zh(label);
  help = zh(help);
  const handler = (e: Event) => onChange(Boolean((e.target as any).selected ?? (e.target as HTMLInputElement).checked));
  const helpT = help ? html`<span class="help">${help}</span>` : nothing;
  if (plain()) return html`<label class="row-control" id=${id ?? nothing}><input type="checkbox" .checked=${checked} @change=${handler}> <span class="label">${label}</span>${helpT}</label>`;
  return html`<label class="row-control" id=${id ?? nothing}><span class="text"><span class="label">${label}</span>${helpT}</span><md-switch ?selected=${checked} @change=${handler} aria-label=${label}></md-switch></label>`;
}

export function textField(label: string, value: string, onInput: (v: string) => void, o: { type?: string; placeholder?: string; supporting?: string; id?: string; multiline?: boolean; rows?: number } = {}): TemplateResult {
  label = zh(label);
  o = { ...o, placeholder: zh(o.placeholder), supporting: zh(o.supporting) };
  const handler = (e: Event) => onInput((e.target as HTMLInputElement).value);
  const clear = value && !o.multiline ? html`<button type="button" class="clear-field" slot="trailing-icon" aria-label="${t('field.clear')}: ${label}" @click=${(e: Event) => {
    const field = (e.currentTarget as HTMLElement).closest('.plain-field')?.querySelector('input') ?? (e.currentTarget as HTMLElement).closest<HTMLInputElement>('md-outlined-text-field');
    if (field) { field.value = ''; field.focus(); }
    onInput('');
  }}>×</button>` : nothing;
  if (plain()) {
    return html`<label class="plain-field"><span>${label}</span>${o.multiline
      ? html`<textarea id=${o.id ?? nothing} rows=${o.rows ?? 4} placeholder=${o.placeholder ?? nothing} .value=${value} @input=${handler}></textarea>`
      : html`<input id=${o.id ?? nothing} type=${o.type ?? 'text'} placeholder=${o.placeholder ?? nothing} .value=${value} @input=${handler}>`}${clear}${o.supporting ? html`<small>${o.supporting}</small>` : nothing}</label>`;
  }
  // A search box says what it searches inside itself, as Google's search bars do: no name cut into its edge.
  if (o.type === 'search') return html`<md-outlined-text-field id=${o.id ?? nothing} type="search" aria-label=${label} placeholder=${o.placeholder ?? label} supporting-text=${o.supporting ?? nothing} .value=${value} @input=${handler}>${clear}</md-outlined-text-field>`;
  return o.multiline
    ? html`<md-outlined-text-field id=${o.id ?? nothing} type="textarea" rows=${o.rows ?? 4} label=${label} placeholder=${o.placeholder ?? nothing} supporting-text=${o.supporting ?? nothing} .value=${value} @input=${handler}></md-outlined-text-field>`
    : html`<md-outlined-text-field id=${o.id ?? nothing} type=${o.type ?? 'text'} label=${label} placeholder=${o.placeholder ?? nothing} supporting-text=${o.supporting ?? nothing} .value=${value} @input=${handler}>${clear}</md-outlined-text-field>`;
}

export function select(label: string, value: string, options: [string, string][], onChange: (v: string) => void, id?: string): TemplateResult {
  label = zh(label);
  options = options.map(([v, l]) => [v, zh(l)] as [string, string]);
  // One custom listbox everywhere, with a search bar and a regex switch; flat in the plain look.
  return html`<mr-select id=${id ?? nothing} label=${label} ?plain=${plain()} .options=${options} .value=${value} @change=${(e: Event) => onChange((e.target as HTMLElement & { value: string }).value)}></mr-select>`;
}

export function slider(label: string, value: number, min: number, max: number, step: number, onChange: (v: number) => void, id?: string): TemplateResult {
  label = zh(label);
  const handler = (e: Event) => onChange(Number((e.target as HTMLInputElement).value));
  if (plain()) return html`<label class="plain-field"><span>${label}: ${value}</span><input id=${id ?? nothing} type="range" min=${min} max=${max} step=${step} .value=${String(value)} @change=${handler}></label>`;
  return html`<label class="slider-field"><span class="label">${label}</span><md-slider id=${id ?? nothing} labeled ticks min=${min} max=${max} step=${step} .value=${value} @change=${handler} aria-label=${label}></md-slider></label>`;
}

export function chip(label: string, selected: boolean, onClick: () => void): TemplateResult {
  label = zh(label);
  if (plain()) return html`<button class="plain-btn" aria-pressed=${String(selected)} @click=${onClick}>${selected ? '[x] ' : ''}${label}</button>`;
  return html`<md-filter-chip label=${label} ?selected=${selected} @click=${(e: Event) => { e.preventDefault(); onClick(); }}></md-filter-chip>`;
}

export function progress(): TemplateResult {
  return plain() ? html`<progress aria-label=${t('common.loading')}></progress>` : html`<md-linear-progress indeterminate aria-label=${t('common.loading')}></md-linear-progress>`;
}

export function divider(): TemplateResult {
  return plain() ? html`<hr>` : html`<md-divider></md-divider>`;
}

/** An info button beside a control that explains what it does. */
export function info(text: string, more: Omit<Guide, 'text'> = {}): TemplateResult {
  text = zh(text);
  const show = (e: Event) => {
    e.stopPropagation();
    toggleGuide(e.currentTarget as HTMLElement, { text, ...more });
  };
  if (plain()) return html`<button type="button" class="plain-btn info" aria-expanded="false" aria-label=${t('common.whatIsThis')} title=${text} @click=${show}>?</button>`;
  return html`<md-icon-button class="info" aria-expanded="false" aria-label=${t('common.whatIsThis')} title=${text} @click=${show}><md-icon>info</md-icon></md-icon-button>`;
}
