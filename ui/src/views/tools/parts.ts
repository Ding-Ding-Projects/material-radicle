// Pieces the tool pages share: the page head with its tabs, panels, notices and the file picker.
import { zh } from '../../cantonese';
import { TemplateResult, nothing } from 'lit';
import { html } from '../../words';
import { tp } from '../../i18n';
import { icon, btn } from '../../c';
import { download } from '../../exports';

export function head(title: string, about: string): TemplateResult {
  title = zh(title);
  about = zh(about);
  return html`<header class="page-header"><div class="titles"><h1>${title}</h1><p class="subtitle">${about}</p></div><div class="actions"><a class="t-back" href="#/tools">${icon('arrow_back')}${tp('All tools', '所有工具')}</a></div></header>`;
}

export function tabs(label: string, current: string, items: [string, string, string][]): TemplateResult {
  label = zh(label);
  items = items.map(([a, b, c]) => [a, b, zh(c)] as [string, string, string]);
  return html`<nav class="sub-tabs" aria-label=${label}>${items.map(([id, href, name]) => html`<a href=${href} class=${current === id ? 'active' : ''} aria-current=${current === id ? 'page' : 'false'}>${name}</a>`)}</nav>`;
}

export function panel(title: string | TemplateResult, body: unknown, actions?: unknown): TemplateResult {
  title = zh(title);
  body = zh(body);
  return html`<section class="t-panel"><header><h2>${title}</h2>${actions ? html`<div class="row">${actions}</div>` : nothing}</header>${body}</section>`;
}

export function note(tone: 'bad' | 'warn' | 'ok' | 'plain', text: unknown, actions?: unknown): TemplateResult {
  text = zh(text);
  const name = tone === 'bad' ? 'error' : tone === 'warn' ? 'warning' : tone === 'ok' ? 'check_circle' : 'info';
  return html`<div class="t-note ${tone}" role=${tone === 'bad' ? 'alert' : 'status'}>${icon(name)}<div class="t-grow">${text}</div>${actions ?? nothing}</div>`;
}

export function seg(label: string, value: string, items: [string, string][], pick: (v: string) => void): TemplateResult {
  label = zh(label);
  items = items.map(([a, b]) => [a, zh(b)] as [string, string]);
  return html`<div class="seg" role="group" aria-label=${label}>${items.map(([v, name]) => html`<button type="button" aria-pressed=${String(value === v)} @click=${() => pick(v)}>${name}</button>`)}</div>`;
}

/** A place to drop files, with a button for people who do not drag. */
export function drop(o: { title: string; sub: string; button: string; multiple?: boolean; accept?: string; files: (f: File[]) => void }): TemplateResult {
  o = { ...o, title: zh(o.title), sub: zh(o.sub) };
  const take = (list: FileList | null | undefined) => { if (list?.length) o.files(o.multiple ? [...list] : [list[0]]); };
  return html`<div class="t-drop"
      @dragover=${(e: DragEvent) => { e.preventDefault(); e.stopPropagation(); (e.currentTarget as HTMLElement).classList.add('over'); }}
      @dragleave=${(e: DragEvent) => (e.currentTarget as HTMLElement).classList.remove('over')}
      @drop=${(e: DragEvent) => { e.preventDefault(); e.stopPropagation(); (e.currentTarget as HTMLElement).classList.remove('over'); take(e.dataTransfer?.files); }}>
    ${icon('upload_file')}
    <span class="t-grow"><strong>${o.title}</strong><span class="muted">${o.sub}</span></span>
    ${btn(o.button, (e) => ((e.currentTarget as HTMLElement).parentElement!.querySelector('input') as HTMLInputElement).click(), { kind: 'outlined', icon: 'folder_open' })}
    <input type="file" hidden ?multiple=${o.multiple} accept=${o.accept ?? ''} @change=${(e: Event) => { const i = e.target as HTMLInputElement; take(i.files); i.value = ''; }}>
  </div>`;
}

export function area(label: string, value: string, onInput: (v: string) => void, o: { rows?: number; readonly?: boolean; id?: string } = {}): TemplateResult {
  label = zh(label);
  return html`<textarea class="t-area" id=${o.id ?? nothing} aria-label=${label} rows=${o.rows ?? 10} spellcheck="false" wrap="off" data-no-draft ?readonly=${o.readonly} .value=${value} @input=${(e: Event) => onInput((e.target as HTMLTextAreaElement).value)}></textarea>`;
}

export function saveBytes(name: string, bytes: Uint8Array | string, type = 'application/octet-stream'): void {
  if (typeof bytes === 'string') { download(name, bytes, type); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
