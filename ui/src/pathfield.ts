// A path box with a drop target beside it. Typing still works; a wrong drop leaves the box as it was
// and says why.
import { TemplateResult } from 'lit';
import { html } from './words';
import { t, tf } from './i18n';
import { btn, icon, textField } from './c';
import { pathApi, PathInfo } from './local';

export interface PathFieldOptions {
  id: string;
  label: string;
  value: string;
  kind: 'folder' | 'file';
  onChange: (value: string) => void;
  update: () => void;
  /** Folder of the workspace the box is relative to; anything outside it is refused. */
  within?: string;
  placeholder?: string;
  /** Lower-case extensions a file must have. */
  extensions?: string[];
}

type State = 'idle' | 'over' | 'busy' | 'ok' | 'bad';
const states = new Map<string, { state: State; message: string }>();

/** The value the box should take for what was dropped, or why it cannot take it. */
export function accept(info: PathInfo, o: Pick<PathFieldOptions, 'kind' | 'within' | 'extensions'>): { value: string } | { why: string } {
  if (!info.exists) return { why: t('path.missing') };
  const name = info.name ?? '';
  if (o.kind === 'folder' && !info.directory) return { why: tf('path.needFolder', { name }) };
  if (o.kind === 'file' && info.directory) return { why: tf('path.needFile', { name }) };
  if (o.extensions && !o.extensions.some((x) => name.toLowerCase().endsWith(x))) return { why: tf('path.wrongType', { name, types: o.extensions.join(', ') }) };
  if (o.within === undefined) return { value: info.path ?? '' };
  const rel = info.workspacePath;
  const base = o.within ? `${o.within}/` : '';
  if (rel == null || !(rel.startsWith(base) && rel.length > base.length)) return { why: tf('path.outside', { name }) };
  return { value: rel.slice(base.length) };
}

function set(o: PathFieldOptions, state: State, message = ''): void {
  states.set(o.id, { state, message });
  o.update();
}

function take(o: PathFieldOptions, info: PathInfo): void {
  const r = accept(info, o);
  if ('why' in r) { set(o, 'bad', r.why); return; }
  o.onChange(r.value);
  set(o, 'ok', tf('path.now', { path: r.value }));
}

export async function dropInto(o: PathFieldOptions, files: ArrayLike<File>): Promise<void> {
  if (files.length !== 1) { set(o, 'bad', files.length ? t('path.many') : t('path.notFile')); return; }
  const api = pathApi();
  if (!api) { set(o, 'bad', t('path.desktopOnly')); return; }
  set(o, 'busy');
  take(o, await api.info(api.of(files[0])));
}

export function pathField(o: PathFieldOptions): TemplateResult {
  const { state, message } = states.get(o.id) ?? { state: 'idle' as State, message: '' };
  const api = pathApi();
  const words = state === 'over' ? t('path.letGo') : state === 'busy' ? t('path.checking') : state === 'ok' ? t('path.filled') : state === 'bad' ? t('path.notUsed') : t(`path.drop.${o.kind}`);
  return html`<div class="path-field">
    ${textField(o.label, o.value, (v) => { states.delete(o.id); o.onChange(v); }, { id: o.id, placeholder: o.placeholder })}
    <div class="path-drop ${state}" data-drop=${o.kind}
      @dragover=${(e: DragEvent) => { e.preventDefault(); e.stopPropagation(); if (state !== 'over') set(o, 'over'); }}
      @dragleave=${() => set(o, 'idle')}
      @drop=${(e: DragEvent) => { e.preventDefault(); e.stopPropagation(); void dropInto(o, e.dataTransfer?.files ?? []); }}>
      ${icon(state === 'ok' ? 'check_circle' : state === 'bad' ? 'block' : 'place_item')}<span>${words}</span></div>
    ${api ? btn(t('path.browse'), async () => { const info = await api.browse(o.kind); if (info.exists) take(o, info); }, { kind: 'text', icon: 'folder_open' }) : ''}
    <p class="path-message ${state}" role="status">${message}</p>
  </div>`;
}
