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

export function setDraft(key: string, text: string): void { drafts.set(key, text); }
export function getDraft(key: string): string { return drafts.get(key) ?? ''; }

export function composer(key: string, label: string, send: (body: string) => Promise<boolean>, update: () => void, o: { button?: string; initial?: string; onCancel?: () => void } = {}): TemplateResult {
  const value = drafts.get(key) ?? o.initial ?? '';
  return html`<div class="composer">${textField(label, value, (x) => { drafts.set(key, x); }, { multiline: true, rows: 4, id: `composer-${key.replace(/\W/g, '-')}` })}
    <div class="row">${btn(o.button ?? t('action.comment'), async () => {
      const body = (drafts.get(key) ?? o.initial ?? '').trim();
      if (!body) { toast('Write something first.'); return; }
      // The draft stays when sending fails, so nothing typed is lost.
      if (await send(body)) { drafts.delete(key); update(); }
    }, { icon: 'send', disabled: !canAct(), why: WHY_NO_BRIDGE })}
    ${o.onCancel ? btn(t('action.cancel'), () => { drafts.delete(key); o.onCancel!(); }, { kind: 'text' }) : nothing}</div></div>`;
}

function reactions(c: Comment, a: ThreadActions, me: string): TemplateResult {
  const mine = (authors: string[]) => !!me && authors.some((x) => didOf(x) === me);
  const off = !canAct();
  return html`${c.reactions.map((r) => {
    const own = mine(r.authors);
    const can = !off && (!own || a.canUnreact);
    return html`<button class="react-btn chosen" aria-pressed=${String(own)} aria-label="${r.emoji}, ${r.authors.length} people" ?disabled=${!can}
      title=${off ? say(WHY_NO_BRIDGE) : own ? (a.canUnreact ? 'Take your reaction back' : 'This rad version cannot take an issue reaction back') : `React ${r.emoji}`}
      @click=${() => a.react(c.id, r.emoji, own)}>${r.emoji} ${r.authors.length}</button>`;
  })}
  <details class="react-menu"><summary aria-label="Add a reaction">${icon('add_reaction')}<span class="sr">React</span></summary>
    <div>${EMOJI.map((e) => html`<button class="react-btn" aria-label="React ${e}" ?disabled=${off} title=${off ? say(WHY_NO_BRIDGE) : `React ${e}`} @click=${() => a.react(c.id, e, false)}>${e}</button>`)}</div></details>`;
}

function item(c: Comment, depth: number, index: number, a: ThreadActions, me: string): TemplateResult {
  const key = `${a.key}:${c.id}`;
  const isRoot = c.id === a.rootId;
  const off = !canAct();
  const toggle = (set: Set<string>) => { if (set.has(key)) set.delete(key); else set.add(key); a.update(); };
  return html`<li class="comment" style="margin-left:${Math.min(depth, 3) * 24}px" id="c-${c.id}">
    <header>${person(c.author)} ${isRoot ? 'opened this' : depth ? 'replied' : 'commented'} ${when(c.timestamp)}${c.edits > 1 ? html` · edited` : nothing}
      ${c.location ? html` · on <code>${c.location.path}${c.location.line ? `:${c.location.line}` : ''}</code>` : nothing}</header>
    ${editing.has(key) && a.edit
      ? composer(`edit:${key}`, 'Edit comment', async (body) => { const ok = await a.edit!(c.id, body); if (ok) editing.delete(key); return ok; }, a.update, { button: 'Save', initial: c.body, onCancel: () => toggle(editing) })
      : html`<div class="markdown">${md(c.body)}</div>`}
    <footer>${reactions(c, a, me)}
      <button class="text-btn" aria-expanded=${String(replying.has(key))} ?disabled=${off} title=${off ? say(WHY_NO_BRIDGE) : `Reply to ${authorName(c.author)}`} @click=${() => toggle(replying)}>Reply</button>
      ${a.edit && !isRoot ? html`<button class="text-btn" ?disabled=${off} title=${off ? say(WHY_NO_BRIDGE) : 'Edit this comment'} @click=${() => toggle(editing)}>Edit</button>` : nothing}
      ${a.redact ? html`<button class="text-btn danger" ?disabled=${off} title=${off ? say(WHY_NO_BRIDGE) : 'Remove this comment'} @click=${async () => { if (await superConfirm('comment', c.id.slice(0, 7), 'Redact')) await a.redact!(c.id); }}>Redact</button>` : nothing}
    </footer>
    ${replying.has(key) ? composer(`reply:${key}`, `Reply to ${authorName(c.author)} (Markdown)`, async (body) => { const ok = await a.comment(body, c.id); if (ok) replying.delete(key); return ok; }, a.update, { button: 'Reply', onCancel: () => toggle(replying) }) : nothing}
  </li>`;
}

export function thread(list: Comment[], a: ThreadActions): TemplateResult {
  const draw = (me: string) => html`<ol class="discussion">${threadOrder(list, a.rootId).map(({ comment, depth }, i) => item(comment, depth, i, a, me))}</ol>`;
  return load(`self:${canAct()}`, selfDid, draw, () => draw(''));
}
