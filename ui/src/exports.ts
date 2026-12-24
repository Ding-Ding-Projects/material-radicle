// Export any list the app shows. Files are made on this device.
import { html } from './words';
import { openExportInEditor } from './editor';
import { editorApi } from './local';
import { record } from './ui';
import { t, tf, hasKey } from './i18n';
import { select, toggle, btn } from './c';
import { openModal } from './modal';
import { FORMATS, FormatId, formatRows, toMarkdown } from './records/formats';
import { zip } from './records/zip';
import { redact } from './records/redact';

export { toCsv, toMarkdown, toHtml } from './records/formats';

export function download(filename: string, data: string | Uint8Array, type: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Asks for a format, shows what it cannot carry and a preview, then saves the file. */
export function exportData(name: string, items: unknown[]): void {
  // A file leaves the app, so passwords and tokens inside addresses or messages do not go with it.
  const rows = redact(items);
  let format: FormatId = 'json';
  let packed = false;
  const stamp = new Date().toISOString().slice(0, 10);
  // The file keeps the plain name; the dialog says it in the person's language where it has one.
  const nav = name === 'repositories' ? 'nav.repos' : `nav.${name}`;
  const title = () => tf('export.title', { name: hasKey(nav) ? t(nav) : name });
  openModal((m) => {
    const f = FORMATS.find((x) => x.id === format)!;
    const text = formatRows(format, name, rows);
    return html`<h2 class="md-typescale-headline-small">${title()}</h2>
      <p>${tf('export.count', { count: rows.length })}</p>
      ${select(t('export.format'), format, FORMATS.map((x) => [x.id, x.label]), (v) => { format = v as FormatId; m.redraw(); }, 'export-format')}
      <div class="export-loss" role="status">${f.loss.length ? html`<strong>${t('export.lossTitle')}</strong><ul>${f.loss.map((k) => html`<li>${t(k)}</li>`)}</ul>` : t('export.lossless')}</div>
      <label class="plain-field"><span>${t('export.preview')}</span><pre class="export-preview" tabindex="0">${text.split('\n').slice(0, 12).join('\n').slice(0, 1200)}</pre></label>
      <p class="help">${t('export.encoding')}</p>
      ${toggle(t('export.zip'), packed, (v) => { packed = v; m.redraw(); }, t('export.zip.help'))}
      <div class="row">${btn(t('action.cancel'), () => m.close(), { kind: 'text' })}${editorApi() ? btn(t('editor.open'), () => void openExportInEditor(`${name.replace(/[^A-Za-z0-9 ._-]/g, '-')}-${stamp}.md`, toMarkdown(rows)).then((ok) => { if (ok) { record('export', `${name}: ${rows.length} rows opened in an editor`); m.close(); } }), { kind: 'text', icon: 'open_in_new' }) : ''}${btn(t('action.export'), () => {
        const file = `${name}-${stamp}.${f.ext}`;
        if (packed) download(`${name}-${stamp}.zip`, zip([{ name: file, text }]), 'application/zip');
        else download(file, text, f.type);
        record('export', `${name}: ${rows.length} rows as ${f.label}${packed ? ' in a ZIP' : ''}`);
        m.close();
      }, { icon: 'download' })}</div>`;
  }, { label: title(), className: 'sheet export-sheet' });
}
