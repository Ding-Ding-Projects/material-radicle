// "Open in File Explorer" for a working copy (desktop app only). On another host the working copy
// is first copied to Documents\Material Radicle on this computer, then opened.
import { toast, sound } from './ui';
import { bi } from './views/github/l';
import { nothing, type TemplateResult } from 'lit';
import { html } from './words';
import { btn, icon, select } from './c';
import { card } from './views/parts';
import { offerHostUpdate } from './setup';

interface Folders { openCopy(name: string): Promise<{ ok: boolean; error?: string; older?: boolean; path?: string; copied?: boolean }>; onProgress(fn: (line: string) => void): () => void }
const folders = () => (globalThis as any).materialRadicle?.folders as Folders | undefined;
export const canOpenFolders = (): boolean => Boolean(folders());

export async function openInExplorer(name: string): Promise<void> {
  const f = folders();
  if (!f) { toast(bi('Opening folders needs the desktop app.', '開資料夾要用桌面程式。'), { tone: 'error' }); return; }
  const stop = f.onProgress((line) => toast(line, { timeout: 4000 }));
  try {
    const r = await f.openCopy(name);
    if (r.ok) { if (r.copied) toast(bi(`Copied to this computer: ${r.path}`, `抄咗落呢部電腦：${r.path}`)); sound('success'); }
    else if (r.older) { offerHostUpdate(r.error ?? '', () => void openInExplorer(name)); sound('error'); }
    else { toast(r.error ?? bi('The folder could not be opened.', '開唔到個資料夾。'), { tone: 'error', timeout: 9000 }); sound('error'); }
  } finally { stop(); }
}

// The live folder: every working copy on the host in File Explorer as a drive letter, always live
// while the app and the host run, put back each time the app starts. Optional; the kept-in-step
// copy in Documents works with the host off and stays the default.
interface Live { status(): Promise<{ supported: boolean; letter: string; free: string[]; address: string | null }>; mount(letter: string): Promise<{ ok: boolean; error?: string; message?: string }>; unmount(): Promise<{ ok: boolean }> }
const live = () => (globalThis as any).materialRadicle?.live as Live | undefined;
let liveState: Awaited<ReturnType<Live['status']>> | null = null;
let pick = '';

export function liveFolderCard(update: () => void): TemplateResult | typeof nothing {
  const l = live();
  if (!l) return nothing;
  if (!liveState) { void l.status().then((s) => { liveState = s; pick = s.letter || s.free.at(-1) || ''; update(); }); return nothing; }
  const s = liveState;
  const refresh = async () => { liveState = await l.status(); update(); };
  return card(html`<h2 class="md-typescale-title-large">${icon('hard_drive')} ${bi('Live folder in File Explorer', '檔案總管入面嘅即時資料夾')}</h2>
    <p class="help">${bi('Shows every working copy on the host as a drive in File Explorer, always up to date while this app and the host run, and back each time the app starts. It uses the WebDAV client that comes with Windows, so nothing extra is installed. Files over 50 MB may need the copy in Documents instead.', '將主機上面每個工作副本變成檔案總管入面一隻磁碟機，程式同主機開住就一直係最新，每次開程式都會返嚟。用 Windows 自帶嘅 WebDAV，唔使裝其他嘢。超過 50 MB 嘅檔案可能要用文件夾入面嗰份。')}</p>
    ${!s.supported ? html`<p>${bi('A drive letter is a Windows feature.', '磁碟機代號係 Windows 先有。')}</p>`
      : s.letter ? html`<p class="steps-status ok">${bi(`Mounted as ${s.letter}:`, `已經掛載做 ${s.letter}:`)}</p>
        <div class="row">${btn(bi('Stop showing it', '唔再顯示'), async () => { await l.unmount(); await refresh(); }, { kind: 'text', icon: 'eject' })}</div>`
      : html`<div class="row">${select(bi('Drive letter', '磁碟機代號'), pick, s.free.map((x) => [x, `${x}:`] as [string, string]), (v) => { pick = v; update(); })}
        ${btn(bi('Show it in File Explorer', '喺檔案總管顯示'), async () => { const r = await l.mount(pick); toast(r.ok ? r.message ?? '' : r.error ?? '', { tone: r.ok ? undefined : 'error', timeout: 9000 }); sound(r.ok ? 'success' : 'error'); await refresh(); }, { kind: 'tonal', icon: 'add_to_drive' })}</div>`}`, 'live-folder');
}
