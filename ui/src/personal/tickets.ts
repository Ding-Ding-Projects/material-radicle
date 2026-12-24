// Support tickets for people locked out of their own toy locks. A dressed-up page that lives only on
// this computer: nothing is sent and nobody reads it. It ends by showing where the app keeps its
// data, which the person can delete themselves. The app never deletes anything for them here.
import { html, nothing, TemplateResult } from 'lit';
import { createStore, obj, text, num, newId } from './store';
import { locks } from './locks';
import { newSearch, searchBox, filterBy } from '../regex/search-box';
import { tp } from '../i18n';
import { copy, formatTime, record, toast, confirm } from '../ui';
import { exportData } from '../exports';
import { pageHeader, card, empty } from '../views/parts';

export interface Ticket { id: string; number: string; category: 'password' | 'pin' | 'code' | 'other'; severity: 1 | 2 | 3; text: string; lock: string; createdAt: number }
export const tickets = createStore<Ticket[]>('material-radicle.tickets.v1', (raw) => (Array.isArray(raw) ? raw : []).slice(0, 200).map(obj).filter((t) => typeof t.id === 'string').map((t) => ({
  id: text(t.id, newId(), 60), number: text(t.number, 'MR-0000', 20), category: ['password', 'pin', 'code', 'other'].includes(t.category) ? t.category : 'other',
  severity: [1, 2, 3].includes(t.severity) ? t.severity : 2, text: text(t.text, '', 1000), lock: text(t.lock, '', 120), createdAt: num(t.createdAt, 0, 1e15, 0),
})) as Ticket[]);

export const statusOf = (t: Ticket, now = Date.now()) => (now - t.createdAt < 5_000 ? 0 : now - t.createdAt < 15_000 ? 1 : 2);
const statusName = (n: number) => [tp('Received', '已收到'), tp('Being looked at', '睇緊'), tp('Solved', '搞掂')][n];
const categoryName = (c: Ticket['category']) => ({ password: tp('Forgot a password', '唔記得密碼'), pin: tp('Forgot a PIN', '唔記得 PIN'), code: tp('Lost the authenticator', '驗證器冇咗'), other: tp('Something else', '其他') })[c];
export const NOTHING_SENT = () => tp('Nothing you type here is sent anywhere. No ticket exists outside this computer and nobody is reading it.', '你喺度打嘅嘢唔會傳去任何地方。呢部機以外冇呢張單，亦冇人睇。');

export function createTicket(category: Ticket['category'], severity: Ticket['severity'], body: string, lock: string, now = Date.now()): Ticket {
  const ticket: Ticket = { id: newId(), number: `MR-${1000 + tickets.get().length + 1}`, category, severity, text: body.slice(0, 1000), lock: lock.slice(0, 120), createdAt: now };
  tickets.update((all) => [ticket, ...all]);
  record('ticket', `opened ${ticket.number}`);
  return ticket;
}

const dataFolder = () => (globalThis as any).window?.materialRadicle?.dataFolder as { path(): Promise<string>; open(): Promise<{ ok: boolean; error?: string }> } | undefined;
let folderPath = '';
let folderNote = '';
let category: Ticket['category'] = 'password';
let severity: Ticket['severity'] = 2;
let body = '';
const search = newSearch();
const picked = new Set<string>();
let ticking: ReturnType<typeof setTimeout> | undefined;

function resolution(update: () => void): TemplateResult {
  const api = dataFolder();
  if (!api) return html`<p>${tp('To start over, clear this site’s data in your browser settings. That removes every lock, setting and saved item of this app. A web page cannot open a folder for you.', '要由頭嚟過，就喺瀏覽器設定清除呢個網站嘅資料。所有鎖、設定同儲低嘅嘢都會冇咗。網頁唔可以幫你開資料夾。')}</p>
    <p><code>${location.origin}</code> <button class="plain-btn" @click=${() => copy(location.origin)}>${tp('Copy address', '抄網址')}</button></p>`;
  if (!folderPath) void api.path().then((p) => { folderPath = p; update(); }, () => {});
  return html`<p>${tp('Open the app’s data folder, close the app, then delete the folder. That removes every lock, setting and saved item. The app will not delete it for you.', '打開個 app 嘅資料夾，關咗個 app，然後自己刪走。所有鎖、設定同儲低嘅嘢都會冇咗。個 app 唔會幫你刪。')}</p>
    <p><code>${folderPath || '…'}</code></p>
    <div class="row"><button class="plain-btn" @click=${async () => { const r = await api.open(); folderNote = r.ok ? '' : tp(`The folder could not be opened. Copy the path instead. ${r.error ?? ''}`, `開唔到資料夾，抄路徑啦。${r.error ?? ''}`); update(); }}>${tp('Open the folder', '開資料夾')}</button>
      <button class="plain-btn" ?disabled=${!folderPath} @click=${() => copy(folderPath)}>${tp('Copy the path', '抄路徑')}</button></div>
    <p class="regex-error" role="alert">${folderNote}</p>`;
}

export function ticketsView(params: string[], update: () => void): TemplateResult {
  const lock = locks().find((l) => l.id === params[0])?.name ?? '';
  const all = tickets.get();
  const found = filterBy(search, all, (t) => `${t.number} ${categoryName(t.category)} ${t.text} ${t.lock} ${statusName(statusOf(t))}`, update);
  clearTimeout(ticking);
  if (all.some((t) => statusOf(t) < 2)) ticking = setTimeout(update, 2000);
  const selected = () => all.filter((t) => picked.has(t.id));
  return html`${pageHeader(tp('Support Tickets', '支援單'), tp('For when your own toy lock beats you.', '俾自己把玩具鎖難倒嗰陣用。'))}
    ${card(html`<p class="toy-note">${NOTHING_SENT()}</p>
      <form @submit=${(e: Event) => { e.preventDefault(); createTicket(category, severity, body, lock); body = ''; toast(tp('Ticket opened on this computer', '已經喺呢部機開單')); update(); }}>
        ${lock ? html`<p>${tp('About the lock on', '關於呢把鎖')}: <strong>${lock}</strong></p>` : nothing}
        <label class="plain-field">${tp('Category', '類別')}<select @change=${(e: Event) => { category = (e.target as HTMLSelectElement).value as Ticket['category']; }}>${(['password', 'pin', 'code', 'other'] as const).map((c) => html`<option value=${c} ?selected=${c === category}>${categoryName(c)}</option>`)}</select></label>
        <label class="plain-field">${tp('How bad is it', '有幾大件事')}<select @change=${(e: Event) => { severity = Number((e.target as HTMLSelectElement).value) as Ticket['severity']; }}>${[1, 2, 3].map((n) => html`<option value=${n} ?selected=${n === severity}>P${n}</option>`)}</select></label>
        <label class="plain-field">${tp('What happened', '發生咩事')}<textarea rows="3" maxlength="1000" .value=${body} @input=${(e: Event) => { body = (e.target as HTMLTextAreaElement).value; }}></textarea></label>
        <button class="plain-btn primary" type="submit">${tp('Open ticket', '開單')}</button></form>`)}
    ${card(html`${searchBox({ label: tp('Search tickets', '搜尋支援單'), state: search, onChange: update })}
      <div class="row"><button class="plain-btn" ?disabled=${!all.length} @click=${() => exportData('tickets', picked.size ? selected() : found.items)}>${tp('Export', '匯出')}</button>
        <button class="plain-btn" ?disabled=${!picked.size} data-why=${tp('Tick at least one ticket first.', '要先剔最少一張單。')} @click=${async () => { if (await confirm(tp('Remove tickets', '移除支援單'), tp(`Remove ${picked.size} tickets?`, `移除 ${picked.size} 張單？`), tp('Remove', '移除'))) { tickets.update((x) => x.filter((t) => !picked.has(t.id))); picked.clear(); update(); } }}>${tp('Remove selected', '移除揀咗嘅')}</button></div>
      ${found.items.length ? html`<ul class="personal-list">${found.items.map((t) => html`<li>
        <input type="checkbox" aria-label=${`${tp('Select', '揀')} ${t.number}`} .checked=${picked.has(t.id)} @change=${(e: Event) => { if ((e.target as HTMLInputElement).checked) picked.add(t.id); else picked.delete(t.id); update(); }}>
        <div class="grow"><strong>${t.number}</strong> · P${t.severity} · ${categoryName(t.category)}${t.lock ? ` · ${t.lock}` : ''}
          <span class="help">${formatTime(t.createdAt)} · ${t.text}</span>
          <span class="badge" role="status">${statusName(statusOf(t))}</span>
          <p class="help">${tp('First reply: thank you for contacting us. Have you tried turning the lock off and on again?', '第一次回覆：多謝你聯絡我哋。試咗閂咗把鎖再開未？')}</p>
          ${statusOf(t) === 2 ? resolution(update) : nothing}</div></li>`)}</ul>`
        : empty(all.length ? tp('No ticket matches.', '冇支援單符合。') : tp('No tickets yet.', '暫時冇支援單。'), 'confirmation_number')}`)}`;
}
