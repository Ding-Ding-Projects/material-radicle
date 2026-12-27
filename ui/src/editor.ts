// Opening working copies and exports in the person's own code editor.
import { TemplateResult } from 'lit';
import { html } from './words';
import { t } from './i18n';
import { btn, select } from './c';
import { toast, record } from './ui';
import { editorApi, Editor, Outcome } from './local';
import { offerHostUpdate } from './setup';

export const whyNoEditor = () => (editorApi() ? '' : t('editor.desktopOnly'));

function report(r: Outcome): void {
  if (r.message) toast(r.message, r.ok ? {} : { tone: 'error', timeout: 10000 });
}

/** Opens a folder or file of the workspace; the empty path is the workspace itself. */
export async function openInEditor(path = ''): Promise<void> {
  const api = editorApi();
  if (!api) { toast(t('editor.desktopOnly'), { tone: 'error' }); return; }
  const r = await api.open({ path });
  if (r.ok) record('editor', `opened ${path || 'the workspace'}`);
  if (r.older) offerHostUpdate(r.message ?? '', () => void openInEditor(path));
  else report(r);
}

export async function openExportInEditor(name: string, text: string): Promise<boolean> {
  const api = editorApi();
  if (!api) { toast(t('editor.desktopOnly'), { tone: 'error' }); return false; }
  const r = await api.openExport({ name, text });
  report(r);
  return r.ok;
}

let found: { editors: Editor[]; chosen: string } | null = null;

export function editorSetting(update: () => void): TemplateResult {
  const api = editorApi();
  if (!api) return html`<p class="help">${t('editor.desktopOnly')}</p>`;
  const look = async () => { found = await api.list(); update(); };
  if (!found) { found = { editors: [], chosen: '' }; void look(); }
  const after = async (r: Promise<Outcome>) => { report(await r); await look(); };
  return html`<div class="editor-setting">
    ${found.editors.length
      ? select(t('set.editor'), found.chosen, found.editors.map((e) => [e.id, e.name] as [string, string]), (id) => void after(api.choose(id)))
      : html`<p class="help">${t('editor.none')} <a href="https://code.visualstudio.com/Download" target="_blank" rel="noreferrer">${t('editor.get')}</a></p>`}
    <div class="row">${btn(t('editor.lookAgain'), () => void look(), { kind: 'text', icon: 'refresh' })}
      ${btn(t('editor.add'), () => void after(api.add()), { kind: 'outlined', icon: 'add' })}
      ${btn(t('editor.openWorkspace'), () => void openInEditor(), { kind: 'tonal', icon: 'open_in_new', shortcut: 'Ctrl+E' })}</div>
    <p class="help">${t('set.editor.help')}</p></div>`;
}
