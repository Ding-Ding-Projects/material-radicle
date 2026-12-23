// "#/git/new": make a repository. It starts as a folder in the workspace with a README and a first
// commit (or as a folder that is already there), and is then shared with `rad init`.
import { html, nothing, TemplateResult } from 'lit';
import { btn, textField } from '../../c';
import { canAct, capabilities, runBridge, WHY_NO_BRIDGE, WHY_OUTDATED } from '../../bridge';
import { t } from '../../i18n';
import { load, refresh } from '../../load';
import { record, sound, toast } from '../../ui';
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
  if (f.from === 'folder' && !f.folder) return 'Choose a folder.';
  if (!f.name) return 'Give the repository a name.';
  if (!NAME.test(f.name)) return 'Use letters, digits, dots, dashes or underscores in the name, without spaces.';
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
      toast(`The repository was not created: ${r.error ?? r.output}`, { tone: 'error', timeout: 12000 });
      sound('error');
      refresh('git:');
      return;
    }
    output = r.output;
  }
  busy = false;
  const dir = form.from === 'empty' ? form.name : form.folder;
  toast(`Created ${form.name}`);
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
    ? html`<fieldset class="choices"><legend>Folder</legend>${list.map((w) => choice('folder', form.folder === w.name, w.name, 'Not shared yet. It needs at least one commit.', () => { form.folder = w.name; form.name = w.name; update(); }))}</fieldset>`
    : html`<p>Every Git folder in the workspace is already shared.</p>`);
}

export function newRepoView(update: () => void): TemplateResult {
  const why = blocked(form, canAct(), capabilities().outdated);
  return html`${pageHeader(t('repos.new'), 'Makes a repository on your node.')}
    ${card(html`<form class="guided-form" @submit=${(e: Event) => { e.preventDefault(); void create(update); }}>
      <fieldset class="choices"><legend>Start with</legend>
        ${choice('from', form.from === 'empty', 'An empty repository', 'With a README, ready to clone.', () => { form.from = 'empty'; update(); })}
        ${choice('from', form.from === 'folder', 'A folder in the workspace', 'Keeps its files and Git history.', () => { form.from = 'folder'; update(); })}</fieldset>
      ${form.from === 'folder' && canAct() ? folders(update) : nothing}
      ${textField('Repository name', form.name, (v) => { form.name = v.trim(); update(); }, { placeholder: 'my-project' })}
      ${textField('Description (optional)', form.description, (v) => { form.description = v; })}
      <fieldset class="choices"><legend>Who can see it</legend>
        ${choice('visibility', !form.private, 'Public', 'Anyone can find and copy it. Copies cannot be called back.', () => { form.private = false; update(); })}
        ${choice('visibility', form.private, 'Private', 'Only you and people you allow can fetch it.', () => { form.private = true; update(); })}</fieldset>
      <p class="help">${t('repos.keepOn')}</p>
      <div class="row">${btn(busy ? 'Creating' : 'Create repository', () => void create(update), { icon: 'create_new_folder', important: true, disabled: busy || Boolean(why), why })}
        ${btn(t('action.cancel'), () => history.back(), { kind: 'text' })}</div></form>`)}`;
}
