// Notifications from the node, grouped by repository.
import { nothing } from 'lit';
import { btn, disabledWhy } from '../../c';
import { canAct, runBridge, WHY_NO_BRIDGE } from '../../bridge';
import { confirm, toast } from '../../ui';
import { pageHeader, empty } from '../parts';
import { t } from '../../i18n';
import { inboxText, parseInbox, InboxItem } from '../../parse/inbox';
import { act, hostData, panel, redraw, reload, original } from './shared';
import { html, say, wordsMode } from '../../words';
import { noticeTabs } from '../github/notice-tabs';

/** The notification opened last, kept on screen after the list reloads. */
let opened: { id: string; output: string } | null = null;

async function open(id: string) {
  const r = await runBridge({ op: 'inbox-show', id });
  if (!r.ok) { toast(`Could not open it: ${r.error || r.output}`, { tone: 'error' }); return; }
  opened = { id, output: r.output };
  reload('inbox');
}

async function markRead(id: string) {
  // rad has no separate "mark read": showing a notification marks it.
  await act({ op: 'inbox-show', id }, 'Marked as read', 'inbox');
}

async function clearOne(item: InboxItem, repository: string) {
  if (!(await confirm('Clear this notification?', `Notification ${item.id} from ${repository} is deleted and cannot be restored.`, 'Clear'))) return;
  if (await act({ op: 'inbox-clear', id: item.id }, 'Cleared', 'inbox') && opened?.id === item.id) { opened = null; redraw(); }
}

async function clearAll(total: number) {
  if (!(await confirm(say('Clear the whole inbox?'), `All notifications (${total}) are deleted, read or not. They cannot be restored.`, 'Clear all'))) return;
  if (await act({ op: 'inbox-clear', all: true }, say('Inbox cleared'), 'inbox')) { opened = null; redraw(); }
}

/** `rad` pads its columns with spaces: keep them apart, with the longest one as the title. */
function columns(text: string) {
  const parts = text.split(/\s{2,}/);
  const title = parts.reduce((a, b) => (b.length > a.length ? b : a), '');
  return parts.map((p) => html`<span class=${p === title ? 'row-title' : 'muted'} data-user-text>${p}</span>`);
}

function list(output: string) {
  const inbox = parseInbox(output);
  if (inbox.empty) return empty(say('Your inbox is empty.'), 'mark_email_read');
  return html`
    ${inbox.total ? html`<div class="row"><p class="summary">${inbox.unread} unread of ${inbox.total}</p>
      ${btn('Clear all', () => clearAll(inbox.total), { kind: 'outlined', icon: 'delete_sweep' })}</div>` : nothing}
    ${inbox.unreadable ? html`<p class="help" role="note">Some of the inbox could not be read into a list. The original text below has all of it.</p>` : nothing}
    ${inbox.groups.map((g) => html`<section class="inbox-group"><h3 class="md-typescale-title-medium" data-user-text>${g.repository}</h3><ul class="rows">
      ${g.items.map((i) => html`<li data-m="inbox:${i.id}" class=${i.unread ? 'unread' : ''}>
        <div class="row-text"><span class="badge ${i.unread ? 'state-open' : ''}">${i.unread ? say('unread') : say('read')}</span>${columns(inboxText(i.text, wordsMode() === 'github'))}<span class="muted">number ${i.id}</span></div>
        <div class="row">${btn('Open', () => open(i.id), { kind: 'tonal', icon: 'drafts', title: `Open notification ${i.id}` })}
          ${i.unread ? btn('Mark read', () => markRead(i.id), { kind: 'text', icon: 'done', title: say`Mark notification ${i.id} as read` }) : nothing}
          ${btn('Clear', () => clearOne(i, g.repository), { kind: 'text', icon: 'delete', title: `Clear notification ${i.id}` })}</div>
        ${opened?.id === i.id ? html`<div class="opened" role="region" aria-label="Notification ${i.id}"><pre class="cli-output" tabindex="0">${opened.output || 'rad showed no text for this notification.'}</pre>
          ${btn('Close', () => { opened = null; redraw(); }, { kind: 'text' })}</div>` : nothing}
      </li>`)}</ul></section>`)}`;
}

export function inboxView() {
  return html`${pageHeader(t('nav.inbox'), say('Notifications from repositories you follow: new issues, comments, patches and reviews.'))}
    ${noticeTabs('inbox')}
    ${canAct()
      ? panel('Notifications', 'Opening a notification also marks it as read.', hostData('inbox', { op: 'inbox' }, list), 'inbox')
      : panel('Notifications', say('The inbox reads notifications from your own node.'), disabledWhy(WHY_NO_BRIDGE))}
    ${opened && !canAct() ? original(opened.output) : nothing}`;
}
