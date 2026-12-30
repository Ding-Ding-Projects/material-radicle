// Updates of the phone app. A phone never lets an app replace itself, so this finds the newest
// release and hands over the way that works on this phone.
import { nothing, type TemplateResult } from 'lit';
import { html } from '../../ui/src/words';
import { tp } from '../../ui/src/i18n';
import { btn, progress } from '../../ui/src/c';
import { load, refresh } from '../../ui/src/load';
import { API, compareVersions } from '../../ui/src/records/releases';
import { big, note, rows, size } from './parts.ts';

export interface About { platform: 'android' | 'ios' | 'web'; version: string; system: string; signed: boolean }
interface Release { version: string; url: string; date: string; file?: string; size?: number }

export async function newest(kind: About['platform']): Promise<Release | null> {
  const r = await fetch(`${API}/releases?per_page=60`, { headers: { accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(r.status === 403 || r.status === 429 ? tp('GitHub has been asked too often from this network. Try again in an hour.', '呢個網絡問得 GitHub 太多。過一個鐘再試。') : `GitHub: ${r.status}`);
  const all = ((await r.json()) as any[]).flatMap((x): Release[] => {
    const version = /^phone-v(\d+\.\d+\.\d+)$/.exec(x?.tag_name ?? '')?.[1];
    if (!version || x.draft || x.prerelease) return [];
    const file = (x.assets ?? []).find((a: any) => String(a.name).endsWith(kind === 'ios' ? '.ipa' : '.apk'));
    return [{ version, url: x.html_url, date: String(x.published_at ?? '').slice(0, 10), file: file?.browser_download_url, size: file?.size }];
  });
  return all.sort((a, b) => compareVersions(b.version, a.version))[0] ?? null;
}

export function updatesPage(me: About): TemplateResult {
  return html`<div class="phone-page"><header class="phone-head"><h1>${tp('Updates', '更新')}</h1></header>
    ${rows([{ icon: 'smartphone', title: tp(`This is version ${me.version}`, `而家係 ${me.version}`), detail: `${me.platform === 'ios' ? 'iOS' : me.platform === 'android' ? 'Android' : 'Web'} ${me.system}` }])}
    ${load('phone:updates', () => newest(me.platform), (r) => {
      if (!r) return note('info', tp('No phone release has been published yet.', '仲未出過電話版。'));
      const newer = compareVersions(r.version, me.version) > 0;
      return html`${newer ? note('system_update_alt', tp(`Version ${r.version} is out, from ${r.date}.`, `${r.version} 出咗，${r.date}。`), 'warn') : note('check_circle', tp('This is the newest version.', '已經係最新。'), 'ok')}
        ${newer && me.platform === 'android' && r.file ? html`${big(tp(`Download ${r.version}`, `下載 ${r.version}`), () => { open(r.file, '_blank'); }, { icon: 'download', shine: true })}<p class="help">${tp(`${size(r.size ?? 0)}. Open the file when it has arrived; Android asks before it installs. Your files in Storage stay.`, `${size(r.size ?? 0)}。落完就開個檔，Android 裝之前會問你。儲存入面嘅檔案會留低。`)}</p>` : nothing}
        ${newer && me.platform === 'ios' ? html`<p>${tp('Open AltStore on this iPhone, go to My Apps and press Update beside Material Radicle. Your files in Storage stay.', '喺呢部 iPhone 開 AltStore，去 My Apps，撳 Material Radicle 隔籬嘅 Update。儲存入面嘅檔案會留低。')}</p>` : nothing}
        ${rows([{ icon: 'article', title: tp('What changed', '改咗乜'), detail: r.version, href: r.url }])}`;
    })}
    ${me.signed ? nothing : note('warning', tp('This is a test build. The next version cannot be installed over it, and removing the app deletes the files in Storage. Make a backup copy before you update.', '呢個係測試版。下一版裝唔到喺佢上面，而刪除程式會刪埋儲存入面嘅檔案。更新之前整份備份先。'), 'warn', btn(tp('Backup copy', '備份'), () => { location.hash = '#/my-storage/backup'; }, { kind: 'text' }))}
    <div class="row">${btn(tp('Check again', '再查'), () => refresh('phone:updates'), { kind: 'tonal', icon: 'refresh' })}</div></div>`;
}
