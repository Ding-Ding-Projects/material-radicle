// A discussion thread: replies, editing, reactions and (on patches) removing a comment.
import { nothing, TemplateResult } from 'lit';
import { authorName, Comment } from '../../api';
import { btn, icon, textField } from '../../c';
import { canAct, WHY_NO_BRIDGE } from '../../bridge';
import { load } from '../../load';
import { md } from '../../markdown';
import { superConfirm, toast } from '../../ui';
import { t } from '../../i18n';
import { person, when } from '../parts';
import { didOf, selfDid } from './common';
import { html, say } from '../../words';
import { bi, hub } from '../github/l';

export const EMOJI = ['👍', '👎', '🎉', '❤️', '👀', '🚀'];

/** Comments in reading order, each with how deeply it is nested under the one it answers. */
export function threadOrder(list: Comment[], rootId = ''): { comment: Comment; depth: number }[] {
  const ids = new Set(list.map((c) => c.id));
  const children = new Map<string, Comment[]>();
  const tops: Comment[] = [];
  for (const c of list) {
    const parent = c.replyTo && c.replyTo !== rootId && c.replyTo !== c.id && ids.has(c.replyTo) ? c.replyTo : null;
    if (parent) children.set(parent, [...(children.get(parent) ?? []), c]);
    else tops.push(c);
  }
  const out: { comment: Comment; depth: number }[] = [];
  const seen = new Set<string>();
  const walk = (c: Comment, depth: number) => {
    if (seen.has(c.id)) return;
    seen.add(c.id);
    out.push({ comment: c, depth });
    for (const child of children.get(c.id) ?? []) walk(child, depth + 1);
  };
  for (const c of tops) walk(c, 0);
  for (const c of list) walk(c, 0); // replies that answer each other still appear
  return out;
}

export interface ThreadActions {
  key: string;
  update: () => void;
  comment(body: string, replyTo?: string): Promise<boolean>;
  edit?(commentId: string, body: string): Promise<boolean>;
  react(commentId: string, emoji: string, undo: boolean): Promise<boolean>;
  /** Only patches can take a reaction back or remove a comment with this rad version. */
  canUnreact?: boolean;
  redact?(commentId: string): Promise<boolean>;
  /** The first comment of an issue is its description, which is edited with the title. */
  rootId?: string;
}

const drafts = new Map<string, string>();
const replying = new Set<string>();
const editing = new Set<string>();

/** "Redact" is rad's word; GitHub calls it Delete. */
export const removeWord = () => (hub() ? bi('Delete', '刪除') : bi('Redact', '撤回'));

export function setDraft(key: string, text: string): void { drafts.set(key, text); }
export function getDraft(key: string): string { return drafts.get(key) ?? ''; }

export function composer(key: string, label: string, send: (body: string) => Promise<boolean>, update: () => void, o: { button?: string; initial?: string; onCancel?: () => void } = {}): TemplateResult {
  const value = drafts.get(key) ?? o.initial ?? '';
  return html`<div class="composer">${textField(label, value, (x) => { drafts.set(key, x); }, { multiline: true, rows: 4, id: `composer-${key.replace(/\W/g, '-')}` })}
    <div class="row">${btn(o.button ?? t('action.comment'), async () => {
      const body = (drafts.get(key) ?? o.initial ?? '').trim();
      if (!body) { toast(bi('Write something first.', '寫啲嘢先。')); return; }
      // The draft stays when sending fails, so nothing typed is lost.
      if (await send(body)) { drafts.delete(key); update(); }
    }, { important: true, icon: 'send', disabled: !canAct(), why: WHY_NO_BRIDGE })}
    ${o.onCancel ? btn(t('action.cancel'), () => { drafts.delete(key); o.onCancel!(); }, { kind: 'text' }) : nothing}</div></div>`;
}

function reactions(c: Comment, a: ThreadActions, me: string): TemplateResult {
  const mine = (authors: string[]) => !!me && authors.some((x) => didOf(x) === me);
  const off = !canAct();
  return html`${c.reactions.map((r) => {
    const own = mine(r.authors);
    const can = !off && (!own || a.canUnreact);
    return html`<button class="react-btn chosen" aria-pressed=${String(own)} aria-label=${bi(`${r.emoji}, ${r.authors.length} people`, `${r.emoji}，${r.authors.length} 個人`)} ?disabled=${!can}
      title=${off ? say(WHY_NO_BRIDGE) : own ? (a.canUnreact ? bi('Take your reaction back', '收回你嘅反應') : bi('This rad version cannot take an issue reaction back', '呢個 rad 版本收唔返議題反應')) : bi(`React ${r.emoji}`, `回應 ${r.emoji}`)}
      @click=${() => a.react(c.id, r.emoji, own)}>${r.emoji} ${r.authors.length}</button>`;
  })}
  <details class="react-menu"><summary aria-label=${bi('Add a reaction', '加反應')}>${icon('add_reaction')}<span class="sr">${bi('React', '回應')}</span></summary>
    <div>${EMOJI.map((e) => html`<button class="react-btn" aria-label=${bi(`React ${e}`, `回應 ${e}`)} ?disabled=${off} title=${off ? say(WHY_NO_BRIDGE) : bi(`React ${e}`, `回應 ${e}`)} @click=${() => a.react(c.id, e, false)}>${e}</button>`)}</div></details>`;
}

function item(c: Comment, depth: number, index: number, a: ThreadActions, me: string): TemplateResult {
  const key = `${a.key}:${c.id}`;
  const isRoot = c.id === a.rootId;
  const off = !canAct();
  const toggle = (set: Set<string>) => { if (set.has(key)) set.delete(key); else set.add(key); a.update(); };
  return html`<li class="comment" style="margin-left:${Math.min(depth, 3) * 24}px" id="c-${c.id}">
    <header>${person(c.author)} ${isRoot ? bi('opened this', '開咗呢個') : depth ? bi('replied', '回覆咗') : bi('commented', '留言咗')} ${when(c.timestamp)}${c.edits > 1 ? html` · ${bi('edited', '改過')}` : nothing}
      ${c.location ? html` · ${bi('on', '喺')} <code>${c.location.path}${c.location.line ? `:${c.location.line}` : ''}</code>` : nothing}</header>
    ${editing.has(key) && a.edit
      ? composer(`edit:${key}`, bi('Edit comment', '編輯留言'), async (body) => { const ok = await a.edit!(c.id, body); if (ok) editing.delete(key); return ok; }, a.update, { button: bi('Save', '儲存'), initial: c.body, onCancel: () => toggle(editing) })
      : html`<div class="markdown">${md(c.body)}</div>`}
    <footer>${reactions(c, a, me)}
      <button class="text-btn" aria-expanded=${String(replying.has(key))} ?disabled=${off} title=${off ? say(WHY_NO_BRIDGE) : bi(`Reply to ${authorName(c.author)}`, `回覆 ${authorName(c.author)}`)} @click=${() => toggle(replying)}>${bi('Reply', '回覆')}</button>
      ${a.edit && !isRoot ? html`<button class="text-btn" ?disabled=${off} title=${off ? say(WHY_NO_BRIDGE) : bi('Edit this comment', '編輯呢個留言')} @click=${() => toggle(editing)}>${bi('Edit', '編輯')}</button>` : nothing}
      ${a.redact ? html`<button class="text-btn danger" ?disabled=${off} title=${off ? say(WHY_NO_BRIDGE) : bi('Remove this comment', '移除呢個留言')} @click=${async () => { if (await superConfirm(bi('comment', '留言'), c.id.slice(0, 7), removeWord())) await a.redact!(c.id); }}>${removeWord()}</button>` : nothing}
    </footer>
    ${replying.has(key) ? composer(`reply:${key}`, bi(`Reply to ${authorName(c.author)} (Markdown)`, `回覆 ${authorName(c.author)}（Markdown）`), async (body) => { const ok = await a.comment(body, c.id); if (ok) replying.delete(key); return ok; }, a.update, { button: bi('Reply', '回覆'), onCancel: () => toggle(replying) }) : nothing}
  </li>`;
}

export function thread(list: Comment[], a: ThreadActions): TemplateResult {
  const draw = (me: string) => html`<ol class="discussion">${threadOrder(list, a.rootId).map(({ comment, depth }, i) => item(comment, depth, i, a, me))}</ol>`;
  return load(`self:${canAct()}`, selfDid, draw, () => draw(''));
}
