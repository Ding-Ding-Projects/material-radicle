// "#/git/new": make a repository. It starts as a folder in the workspace with a README and a first
// commit (or as a folder that is already there), and is then shared with `rad init`.
import { nothing, TemplateResult } from 'lit';
import { btn, textField } from '../../c';
import { canAct, capabilities, runBridge, WHY_NO_BRIDGE, WHY_OUTDATED } from '../../bridge';
import { t } from '../../i18n';
import { load, refresh } from '../../load';
import { record, sound, toast } from '../../ui';
import { html, say } from '../../words';
import { bi, hub } from '../github/l';
import { card, pageHeader } from '../parts';

export interface NewRepo { from: 'empty' | 'folder'; name: string; folder: string; description: string; private: boolean }
const form: NewRepo = { from: 'empty', name: '', folder: '', description: '', private: false };
let busy = false;

const NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/;

/** The host actions that make it, in order. */
export function steps(f: NewRepo): { op: `git-${string}`; [k: string]: unknown }[] {
  const dir = f.from === 'empty' ? f.name : f.folder;
  const share = { op: 'git-rad-init' as const, dir, name: f.name, description: f.description, private: f.private };
  return f.from === 'empty' ? [{ op: 'git-init', name: f.name, readme: true }, share] : [share];
}

/** Why the form cannot be sent, or an empty string. */
export function blocked(f: NewRepo, can: boolean, outdated = false): string {
  if (!can) return WHY_NO_BRIDGE;
  if (outdated && f.from === 'empty') return WHY_OUTDATED;
  if (f.from === 'folder' && !f.folder) return bi('Choose a folder.', '揀個資料夾。');
  if (!f.name) return bi('Give the repository a name.', '幫倉庫改個名。');
  if (!NAME.test(f.name)) return bi('Use letters, digits, dots, dashes or underscores in the name, without spaces.', '名入面用字母、數字、點、橫線或者底線，唔好有空格。');
  return '';
}

async function create(update: () => void): Promise<void> {
  if (busy || blocked(form, canAct(), capabilities().outdated)) return;
  busy = true; update();
  let output = '';
  for (const op of steps(form)) {
    const r = await runBridge(op);
    if (!r.ok) {
      busy = false;
      toast(`${bi('The repository was not created:', '倉庫開唔到：')} ${r.error ?? r.output}`, { tone: 'error', timeout: 12000 });
      sound('error');
      refresh('git:');
      return;
    }
    output = r.output;
  }
  busy = false;
  const dir = form.from === 'empty' ? form.name : form.folder;
  toast(`${bi('Created', '開好咗')} ${form.name}`);
  sound('success');
  record('git', `created ${form.name}`);
  Object.assign(form, { name: '', folder: '', description: '' });
  refresh();
  // The host does not list private repositories in its pages, so those open as a working copy.
  const rid = !form.private && output.match(/rad:z[1-9A-HJ-NP-Za-km-z]+/)?.[0];
  form.private = false;
  location.hash = rid ? `#/repo/${encodeURIComponent(rid)}/source` : `#/git/${encodeURIComponent(dir)}/radicle`;
}

function choice(name: string, on: boolean, title: string, help: string, pick: () => void): TemplateResult {
  return html`<label class="choice ${on ? 'on' : ''}"><input type="radio" name=${name} .checked=${on} @change=${pick}><span><strong>${title}</strong><small>${help}</small></span></label>`;
}

function folders(update: () => void): TemplateResult {
  return load('git:unshared', async () => {
    const r = await runBridge({ op: 'git-workspaces' });
    if (!r.ok) throw new Error(r.error ?? r.output);
    return (JSON.parse(r.output || '[]') as { name: string; rid: string }[]).filter((w) => !w.rid);
  }, (list) => list.length
    ? html`<fieldset class="choices"><legend>${bi('Folder', '資料夾')}</legend>${list.map((w) => choice('folder', form.folder === w.name, w.name, bi('Not shared yet. It needs at least one commit.', '未分享，起碼要有一個 commit。'), () => { form.folder = w.name; form.name = w.name; update(); }))}</fieldset>`
    : html`<p>${bi('Every Git folder in the workspace is already shared.', '工作區嘅 Git 資料夾全部分享咗喇。')}</p>`);
}

export function newRepoView(update: () => void): TemplateResult {
  const why = blocked(form, canAct(), capabilities().outdated);
  return html`${pageHeader(t('repos.new'), bi(say('Makes a repository on your node.'), hub() ? '喺你部伺服器開一個倉庫。' : '喺你個節點開一個倉庫。'))}
    ${card(html`<form class="guided-form" @submit=${(e: Event) => { e.preventDefault(); void create(update); }}>
      <fieldset class="choices"><legend>${bi('Start with', '由乜嘢開始')}</legend>
        ${choice('from', form.from === 'empty', bi('An empty repository', '空倉庫'), bi('With a README, ready to clone.', '有 README，即刻可以複製。'), () => { form.from = 'empty'; update(); })}
        ${choice('from', form.from === 'folder', bi('A folder in the workspace', '工作區入面嘅資料夾'), bi('Keeps its files and Git history.', '保留入面嘅檔案同 Git 紀錄。'), () => { form.from = 'folder'; update(); })}</fieldset>
      ${form.from === 'folder' && canAct() ? folders(update) : nothing}
      ${textField(bi('Repository name', '倉庫名'), form.name, (v) => { form.name = v.trim(); update(); }, { placeholder: 'my-project' })}
      ${textField(bi('Description (optional)', '簡介（可以唔填）'), form.description, (v) => { form.description = v; })}
      <fieldset class="choices"><legend>${bi('Who can see it', '邊個睇到')}</legend>
        ${choice('visibility', !form.private, bi('Public', '公開'), bi('Anyone can find and copy it. Copies cannot be called back.', '任何人都搵到同抄到，抄咗就收唔返。'), () => { form.private = false; update(); })}
        ${choice('visibility', form.private, bi('Private', '私人'), bi('Only you and people you allow can fetch it.', '只有你同你准許嘅人攞到。'), () => { form.private = true; update(); })}</fieldset>
      <p class="help">${t('repos.keepOn')}</p>
      <div class="row">${btn(busy ? bi('Creating', '開緊') : bi('Create repository', '開倉庫'), () => void create(update), { icon: 'create_new_folder', important: true, disabled: busy || Boolean(why), why })}
        ${btn(t('action.cancel'), () => history.back(), { kind: 'text' })}</div></form>`)}`;
}
