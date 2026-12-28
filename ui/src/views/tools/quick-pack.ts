// Quick pack: choose a folder, look at what goes in and what stays out, then make one zip or exe.
import { TemplateResult, nothing } from 'lit';
import { html } from '../../words';
import { tp } from '../../i18n';
import { btn, icon } from '../../c';
import { load, redraw, refresh } from '../../load';
import { pathField } from '../../pathfield';
import { note, panel, seg } from './parts';

interface Plan { folder: string; target: string; count: number; bytes: number; files: { name: string; size: number }[]; left: { name: string; why: 'secret' | 'link' | 'unreadable' }[]; leftCount: number }
type Act = <T>(what: string, request: object, done: (value: T) => string) => Promise<void>;

let folder = '';
let kind = 'zip';
let shown = '';
let made = '';

const size = (n: number) => n >= 1024 ** 3 ? `${+(n / 1024 ** 3).toFixed(1)} GB` : n >= 1024 ** 2 ? `${+(n / 1024 ** 2).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`;
const why = (w: string) => w === 'secret' ? tp('Looks like it holds a secret', '似係有秘密') : w === 'link' ? tp('A link, not a file', '係捷徑連結，唔係檔案') : tp('Could not be read', '讀唔到');
const rows = (list: { name: string; detail: string }[], mark: string) => html`<ul class="m-files">${list.map((f) => html`<li>${icon(mark)}<span class="t-grow">${f.name}</span><span class="muted">${f.detail}</span></li>`)}</ul>`;

function planView(p: Plan, act: Act, busy: boolean): TemplateResult {
  const pack = () => void act<{ target: string; count: number; leftCount: number }>(tp('Packing', '打包緊'), { op: 'pack-make', folder: p.folder, kind }, (r) => {
    made = r.target;
    return tp(`Packed ${r.count} files into ${r.target}. ${r.leftCount} left out. The folder is as it was.`, `${r.count} 個檔案打包咗去 ${r.target}，冇放入去嘅有 ${r.leftCount} 個。原本個資料夾原封不動。`);
  });
  return html`
    ${panel(tp('The plan', '打算'), html`<div class="t-pad t-stack">
      <dl class="m-facts"><dt>${tp('From', '來源')}</dt><dd>${p.folder}</dd><dt>${tp('New file', '新檔案')}</dt><dd>${p.target}</dd><dt>${tp('Goes in', '會放入去')}</dt><dd>${tp(`${p.count} files, ${size(p.bytes)}`, `${p.count} 個檔案，${size(p.bytes)}`)}</dd><dt>${tp('Stays out', '唔放入去')}</dt><dd>${p.leftCount}</dd></dl>
      ${kind === 'exe' ? html`<p class="muted">${tp('The exe only unpacks into a new folder beside itself. It is not signed, so Windows may warn whoever opens it.', '個 exe 淨係喺自己隔籬開個新資料夾解開啲檔案。佢冇簽名，打開嗰個人可能會見到 Windows 警告。')}</p>` : nothing}
      <div class="row">${btn(tp(`Pack ${p.count} files`, `打包 ${p.count} 個檔案`), pack, { important: true, kind: 'filled', icon: 'inventory_2', disabled: busy || !p.count })}</div></div>`)}
    ${p.leftCount ? panel(tp('Left out', '冇放入去'), html`<div class="t-pad">${rows(p.left.map((f) => ({ name: f.name, detail: why(f.why) })), 'block')}
      ${p.leftCount > p.left.length ? html`<p class="muted">${tp(`And ${p.leftCount - p.left.length} more.`, `仲有 ${p.leftCount - p.left.length} 個。`)}</p>` : nothing}</div>`) : nothing}
    ${p.count ? panel(tp('Goes in', '會放入去'), html`<div class="t-pad">${rows(p.files.map((f) => ({ name: f.name, detail: size(f.size) })), 'draft')}
      ${p.count > p.files.length ? html`<p class="muted">${tp(`And ${p.count - p.files.length} more.`, `仲有 ${p.count - p.files.length} 個。`)}</p>` : nothing}</div>`) : nothing}`;
}

export function quickPack(ask: <T>(request: object) => Promise<T>, act: Act, busy: boolean): TemplateResult {
  const look = () => { shown = folder.trim(); made = ''; refresh('machines:pack'); };
  return html`<div class="t-col">
    ${panel(tp('Quick pack', '快速打包'), html`<div class="t-pad t-stack">
      ${pathField({ id: 'pack-folder', label: tp('Folder to pack', '要打包嘅資料夾'), value: folder, kind: 'folder', onChange: (v) => { folder = v; redraw(); }, update: redraw })}
      ${seg(tp('Make', '整做'), kind, [['zip', tp('Zip file', 'Zip 檔')], ['exe', tp('Unpacking exe', '自動解開嘅 exe')]], (v) => { kind = v; made = ''; redraw(); })}
      <p class="muted">${tp('The new file goes beside the folder and never replaces one. Keys, password files and private folders such as .git and .ssh are left out. This check is by name and a look at the start of each file, so read the list before you share it.', '新檔案放喺資料夾隔籬，唔會蓋過任何舊檔。鎖匙、密碼檔同 .git、.ssh 呢啲私人資料夾唔會放入去。呢個檢查淨係睇檔名同每個檔案開頭，分享之前要睇過張清單。')}</p>
      <div class="row">${btn(tp('See what goes in', '睇下有乜'), look, { kind: kind && shown === folder.trim() ? 'outlined' : 'filled', icon: 'search', disabled: !folder.trim() })}</div></div>`)}
    ${made ? note('ok', tp(`Ready: ${made}`, `整好喇：${made}`)) : nothing}
    ${shown ? load<Plan>(`machines:pack:${kind}:${shown}`, () => ask({ op: 'pack-preview', folder: shown, kind }), (p) => planView(p, act, busy)) : nothing}
  </div>`;
}
