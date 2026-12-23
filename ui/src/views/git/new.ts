// "#/git/new": create a repository. It starts as a folder in the workspace and is then shared with
// `rad init`; nothing is uploaded anywhere by this page itself.
import { nothing, TemplateResult } from 'lit';
import { btn, textField, toggle } from '../../c';
import { canAct, canGit, runBridge, WHY_NO_BRIDGE } from '../../bridge';
import { WHY_NO_GIT } from './can';
import { toast } from '../../ui';
import { load, refresh } from '../../load';
import { card } from '../parts';
import { pageHeader } from '../parts';
import { html } from '../../words';
import { bi } from '../github/l';

export interface NewRepo { from: 'empty' | 'folder'; name: string; folder: string; description: string; private: boolean }
const form: NewRepo = { from: 'empty', name: '', folder: '', description: '', private: false };
let busy = false;

export const NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/;

/** The host actions that create it, in order. */
export function steps(f: NewRepo): Record<string, unknown>[] {
  const dir = f.from === 'empty' ? f.name : f.folder;
  const init = { op: 'git-rad-init', dir, name: f.name, description: f.description, private: f.private };
  return f.from === 'empty' ? [{ op: 'git-init', name: f.name, readme: true }, init] : [init];
}

/** Why the button is off, or an empty string. */
export function blocked(f: NewRepo, git: boolean, acts: boolean): string {
  if (!git) return WHY_NO_GIT;
  if (!acts) return WHY_NO_BRIDGE;
  if (!NAME.test(f.name)) return bi('Use letters, digits, dots, dashes or underscores in the name.', '名入面用字母、數字、點、橫線或者底線。');
  if (f.from === 'folder' && !f.folder) return bi('Choose a folder.', '揀個資料夾。');
  return '';
}

async function create(update: () => void): Promise<void> {
  busy = true; update();
  for (const op of steps(form)) {
    const r = await runBridge(op as never);
    if (!r.ok) { busy = false; toast(`${bi('That did not work:', '唔得：')} ${r.error ?? r.output}`, { tone: 'error', timeout: 12000 }); refresh(); return; }
  }
  busy = false;
  toast(bi('Repository created', '倉庫開好咗'));
  const dir = form.from === 'empty' ? form.name : form.folder;
  Object.assign(form, { name: '', folder: '', description: '' });
  refresh();
  location.hash = `#/git/${encodeURIComponent(dir)}/radicle`;
}

function choice(name: string, on: boolean, title: string, help: string, pick: () => void): TemplateResult {
  return html`<label class="words-choice ${on ? 'on' : ''}"><input type="radio" name=${name} .checked=${on} @change=${pick}><span><strong>${title}</strong><small>${help}</small></span></label>`;
}

export function newRepoView(update: () => void): TemplateResult {
  const set = <K extends keyof NewRepo>(k: K, v: NewRepo[K]) => { form[k] = v; update(); };
  const why = blocked(form, canGit(), canAct());
  return html`<div class="hub-narrow">${pageHeader(bi('Create a new repository', '開新倉庫'), bi('It starts on your own server. Nothing is uploaded to a company.', '喺你自己部伺服器開始，冇嘢上載去任何公司。'))}
    ${card(html`<form class="guided-form" @submit=${(e: Event) => e.preventDefault()}>
      <div class="words-choices">${choice('from', form.from === 'empty', bi('Start empty', '由零開始'), bi('With a README, ready to clone.', '有 README，即刻可以複製。'), () => set('from', 'empty'))}
        ${choice('from', form.from === 'folder', bi('Use a folder I have', '用我現有嘅資料夾'), bi('Keeps its files and Git history.', '保留入面嘅檔案同 Git 紀錄。'), () => set('from', 'folder'))}</div>
      ${form.from === 'folder' && canGit() ? load('git:new:workspaces', async () => JSON.parse((await runBridge({ op: 'git-workspaces' })).output || '[]') as { name: string; rid: string }[], (list) => {
        const free = list.filter((w) => !w.rid);
        return free.length ? html`<div class="words-choices" role="group" aria-label=${bi('Folder', '資料夾')}>${free.map((w) => choice('folder', form.folder === w.name, w.name, bi('A working copy that is not shared yet.', '未分享嘅工作副本。'), () => { form.folder = w.name; if (!form.name) form.name = w.name; update(); }))}</div>`
          : html`<p>${bi('No folder in the workspace is waiting to be shared.', '工作區冇未分享嘅資料夾。')}</p>`;
      }) : nothing}
      ${textField(bi('Repository name', '倉庫名'), form.name, (v) => set('name', v.trim()), { supporting: bi('Other people may use the same name.', '其他人可能用同一個名。') })}
      <p class="help">${bi('You become the first maintainer. You can add others later, and they share ownership with you.', '你係第一位維護者，之後可以加人，大家一齊擁有。')}</p>
      ${textField(bi('Description (optional)', '簡介（可以唔填）'), form.description, (v) => { form.description = v; })}
      <div class="words-choices">${choice('vis', !form.private, bi('Public', '公開'), bi('Anyone can find, clone and mirror it. A copy someone made cannot be called back.', '任何人都可以搵到、複製同鏡像，人哋抄咗就收唔返。'), () => set('private', false))}
        ${choice('vis', form.private, bi('Private', '私人'), bi('Only you and people you choose can get it.', '只有你同指定嘅人攞到。'), () => set('private', true))}</div>
      <div class="row">${btn(busy ? bi('Creating…', '開緊…') : bi('Create repository', '開倉庫'), () => { void create(update); }, { important: true, disabled: busy || !!why, why })}
        ${btn(bi('Cancel', '取消'), () => history.back(), { kind: 'text' })}</div>
      <p class="help">${bi('The same on the command line:', '指令列一樣做到：')} <code>rad init</code></p>
    </form>`)}</div>`;
}
