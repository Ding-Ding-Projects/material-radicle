// Export any list the app shows as JSON, CSV, Markdown or HTML. Files are made on this device.
import { openExportInEditor } from './editor';
import { editorApi } from './local';
import { dialog } from './ui';
import { record } from './ui';
import { t, tf } from './i18n';
import { html } from './words';

function flatten(o: any, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  for (const [k, v] of Object.entries(o ?? {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = Array.isArray(v) ? v.map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join('; ') : String(v ?? '');
  }
  return out;
}

export function toCsv(rows: any[]): string {
  const flat = rows.map((r) => flatten(r));
  const cols = [...new Set(flat.flatMap((r) => Object.keys(r)))];
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [cols.join(','), ...flat.map((r) => cols.map((c) => esc(r[c] ?? '')).join(','))].join('\n');
}

export function toMarkdown(rows: any[]): string {
  const flat = rows.map((r) => flatten(r));
  const cols = [...new Set(flat.flatMap((r) => Object.keys(r)))].slice(0, 8);
  const esc = (v: string) => v.replace(/\|/g, '\\|').replace(/\n/g, ' ');
  return [`| ${cols.join(' | ')} |`, `| ${cols.map(() => '---').join(' | ')} |`, ...flat.map((r) => `| ${cols.map((c) => esc(r[c] ?? '')).join(' | ')} |`)].join('\n');
}

export function toHtml(name: string, rows: any[]): string {
  const flat = rows.map((r) => flatten(r));
  const cols = [...new Set(flat.flatMap((r) => Object.keys(r)))];
  const e = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  return `<!doctype html><meta charset="utf-8"><title>${e(name)}</title><table border="1"><tr>${cols.map((c) => `<th>${e(c)}</th>`).join('')}</tr>${flat.map((r) => `<tr>${cols.map((c) => `<td>${e(r[c] ?? '')}</td>`).join('')}</tr>`).join('')}</table>`;
}

export function download(filename: string, text: string, type: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export async function exportData(name: string, rows: any[]): Promise<void> {
  const choice = await dialog(tf('export.title', { name }), html`<p>${t('export.body')}</p>`, [
    { label: t('action.cancel'), value: 'cancel' }, ...(editorApi() ? [{ label: t('editor.open'), value: 'editor' }] : []), { label: 'CSV', value: 'csv' }, { label: 'Markdown', value: 'md' }, { label: 'HTML', value: 'html' }, { label: 'JSON', value: 'json', primary: true },
  ], 'info');
  const stamp = new Date().toISOString().slice(0, 10);
  if (choice === 'json') download(`${name}-${stamp}.json`, JSON.stringify(rows, null, 2), 'application/json');
  else if (choice === 'csv') download(`${name}-${stamp}.csv`, toCsv(rows), 'text/csv');
  else if (choice === 'md') download(`${name}-${stamp}.md`, toMarkdown(rows), 'text/markdown');
  else if (choice === 'html') download(`${name}-${stamp}.html`, toHtml(name, rows), 'text/html');
  else if (choice === 'editor') { if (!(await openExportInEditor(`${name.replace(/[^A-Za-z0-9 ._-]/g, '-')}-${stamp}.md`, toMarkdown(rows)))) return; }
  else return;
  record('export', `${name} as ${choice}`);
}
