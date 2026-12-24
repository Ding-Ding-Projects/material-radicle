// Where the app keeps its data and saves exports. Only the desktop app can change it.
import { nothing } from 'lit';
import { html } from '../words';
import { redraw } from '../records/redraw';
import { pageHeader, card } from './parts';
import { btn, progress } from '../c';
import { t, tf } from '../i18n';
import { confirm } from '../ui';

export interface Folders { profile: string; saves: string; defaults: { profile: string; saves: string }; restartNeeded?: boolean }
export interface DesktopData {
  get(): Promise<Folders>;
  choose(kind: 'profile' | 'saves'): Promise<{ path?: string; error?: string }>;
  apply(kind: 'profile' | 'saves', path: string | null, mode: 'copy' | 'fresh'): Promise<{ ok: boolean; error?: string }>;
  restart(): Promise<void>;
}
const api = (): DesktopData | undefined => (globalThis as any).materialRadicle?.data;

let folders: Folders | null = null;
let asked = false;
let picked: { kind: 'profile' | 'saves'; path: string } | null = null;
let problem = '';
let moving = false;

async function reload() { folders = await api()!.get(); redraw(); }

async function apply(mode: 'copy' | 'fresh', kind = picked?.kind, path: string | null = picked?.path ?? null) {
  if (!kind || moving) return;
  moving = true; problem = ''; redraw();
  const r = await api()!.apply(kind, path, mode);
  moving = false;
  if (r.ok) picked = null; else problem = r.error ?? '';
  await reload();
}

export function dataFolderView() {
  const d = api();
  if (d && !asked) { asked = true; void reload(); }
  if (!d) return html`${pageHeader(t('nav.data'), t('data.about'))}${card(html`<p role="status">${t('data.web')}</p>`)}`;
  const row = (kind: 'profile' | 'saves') => folders ? card(html`<h2 class="md-typescale-title-large">${t(`data.${kind}`)}</h2><p class="help">${t(`data.${kind}.help`)}</p>
    <p><code class="path">${folders[kind]}</code> ${folders[kind] === folders.defaults[kind] ? html`<span class="badge">${t('data.default')}</span>` : nothing}</p>
    <div class="row">${btn(t('data.choose'), () => void d.choose(kind).then((r) => { problem = r.error ?? ''; picked = r.path ? { kind, path: r.path } : null; redraw(); }), { kind: 'tonal', icon: 'folder_open', disabled: moving, why: t('data.moving') })}
      ${folders[kind] === folders.defaults[kind] ? nothing : btn(t('data.reset'), async () => { if (await confirm(t('data.reset'), tf('data.reset.body', { path: folders!.defaults[kind] }), t('data.reset'))) await apply(kind === 'profile' ? 'copy' : 'fresh', kind, null); }, { kind: 'text' })}</div>
    ${picked?.kind === kind ? html`<p>${t('data.picked')} <code class="path">${picked.path}</code></p><p class="help">${t('data.keepsOld')}</p>
      <div class="row">${kind === 'profile' ? html`${btn(t('data.copy'), () => void apply('copy'))}${btn(t('data.fresh'), () => void apply('fresh'), { kind: 'outlined' })}` : btn(t('data.use'), () => void apply('fresh'))}
        ${btn(t('action.cancel'), () => { picked = null; redraw(); }, { kind: 'text' })}</div>` : nothing}`) : nothing;
  return html`${pageHeader(t('nav.data'), t('data.about'))}
    ${moving ? card(html`${progress()}<p role="status">${t('data.moving')}</p>`) : nothing}
    ${problem ? card(html`<p class="regex-error" role="alert">${problem}</p>`) : nothing}
    ${folders?.restartNeeded ? card(html`<p role="status">${t('data.restart')}</p>${btn(t('data.restartNow'), async () => { if (await confirm(t('data.restartNow'), t('data.restart'), t('data.restartNow'))) await d.restart(); })}`) : nothing}
    <div class="grid">${row('profile')}${row('saves')}</div>`;
}
