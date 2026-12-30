// The Codex reset meter: its page, the small one on Home, and the news of each event. Everything
// it shows from codex-reset.com says so right there, with a link.
import { nothing, TemplateResult } from 'lit';
import { html } from '../words';
import { btn, icon, info, plain, toggle } from '../c';
import { tp } from '../i18n';
import { formatTime, record, sound, toast } from '../ui';
import { notifications } from '../notifications';
import { settings } from '../settings';
import { card, pageHeader } from '../views/parts';
import { newSearch, searchBox, filterBy } from '../regex/search-box';
import { download } from '../exports';
import { DAY, FIVE_HOURS, KINDS, Kind, MeterEvent, SOURCE, WEEK, lastReset, parseTyped, parts } from './data';
import { mine, onNews, prefs, reading, readSource, setMine, startMeter, watchMeter } from './source';

export const LOOKS: Record<Kind, { icon: string; name: () => string }> = {
  reset: { icon: 'restart_alt', name: () => tp('Reset', '重置') },
  banked: { icon: 'savings', name: () => tp('Banked reset', '儲起嘅重置') },
  boost: { icon: 'bolt', name: () => tp('Boost', '加量') },
  unlock: { icon: 'lock_open', name: () => tp('Unlock', '解鎖') },
  credits: { icon: 'paid', name: () => tp('Credits', '點數') },
  note: { icon: 'info', name: () => tp('Note', '消息') },
};
export const METER_NAME = () => tp('Codex reset meter', 'Codex 重置計');

const text = (ms: number, seconds: boolean): string => {
  const p = parts(ms);
  const list: [number, string, string][] = [[p.d, 'd', '日'], [p.h, 'h', '個鐘'], [p.m, 'min', '分鐘'], ...(seconds && !p.d ? [[p.s, 's', '秒'] as [number, string, string]] : [])];
  const from = list.findIndex(([v]) => v > 0);
  const shown = list.slice(from < 0 ? list.length - 1 : from).slice(0, 3);
  return tp(shown.map(([v, en]) => `${v} ${en}`).join(' '), shown.map(([v, , yue]) => `${v} ${yue}`).join(' '));
};

/** A live count that changes its own words each second, without drawing the page again. */
class Count extends HTMLElement {
  at = 0;
  down = false;
  private timer: ReturnType<typeof setInterval> | undefined;
  connectedCallback() { this.tick(); this.timer = setInterval(() => this.tick(), 1000); }
  disconnectedCallback() { clearInterval(this.timer); }
  tick() { const now = Date.now(); const next = this.at ? text(this.down ? this.at - now : now - this.at, true) : ''; if (this.textContent !== next) this.textContent = next; }
}
/** Counts how many meters are on screen, so reading stops when none is. */
class Watch extends HTMLElement {
  private off = () => {};
  connectedCallback() { this.off = watchMeter(); }
  disconnectedCallback() { this.off(); }
}
if (typeof customElements !== 'undefined') {
  if (!customElements.get('mr-count')) customElements.define('mr-count', Count);
  if (!customElements.get('mr-meter-watch')) customElements.define('mr-meter-watch', Watch);
}
const count = (at: number, down = false) => html`<mr-count class="meter-count" role="timer" .at=${at} .down=${down}></mr-count>`;

export const credit = (): TemplateResult => html`<p class="meter-credit">${tp('Data', '資料')}: <a href=${SOURCE} target="_blank" rel="noreferrer noopener">codex-reset.com</a></p>`;

/** One of the two bars that fill while their window runs. */
const bar = (full: number, label: string) => (plain() ? html`<progress max="100" .value=${full} aria-label=${label}></progress>`
  : html`<div class="meter-bar" role="progressbar" aria-label=${label} aria-valuemin="0" aria-valuemax="100" aria-valuenow=${full}><i style="width:${full}%"></i></div>`);

const drafts = { five: '', week: '' };
let formNote = '';

function own(which: 'five' | 'week', update: () => void): TemplateResult {
  const five = which === 'five', m = mine(which), long = five ? FIVE_HOURS : WEEK;
  const name = five ? tp('Your 5-hour window', '你嘅 5 個鐘時段') : tp('Your weekly window', '你嘅每週時段');
  const save = (at: number | undefined) => {
    if (!at) { formNote = five ? tp('That is not a time in the next 5 hours. Try 14:30 or 3h 20m.', '呢個唔係之後 5 個鐘內嘅時間。試下 14:30 或者 3h 20m。') : tp('That is not a time in the next 7 days. Try 2d 4h or 2027-01-02 14:30.', '呢個唔係之後 7 日內嘅時間。試下 2d 4h 或者 2027-01-02 14:30。'); sound('invalid'); update(); return; }
    formNote = ''; drafts[which] = '';
    setMine(which, at);
    record('meter', five ? 'my 5-hour reset time' : 'my weekly reset time');
    update();
  };
  const local = (at: number) => { const d = new Date(at - new Date(at).getTimezoneOffset() * 60_000); return d.toISOString().slice(0, 16); };
  return card(html`<h2 class="md-typescale-title-large">${name}</h2>
    ${m.state === 'running' ? html`<p class="meter-big">${count(m.at, true)}</p>${bar(m.full, name)}<p class="help">${tp('Full again at', '去到呢個時間會滿返')} ${formatTime(m.at)}</p>`
      : m.state === 'passed' ? html`<p class="meter-big">${tp('Should be full again', '應該滿返')}</p>${bar(100, name)}<p class="help">${tp('The time you typed has passed. Type the next one when Codex shows it.', '你打嘅時間已經過咗。Codex 顯示下一次嘅時候再打。')}</p>
        ${five ? nothing : html`<div class="row">${btn(tp('Suggest the same time next week', '試下下星期同一時間'), () => { let at = m.at; while (at <= Date.now()) at += WEEK; save(at); }, { kind: 'text', icon: 'event_repeat' })}</div>`}`
      : html`<p>${tp('No time typed yet.', '仲未打時間。')}</p>`}
    ${m.doubt ? html`<p class="meter-note" role="status">${icon('sync_problem')}<span>${tp('There was a global reset after you typed this. Check the time in Codex.', '你打完之後有過全體重置。去 Codex 睇返個時間。')}</span></p>` : nothing}
    <form class="meter-form" @submit=${(e: Event) => { e.preventDefault(); save(parseTyped(drafts[which], Date.now(), long)); }}>
      <label class="plain-field"><span>${tp('Next reset, as Codex shows it', 'Codex 顯示嘅下次重置')}</span><input type="text" autocomplete="off" placeholder=${five ? '14:30, 3h 20m' : '2d 4h, 2027-01-02 14:30'} .value=${drafts[which]} @input=${(e: Event) => { drafts[which] = (e.target as HTMLInputElement).value; }}></label>
      <label class="plain-field"><span>${tp('Or pick it', '或者揀')}</span><input type="datetime-local" min=${local(Date.now())} max=${local(Date.now() + long)} @change=${(e: Event) => { const v = (e.target as HTMLInputElement).value; if (v) save(parseTyped(v, Date.now(), long)); }}></label>
      ${info(tp('This page cannot see your plan or how much you used. It only counts down to the time you type.', '呢頁睇唔到你嘅計劃同用量，只係倒數你打嘅時間。'), { steps: [tp('Open Codex and look at its usage page.', '打開 Codex 睇用量頁。'), tp('Read when this window resets.', '睇呢個時段幾時重置。'), tp('Type that time here.', '喺度打返嗰個時間。')], example: five ? '3h 20m' : '2027-01-02 14:30' })}
    </form>
    <div class="row">${btn(tp('Save', '儲存'), () => save(parseTyped(drafts[which], Date.now(), long)), { kind: 'tonal', icon: 'schedule' })}
      ${five ? btn(tp('My 5 hours start now', '我嘅 5 個鐘而家開始'), () => save(Date.now() + FIVE_HOURS), { kind: 'text', icon: 'play_arrow' }) : nothing}
      ${m.state !== 'none' ? btn(tp('Clear', '清除'), () => { setMine(which, 0); record('meter', 'cleared a typed time'); update(); }, { kind: 'text', icon: 'delete' }) : nothing}</div>`, 'meter-own');
}

/** What can be said about the source right now. */
export function sourceState(now = Date.now()): { line: string; known: boolean; away: boolean } {
  const r = reading.get();
  if (!prefs.get().on) return { line: tp('Reading is turned off. Your own times keep counting.', '而家冇讀取。你自己嘅時間繼續倒數。'), known: false, away: false };
  if (!r.ok) return { line: r.failed ? tp('The source could not be reached, and nothing was read yet.', '連唔到來源，仲未讀到嘢。') : tp('Nothing was read yet.', '仲未讀到嘢。'), known: false, away: !!r.failed };
  if (r.failed) return { line: `${tp('The source cannot be reached now. Last known reading:', '而家連唔到來源。最後知道嘅讀數：')} ${formatTime(r.ok)}`, known: true, away: true };
  return { line: `${tp('Read at', '讀取時間')} ${formatTime(now < r.ok ? now : r.ok)}`, known: true, away: false };
}

export function estimate(now = Date.now()): TemplateResult | typeof nothing {
  const r = reading.get(), f = r.forecast;
  // A day later an old chance means nothing any more.
  if (!prefs.get().on || !f || (f.day === undefined && f.twoDays === undefined) || now - r.forecastAt > DAY) return nothing;
  const row = (label: string, v: number | undefined) => (v === undefined ? nothing : html`<div class="meter-chance"><span>${label}</span><strong>${v}%</strong>${bar(v, label)}</div>`);
  return html`<div class="meter-chances">${row(tp('Chance within 24 hours', '24 個鐘內嘅機會'), f.day)}${row(tp('Chance within 48 hours', '48 個鐘內嘅機會'), f.twoDays)}</div>
    <p class="help">${tp('This is an estimate: a community guess, not a word from OpenAI.', '呢個係估計：社群估嘅，唔係 OpenAI 講嘅。')} ${f.confidence ? tp(`Confidence: ${f.confidence}.`, `把握：${f.confidence}。`) : ''} ${f.made ? html`${tp('Made at', '估計時間')} ${formatTime(f.made)}.` : nothing} ${formatTime(r.forecastAt) === formatTime(r.ok) ? nothing : html`${tp('Read at', '讀取時間')} ${formatTime(r.forecastAt)}.`}</p>`;
}

const search = newSearch();
const chipOf = (k: Kind) => html`<span class="meter-kind" data-kind=${k}>${icon(LOOKS[k].icon)}<span>${LOOKS[k].name()}</span></span>`;
/** The newest event slides in once; this is the time it was first drawn as new. */
let fresh: { id: string; until: number } | null = null;

function news(update: () => void): TemplateResult {
  const p = prefs.get();
  const all = reading.get().events.filter((e) => !p.hide.includes(e.kind));
  const found = filterBy(search, all, (e) => `${LOOKS[e.kind].name()} ${e.kind} ${e.summary} ${formatTime(e.at)}`, update);
  return card(html`<h2 class="md-typescale-title-large">${tp('What happened', '發生過嘅事')}</h2>
    ${searchBox({ label: tp('Search what happened', '搜尋發生過嘅事'), state: search, onChange: update })}
    <div class="chip-row" role="group" aria-label=${tp('Kinds shown', '顯示嘅種類')}>${KINDS.map((k) => html`<button type="button" class="meter-filter" data-kind=${k} aria-pressed=${String(!p.hide.includes(k))} @click=${() => { prefs.update((x) => ({ ...x, hide: x.hide.includes(k) ? x.hide.filter((y) => y !== k) : [...x.hide, k] })); update(); }}>${icon(LOOKS[k].icon)}<span>${LOOKS[k].name()}</span></button>`)}</div>
    ${found.items.length ? html`<ol class="meter-news">${found.items.map((e) => html`<li data-kind=${e.kind} class=${fresh?.id === e.id && Date.now() < fresh.until ? 'is-new' : ''}>${chipOf(e.kind)}<span class="meter-words"><span data-user-text>${e.summary || LOOKS[e.kind].name()}</span><small>${formatTime(e.at)}</small></span>${e.url ? html`<a href=${e.url} target="_blank" rel="noreferrer noopener">${tp('Open the announcement', '打開公告')}</a>` : nothing}</li>`)}</ol>`
      : html`<p class="empty">${found.pending ? '' : reading.get().events.length ? tp('Nothing matches.', '冇嘢啱。') : tp('No events were read yet.', '仲未讀到事件。')}</p>`}
    ${credit()}`, 'meter-list');
}

export function exportMeter(): string {
  const p = prefs.get(), r = reading.get(), iso = (n?: number) => (n ? new Date(n).toISOString() : null);
  return JSON.stringify({ format: 'codex-reset-meter', version: 1, source: SOURCE, read_at: iso(r.ok), last_reset_at: iso(lastReset(r.forecast, r.events)), estimate: r.forecast ? { within_24_hours: r.forecast.day ?? null, within_48_hours: r.forecast.twoDays ?? null, confidence: r.forecast.confidence ?? null, is_an_estimate: true } : null, my_five_hour_reset: iso(p.fiveAt), my_weekly_reset: iso(p.weekAt), events: r.events.map((e) => ({ kind: e.kind, at: iso(e.at), summary: e.summary, url: e.url ?? null })) }, null, 2);
}

export function meterView(update: () => void): TemplateResult {
  const p = prefs.get(), r = reading.get(), s = sourceState(), reset = lastReset(r.forecast, r.events);
  const flip = (key: 'on' | 'five' | 'week' | 'notify') => (v: boolean) => { prefs.update((x) => ({ ...x, [key]: v })); record('meter', key); if (key === 'on' && v) void readSource(Date.now(), true).then(update); update(); };
  return html`<mr-meter-watch></mr-meter-watch>${pageHeader(METER_NAME(), tp('When the usage limits of Codex start again.', 'Codex 嘅用量上限幾時重新開始。'), html`${btn(tp('Export', '匯出'), () => download('codex-reset-meter.json', exportMeter(), 'application/json'), { kind: 'text', icon: 'download' })}`)}
    <div class="meter-grid">
      ${card(html`<h2 class="md-typescale-title-large">${tp('Since the last global reset', '距離上次全體重置')}</h2>
        ${reset && p.on ? html`<p class="meter-big">${count(reset)}</p><p class="help">${formatTime(reset)}${s.away ? html` <span class="badge">${tp('Last known', '最後知道')}</span>` : nothing}</p>` : html`<p class="meter-big">${tp('Not known', '未知')}</p>`}
        ${estimate()}
        <p role="status" class="help">${s.line}</p>
        ${s.away ? html`<div class="row">${btn(tp('Try again', '再試'), () => void readSource(Date.now(), true).then(update), { kind: 'tonal', icon: 'refresh' })}</div>` : nothing}
        ${credit()}`, 'meter-global')}
      ${p.five ? own('five', update) : nothing}${p.week ? own('week', update) : nothing}
    </div>
    ${formNote ? html`<p class="regex-error" role="alert">${formNote}</p>` : nothing}
    ${news(update)}
    ${card(html`<h2 class="md-typescale-title-large">${tp('Choices', '選擇')}</h2>
      ${toggle(tp('Read from codex-reset.com', '由 codex-reset.com 讀取'), p.on, flip('on'), tp('Reading shows that site your internet address, like opening any page. Off, only the times you typed count down.', '讀取嘅時候，嗰個網站會見到你嘅網絡地址，同開任何網頁一樣。關咗就只會倒數你打嘅時間。'))}
      ${toggle(tp('Show my 5-hour window', '顯示我嘅 5 個鐘時段'), p.five, flip('five'))}
      ${toggle(tp('Show my weekly window', '顯示我嘅每週時段'), p.week, flip('week'))}
      ${toggle(tp('Tell me about new events', '有新事件通知我'), p.notify, flip('notify'), tp('The app reads every 5 minutes for this, also when the meter is not on screen.', '為咗呢個，就算個重置計唔喺畫面，都會每 5 分鐘讀一次。'))}
      <div class="chip-row" role="group" aria-label=${tp('Kinds that notify', '會通知嘅種類')}>${KINDS.map((k) => html`<button type="button" class="meter-filter" data-kind=${k} aria-pressed=${String(p.notifyKinds.includes(k))} aria-disabled=${p.notify ? nothing : 'true'} data-why=${tp('Turn on Tell me about new events first.', '先開「有新事件通知我」。')} @click=${() => { if (!p.notify) return; prefs.update((x) => ({ ...x, notifyKinds: x.notifyKinds.includes(k) ? x.notifyKinds.filter((y) => y !== k) : [...x.notifyKinds, k] })); update(); }}>${icon(LOOKS[k].icon)}<span>${LOOKS[k].name()}</span></button>`)}</div>
      <p class="help">${tp('Codex Reset is an independent community tracker. This app is not tied to it or to OpenAI. The times you type stay on this device.', 'Codex Reset 係獨立嘅社群追蹤網站。呢個程式同佢、同 OpenAI 都冇關係。你打嘅時間只留喺呢部機。')}</p>`)}`;
}

/** The small meter for Home. The whole of it opens the page; the credit stays its own link. */
export function meterCard(href = '#/meter'): TemplateResult {
  const p = prefs.get(), r = reading.get(), reset = p.on ? lastReset(r.forecast, r.events) : undefined, s = sourceState();
  const line = (label: string, which: 'five' | 'week') => { const m = mine(which); return m.state === 'none' ? nothing : html`<div class="meter-mini"><span>${label}</span><strong>${m.state === 'running' ? count(m.at, true) : tp('Should be full again', '應該滿返')}</strong>${bar(m.state === 'passed' ? 100 : m.full, label)}</div>`; };
  return card(html`<mr-meter-watch></mr-meter-watch><h2 class="md-typescale-title-large"><a href=${href}>${METER_NAME()}</a></h2>
    <div class="meter-mini"><span>${tp('Since the last global reset', '距離上次全體重置')}</span><strong>${reset ? count(reset) : tp('Not known', '未知')}</strong></div>
    ${p.five ? line(tp('Your 5 hours', '你嘅 5 個鐘'), 'five') : nothing}${p.week ? line(tp('Your week', '你嘅一週'), 'week') : nothing}
    <p class="help">${s.line}</p>${p.on ? credit() : nothing}`, 'meter-card');
}

/** Starts reading and says what is new: a line in the notification centre, a toast, and once a cheerful sound for a reset. */
export function installMeter(redraw: () => void, open: () => void = () => { location.hash = '#/meter'; }): void {
  onNews((e: MeterEvent) => {
    const p = prefs.get();
    fresh = { id: e.id, until: Date.now() + 8000 };
    if (!p.notify || !p.notifyKinds.includes(e.kind)) return;
    const title = e.kind === 'reset' && e.announced ? tp('Codex limits were reset', 'Codex 上限重置咗') : `Codex: ${LOOKS[e.kind].name()}`;
    notifications.add({ source: 'watch', tone: 'info', title, detail: `${e.summary} (codex-reset.com)`, href: '#/meter' });
    toast(`${title}. ${tp('Data', '資料')}: codex-reset.com`, { action: tp('Open', '打開'), onAction: open, timeout: 10_000 });
    if (e.kind === 'reset' && !settings.effective().adhd.lowStimulation) sound('tada');
  });
  reading.subscribe(redraw);
  prefs.subscribe(redraw);
  startMeter();
}
