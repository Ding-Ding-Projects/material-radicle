import { encryptedCopy } from './encrypted-copy';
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
import { newRun, Run, runCard, step, tick } from '../../steps-progress';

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

let run: Run | null = null;
let made: { rid: string; dir: string; private: boolean } | null = null;

const LABELS = (f: NewRepo) => [
  ...(f.from === 'empty' ? [bi('Make the folder with a README and a first commit', '開資料夾，加 README 同第一個 commit')] : []),
  bi(say('Make the repository on this node'), '喺呢個節點開倉庫'),
  ...(f.private ? [] : [{ label: bi(say('Announce it to the network'), '話俾網絡知'), background: true }]),
];

/**
 * Makes the repository in real steps. Only the steps on this node are waited on: as soon as the
 * repository exists it can be opened, committed to and pushed to, and announcing to the network
 * carries on in the background. Try again picks up the repository already made.
 */
async function create(update: () => void): Promise<void> {
  if (busy || blocked(form, canAct(), capabilities().noRepos)) return;
  const f = { ...form };
  const again = run?.steps.some((x) => x.state === 'fail') && run.title.endsWith(f.name);
  if (!again) { run = newRun(bi(`Making ${f.name}`, `開緊 ${f.name}`), LABELS(f), 120_000); made = null; }
  const r = run!;
  r.ended = undefined; r.cancelled = false;
  busy = true; tick(r, update); update();
  const ops = steps(f);
  const announce = !f.private;
  try {
    for (let i = 0; i < ops.length; i++) {
      if (r.steps[i].state === 'done' || r.steps[i].state === 'warn') continue;
      const res = await step(r, i, () => runBridge(ops[i]), update);
      if (r.cancelled) return;
      if (!res.ok) { r.steps[i].state = 'fail'; r.steps[i].detail = res.error ?? res.output; sound('error'); return; }
      r.steps[i].state = 'done';
      if (ops[i].op === 'git-rad-init') {
        const rid = res.output.match(/rad:z[1-9A-HJ-NP-Za-km-z]+/)?.[0] ?? '';
        let info: { warning?: string | null; made?: boolean } = {};
        try { info = JSON.parse(res.output.split('\n').slice(1).join('\n') || '{}'); } catch { /* plain output */ }
        made = { rid, dir: f.from === 'empty' ? f.name : f.folder, private: f.private };
        r.steps[i].detail = `${info.made === false ? bi('Picked up the repository made earlier:', '用返之前開好嘅倉庫：') : bi('Repository id:', '倉庫 ID：')} ${rid}`;
        if (info.warning) { r.steps[i].state = 'warn'; r.steps[i].detail += ` ${info.warning}`; }
        record('git', `created ${f.name}`);
        refresh();
      }
    }
  } catch (e) {
    const i = r.steps.findIndex((x) => x.state === 'run');
    if (i >= 0) { r.steps[i].state = 'fail'; r.steps[i].detail = (e as Error).message; }
    sound('error');
    return;
  } finally {
    busy = false;
    if (!announce || r.steps.some((x) => x.state === 'fail') || r.cancelled) { r.ended = r.steps.some((x) => x.state === 'fail') ? undefined : Date.now(); tick(r, update); update(); }
  }
  if (!made) return;
  toast(`${bi('Created', '開好咗')} ${f.name}`);
  sound('success');
  Object.assign(form, { name: '', folder: '', description: '', private: false });
  if (announce) void announceInBackground(r, made.dir, update);
  update();
}

async function announceInBackground(r: Run, dir: string, update: () => void): Promise<void> {
  const i = r.steps.length - 1;
  busy = false;
  try {
    const res = await step({ ...r, limitMs: 90_000 } as Run, i, () => runBridge({ op: 'git-rad-announce', dir }), update);
    r.steps[i].state = res.ok ? 'done' : 'warn';
    r.steps[i].detail = res.ok ? bi(say('Other nodes can find it now.'), '其他節點而家搵到佢。') : (res.error ?? res.output);
  } catch (e) { r.steps[i].state = 'warn'; r.steps[i].detail = (e as Error).message; }
  r.ended = Date.now(); tick(r, update); update();
}

function openMade(): void {
  if (!made) return;
  // The host does not list private repositories in its pages, so those open as a working copy.
  location.hash = !made.private && made.rid ? `#/repo/${encodeURIComponent(made.rid)}/source` : `#/git/${encodeURIComponent(made.dir)}/radicle`;
}

function progressCard(update: () => void): TemplateResult {
  if (!run) return html``;
  const r = run;
  const last = r.steps.length - 1;
  const retryAnnounce = made && r.steps[last]?.state === 'warn' && !made.private ? () => { r.ended = undefined; tick(r, update); void announceInBackground(r, made!.dir, update); } : undefined;
  const extra = html`${made ? btn(bi('Open the repository', '打開倉庫'), openMade, { icon: 'folder_open', important: true }) : nothing}
    ${made ? btn(bi('Commit and push in its folder', '喺佢個資料夾 commit 同推送'), () => { location.hash = `#/git/${encodeURIComponent(made!.dir)}`; }, { kind: 'text' }) : nothing}
    ${retryAnnounce ? btn(bi(say('Announce again'), '再話俾網絡知'), retryAnnounce, { icon: 'campaign', kind: 'text' }) : nothing}`;
  return card(runCard(r, { retry: () => void create(update), cancel: busy ? () => { r.cancelled = true; busy = false; const i = r.steps.findIndex((x) => x.state === 'run'); if (i >= 0) { r.steps[i].state = 'fail'; r.steps[i].detail = bi('Cancelled. Whatever was already made is kept; Try again carries on from here.', '取消咗。已經整好嘅嘢會保留，撳「再試」由呢度繼續。'); } tick(r, update); update(); } : undefined, extra }));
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
  const why = blocked(form, canAct(), capabilities().noRepos);
  return html`${pageHeader(t('repos.new'), bi(say('Makes a repository on your node.'), hub() ? '喺你部伺服器開一個倉庫。' : '喺你個節點開一個倉庫。'))}
    ${progressCard(update)}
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
      <div class="row">${btn(bi('Public with encrypted files', '公開分享加密檔案'), () => encryptedCopy(form.name, form.from === 'folder' ? form.folder : undefined), { kind: 'tonal', icon: 'lock', disabled: busy || !canAct() || (form.from === 'folder' && !form.folder) })}</div>
      <div class="row">${btn(busy ? bi('Creating', '開緊') : bi('Create repository', '開倉庫'), () => void create(update), { icon: 'create_new_folder', important: true, disabled: busy || Boolean(why), why })}
        ${btn(t('action.cancel'), () => history.back(), { kind: 'text' })}</div></form>`)}`;
}
