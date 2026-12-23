// "#/repo/<id>/settings". With Radicle words it is the identity document as it always was. With
// GitHub words it is laid out as repository settings; changes are still one signed proposal.
import { nothing, TemplateResult } from 'lit';
import { RepoSummary, shortId } from '../../api';
import { btn, select, textField, toggle } from '../../c';
import { canAct } from '../../bridge';
import { confirm, superConfirm, toast } from '../../ui';
import { card } from '../parts';
import { parseIdentityDoc, parseProposals, IdentityDoc } from '../../parse/identity';
import { identityPanel, updateOp } from '../node/identity-doc';
import { hostData, redraw, whyNoHost } from '../node/shared';
import { act as run, actionBtn, didOf, selfDid } from './common';
import { load } from '../../load';
import { makePublic, mirrored } from '../github/header';
import { html, say } from '../../words';
import { bi, hub } from '../github/l';

export interface Settings { name: string; description: string; defaultBranch: string; threshold: number; visibility: 'public' | 'private'; add: string; remove: string[]; allow: string; why: string }
const drafts = new Map<string, Settings>();
const scope = new Map<string, string>();

export const fromDoc = (d: IdentityDoc): Settings => ({ name: d.name, description: d.description, defaultBranch: d.defaultBranch, threshold: d.threshold, visibility: d.visibility, add: '', remove: [], allow: '', why: '' });

/** The fields that differ from the document, as the form of the identity page takes them. */
export function changesOf(doc: IdentityDoc, s: Settings): { title: string; description: string; delegate: string; rescind: string; threshold: string; visibility: string; allow: string; disallow: string; name: string; projectDescription: string; defaultBranch: string } {
  const out = {
    delegate: s.add.trim(), rescind: s.remove.join(' '), threshold: s.threshold !== doc.threshold ? String(s.threshold) : '',
    visibility: s.visibility !== doc.visibility ? s.visibility : '', allow: s.allow.trim(), disallow: '',
    name: s.name.trim() !== doc.name ? s.name.trim() : '', projectDescription: s.description.trim() !== doc.description ? s.description.trim() : '',
    defaultBranch: s.defaultBranch.trim() !== doc.defaultBranch ? s.defaultBranch.trim() : '',
  };
  const listed = Object.entries(out).filter(([, v]) => v).map(([k]) => k);
  const title = listed.length ? `Update ${listed.join(', ')}` : '';
  return { ...out, title: title || 'Update settings', description: s.why.trim() || title || 'Update settings' };
}

/** More than half of the maintainers, whatever the merge threshold is. */
export const needed = (maintainers: number) => Math.floor(maintainers / 2) + 1;

async function propose(rid: string, doc: IdentityDoc, s: Settings): Promise<void> {
  const built = updateOp(rid, changesOf(doc, s));
  if ('error' in built) { toast(built.error, { tone: 'error', timeout: 10000 }); return; }
  if (s.remove.length && !(await confirm(bi('Remove maintainers?', '移除維護者？'), bi(`The proposal removes ${s.remove.length}. Once approved they can no longer change the repository.`, `呢個提議移除 ${s.remove.length} 位。批准之後佢哋就改唔到呢個倉庫。`), bi('Propose', '提議')))) return;
  if (s.visibility === 'public' && doc.visibility === 'private' && !(await confirm(bi('Make this repository public?', '將倉庫公開？'), bi('Once approved, anyone can copy it. Copies cannot be taken back.', '批准之後任何人都可以複製，複製咗就收唔返。'), bi('Propose', '提議')))) return;
  if (await run(built.op, bi('Change proposed', '已提議改動'))) { drafts.delete(rid); redraw(); }
}

function general(repo: RepoSummary, s: Settings): TemplateResult {
  return card(html`<h2 id="settings-general">${bi('General', '一般')}</h2>
    <div class="hub-fields">${textField(bi('Repository name', '倉庫名'), s.name, (v) => (s.name = v))}${textField(bi('Default branch', '預設分支'), s.defaultBranch, (v) => (s.defaultBranch = v))}</div>
    ${textField(bi('Description', '簡介'), s.description, (v) => (s.description = v))}`);
}

function maintainers(repo: RepoSummary, doc: IdentityDoc, s: Settings, me: string, update: () => void): TemplateResult {
  const n = doc.delegates.length;
  return card(html`<h2 id="settings-maintainers">${bi('Maintainers', '維護者')} <span class="count-pill">${n}</span></h2>
    <ul class="hub-rows">${doc.delegates.map((d) => html`<li><span data-user-text>${repo.delegates.find((x) => didOf(x.id) === d)?.alias ?? ''}</span><code title=${d}>${shortId(d)}</code>${d === me ? html`<span class="hub-pill">${bi('You', '你')}</span>` : nothing}
      <span class="grow">${s.remove.includes(d) ? bi('Will be removed', '將會移除') : bi('Can merge and change settings', '可以合併同改設定')}</span>
      ${btn(s.remove.includes(d) ? bi('Keep', '保留') : bi('Remove', '移除'), () => { s.remove = s.remove.includes(d) ? s.remove.filter((x) => x !== d) : [...s.remove, d]; update(); }, { kind: 'text', disabled: !canAct() })}</li>`)}</ul>
    ${textField(bi('Add a maintainer (account ID, starts with did:key:)', '加維護者（帳戶 ID，以 did:key: 開頭）'), s.add, (v) => (s.add = v.trim()))}
    <fieldset class="hub-radios"><legend>${bi('Maintainers needed to merge', '幾多位維護者合併先算數')}</legend>${Array.from({ length: n }, (_, k) => k + 1).map((k) => html`<label class="words-choice ${s.threshold === k ? 'on' : ''}"><input type="radio" name="threshold" .checked=${s.threshold === k} @change=${() => { s.threshold = k; update(); }}><span>${k} ${bi(k === 1 ? 'maintainer' : 'maintainers', '位維護者')}</span></label>`)}</fieldset>
    <p class="help">${bi('This counts maintainers who push the merge, not approving reviews. Changes to these settings always need more than half of the maintainers.', '呢個數係推送合併嘅維護者，唔係批准嘅審查。改呢啲設定永遠要多過一半維護者同意。')}</p>`);
}

function access(doc: IdentityDoc, s: Settings, update: () => void): TemplateResult {
  return card(html`<h2 id="settings-access">${bi('Access', '存取')}</h2>
    ${select(bi('Who can get it', '邊個攞到'), s.visibility, [['public', bi('Public', '公開')], ['private', bi('Private', '私人')]], (v) => { s.visibility = v as Settings['visibility']; update(); })}
    ${s.visibility === 'private' ? html`${doc.allow.length ? html`<p>${bi('Already allowed:', '已經准許：')} ${doc.allow.map((d) => html`<code title=${d}>${shortId(d)}</code> `)}</p>` : nothing}${textField(bi('Also allow (account ID)', '另外准許（帳戶 ID）'), s.allow, (v) => (s.allow = v.trim()))}` : html`<p>${bi('Anyone can find, clone and mirror this repository.', '任何人都可以搵到、複製同鏡像呢個倉庫。')}</p>`}`);
}

function mirroring(repo: RepoSummary, update: () => void): TemplateResult {
  const rid = repo.rid;
  return card(html`<h2 id="settings-mirroring">${bi('Mirroring', '鏡像')}</h2>
    <p class="help">${bi('Only for your server. It applies at once and nobody has to approve it.', '只關你部伺服器事，即時生效，唔使人批准。')}</p>
    ${load(`mirrored:${rid}:${canAct()}`, () => mirrored(rid), (on) => toggle(bi('Mirror on your server', '喺你部伺服器鏡像'), !!on, (v) => { void run({ op: v ? 'seed' : 'unseed', rid }, v ? bi('Now mirrored', '開始鏡像') : bi('Stopped mirroring', '停咗鏡像')).then(update); }, bi(`Keeps a full copy and shares it. ${repo.seeding} servers do this.`, `保留完整副本兼分享出去，而家有 ${repo.seeding} 部咁做。`)))}
    ${select(bi('Copy branches from', '抄邊個嘅分支'), scope.get(rid) ?? 'followed', [['followed', bi('Maintainers and people I follow', '維護者同我追蹤嘅人')], ['all', bi('Everyone', '所有人')]], (v) => { scope.set(rid, v); void run({ op: 'seed-policy', rid, scope: v }, bi('Saved', '儲存咗')); })}`);
}

function danger(repo: RepoSummary, doc: IdentityDoc, s: Settings): TemplateResult {
  const rid = repo.rid;
  const other = doc.visibility === 'private' ? 'public' : 'private';
  const row = (title: string, help: string, button: TemplateResult) => html`<li><div class="grow"><strong>${title}</strong><span class="help">${help}</span></div>${button}</li>`;
  return card(html`<h2 id="settings-danger">${bi('Danger zone', '危險區')}</h2><ul class="hub-rows">
    ${row(other === 'private' ? bi('Make this repository private', '將倉庫轉私人') : bi('Make this repository public', '將倉庫公開'), other === 'private' ? bi('Only maintainers and chosen people get new work. Servers that already have a copy keep it.', '之後只有維護者同指定嘅人攞到新嘢，已經有副本嘅伺服器照樣保留。') : bi('Anyone can copy it from then on. That cannot be taken back.', '之後任何人都可以複製，收唔返。'),
      other === 'public' ? makePublic(repo) : actionBtn(bi('Make private', '轉私人'), () => { void propose(rid, doc, { ...fromDoc(doc), visibility: other, why: s.why }); }, { kind: 'outlined' }))}
    ${row(bi('Stop mirroring on your server', '停止喺你部伺服器鏡像'), bi('Your server stops sharing it. Other mirrors go on.', '你部伺服器唔再分享，其他鏡像照舊。'),
      actionBtn(bi('Stop mirroring', '停止鏡像'), async () => { if (await superConfirm(say('this repository on this node'), repo.name, bi('Stop mirroring', '停止鏡像'))) await run({ op: 'unseed', rid }, bi('Stopped mirroring', '停咗鏡像')); }, { kind: 'outlined' }))}
    ${row(bi('Delete from your server', '喺你部伺服器刪除'), bi('Removes your server’s copy, including branches you never pushed elsewhere.', '移走你部伺服器嘅副本，連未推去其他地方嘅分支都冇埋。'),
      actionBtn(bi('Delete copy', '刪除副本'), async () => { if (await superConfirm(bi('your copy of this repository', '你嘅呢個倉庫副本'), repo.name, bi('Delete', '刪除'))) await run({ op: 'clean', rid }, bi('Removed', '移走咗')); }, { kind: 'outlined' }))}
  </ul><p class="help">${bi('No one can delete a public repository everywhere. You can only remove it from servers you run.', '公開咗嘅倉庫冇人可以喺所有地方刪除，只可以喺你自己嘅伺服器移走。')}</p>`, 'hub-danger');
}

function history(output: string): TemplateResult {
  const list = parseProposals(output);
  return list.length ? html`<ul class="hub-rows">${list.map((p) => html`<li><div class="grow"><strong>${p.summary}</strong><span class="help">${p.detail}</span></div><span class="hub-pill">${p.status}</span></li>`)}</ul>`
    : html`<p>${bi('No proposed changes to show.', '冇提議中嘅改動。')}</p>`;
}

const SECTIONS: [string, string, string][] = [['general', 'General', '一般'], ['maintainers', 'Maintainers', '維護者'], ['access', 'Access', '存取'], ['history', 'Change history', '改動紀錄'], ['mirroring', 'Mirroring', '鏡像'], ['danger', 'Danger zone', '危險區']];

export function settingsPage(repo: RepoSummary, update: () => void): TemplateResult {
  const rid = repo.rid;
  if (!hub()) return identityPanel(rid);
  const form = (output: string) => {
    const doc = parseIdentityDoc(output);
    if (!doc) return html`<p class="help" role="note">${bi('The settings could not be read into a form. The original text is below.', '讀唔到設定做表格，原文喺下面。')}</p>`;
    const s = drafts.get(rid) ?? fromDoc(doc);
    drafts.set(rid, s);
    const n = doc.delegates.length;
    return html`${general(repo, s)}
      ${load(`hub-self:${canAct()}`, () => selfDid(), (me) => maintainers(repo, doc, s, me, update), () => maintainers(repo, doc, s, '', update))}
      ${access(doc, s, update)}
      <div class="hub-propose"><p>${bi(`Saving proposes the change and signs it with your key. It takes effect when more than half of the maintainers approve: ${needed(n)} of ${n}.`, `儲存即係提議改動，用你嘅鎖匙簽名。要多過一半維護者批准先生效：${n} 位要 ${needed(n)} 位。`)}</p>
        ${textField(bi('Why this change (optional)', '點解要改（可以唔填）'), s.why, (v) => (s.why = v))}
        ${actionBtn(bi('Propose changes', '提議改動'), () => { void propose(rid, doc, s); }, { important: true })}</div>
      ${card(html`<h2 id="settings-history">${bi('Change history', '改動紀錄')}</h2>${hostData(`id-list:${rid}`, { op: 'id-list', rid }, history)}
        <details><summary>${bi('Approve, decline, edit or withdraw a proposal', '批准、拒絕、改寫或撤回提議')}</summary>${identityPanel(rid)}</details>`)}
      ${mirroring(repo, update)}
      ${danger(repo, doc, s)}`;
  };
  return html`<div class="hub-settings">
    <nav class="hub-settings-nav" aria-label=${bi('Settings sections', '設定分頁')}>${SECTIONS.map(([id, en, zh]) => html`<button @click=${() => document.getElementById(`settings-${id}`)?.scrollIntoView({ block: 'start' })}>${bi(en, zh)}</button>`)}</nav>
    <div class="hub-main">${canAct() ? hostData(`id-doc:${rid}`, { op: 'inspect', rid, what: 'identity' }, form) : html`${card(html`<h2>${bi('Settings', '設定')}</h2>${whyNoHost()}`)}`}</div></div>`;
}
