// The installer builder: choose the folder with a program in it, look at what goes in, then build
// one setup exe for the current account.
import { TemplateResult, nothing } from 'lit';
import { html } from '../../words';
import { tp } from '../../i18n';
import { btn, select, textField } from '../../c';
import { load, redraw, refresh } from '../../load';
import { pathField } from '../../pathfield';
import { note, panel } from './parts';

interface Plan { folder: string; count: number; bytes: number; programs: string[]; left: { name: string }[]; leftCount: number }
type Act = <T>(what: string, request: object, done: (value: T) => string) => Promise<void>;

const form = { folder: '', name: '', version: '1.0.0', publisher: '', main: '' };
const set = (key: keyof typeof form) => (v: string) => { form[key] = v; redraw(); };
let shown = '';

function setUp(p: Plan, act: Act, busy: boolean): TemplateResult {
  if (!p.programs.length) return note('bad', tp('This folder has no program (.exe) to install.', '呢個資料夾冇程式（.exe）可以裝。'));
  const main = p.programs.includes(form.main) ? form.main : p.programs[0];
  const build = () => void act<{ target: string }>(tp('Building the installer', '整緊安裝程式'), { op: 'setup-build', folder: p.folder, name: form.name.trim(), version: form.version.trim(), publisher: form.publisher.trim(), main },
    (r) => tp(`Ready: ${r.target}. It was not run.`, `整好喇：${r.target}。冇行過佢。`));
  return panel(tp('The installer', '安裝程式'), html`<div class="t-pad t-stack">
    <p>${tp(`${p.count} files, ${+(p.bytes / 1024 ** 2).toFixed(1)} MB go in.`, `會放入 ${p.count} 個檔案，${+(p.bytes / 1024 ** 2).toFixed(1)} MB。`)}</p>
    ${p.leftCount ? note('warn', tp(`Left out as secret or unreadable (${p.leftCount}): ${p.left.slice(0, 8).map((f) => f.name).join(', ')}`, `${p.leftCount} 個冇放入去，因為似係秘密或者讀唔到：${p.left.slice(0, 8).map((f) => f.name).join('、')}`)) : nothing}
    ${textField(tp('Program name', '程式名'), form.name, set('name'))}
    ${textField(tp('Version', '版本'), form.version, set('version'))}
    ${textField(tp('Publisher (optional)', '出版者（可以唔填）'), form.publisher, set('publisher'))}
    ${select(tp('The Start menu opens', '開始功能表開邊個'), main, p.programs.map((n): [string, string] => [n, n]), set('main'), 'setup-main')}
    <p class="muted">${tp('Setup installs for one account without administrator rights, adds a Start menu entry and can be removed from installed apps. It is not signed, so Windows may warn whoever runs it. It is saved beside the folder and replaces nothing.', '安裝程式淨係裝俾一個帳戶，唔使管理員權限，會加入開始功能表，亦可以喺已安裝應用程式度移除。冇簽名，行嘅人可能會見到 Windows 警告。檔案放喺資料夾隔籬，唔會蓋過任何嘢。')}</p>
    <div class="row">${btn(tp('Build the installer', '整安裝程式'), build, { important: true, kind: 'filled', icon: 'deployed_code', disabled: busy || !form.name.trim() || !form.version.trim() })}</div></div>`);
}

export function installerBuilder(ask: <T>(request: object) => Promise<T>, act: Act, busy: boolean): TemplateResult {
  const look = () => {
    shown = form.folder.trim();
    if (!form.name) form.name = shown.split(/[\\/]/).filter(Boolean).pop() ?? '';
    refresh('machines:setup');
  };
  return html`<div class="t-col">
    ${panel(tp('Installer builder', '安裝程式製作'), html`<div class="t-pad t-stack">
      ${pathField({ id: 'setup-folder', label: tp('Folder with the program', '放程式嘅資料夾'), value: form.folder, kind: 'folder', onChange: set('folder'), update: redraw })}
      <div class="row">${btn(tp('See what goes in', '睇下有乜'), look, { kind: shown === form.folder.trim() && shown ? 'outlined' : 'filled', icon: 'search', disabled: !form.folder.trim() })}</div></div>`)}
    ${shown ? load<Plan>(`machines:setup:${shown}`, () => ask({ op: 'setup-preview', folder: shown }), (p) => setUp(p, act, busy)) : nothing}
  </div>`;
}
