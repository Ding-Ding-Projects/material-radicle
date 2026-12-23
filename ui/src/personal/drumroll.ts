// When GitHub answers that Actions is turned off for an account, say so with a drumroll: once for
// each account, then a plain card with what is known. Unknown details are called unknown.
import { html, nothing } from 'lit';
import { createStore, obj, text, num } from './store';
import { openModal } from '../modal';
import { settings } from '../settings';
import { reducedMotion } from '../theme';
import { notifications } from '../notifications';
import { motionStore } from './motion';
import { tp } from '../i18n';
import { copy, record, formatTime, sound } from '../ui';

export type Scope = 'user' | 'organization' | 'repository';
export interface Disabled { account: string; scope: Scope; message: string; status: number | null; doing: string; at: number }

export const drumStore = createStore<{ on: boolean; seen: Disabled[] }>('material-radicle.drumroll.v1', (raw) => ({
  on: obj(raw).on !== false,
  seen: (Array.isArray(obj(raw).seen) ? obj(raw).seen : []).slice(0, 20).map(obj).map((d) => ({ account: text(d.account, '', 200), scope: (['user', 'organization', 'repository'].includes(d.scope) ? d.scope : 'user') as Scope, message: text(d.message, '', 400), status: typeof d.status === 'number' ? d.status : null, doing: text(d.doing, '', 200), at: num(d.at, 0, 1e15, 0) })),
}));

const SENTENCE = /(github )?actions (has been|is|are) (currently )?disabled for (this )?(user|organi[sz]ation|repository|repo)\b[^\n\r]*/i;

/** Reads a failed answer. Other 422s and ordinary failed runs are not this. */
export function detectDisabled(answer: string, doing = '', now = Date.now()): Disabled | null {
  const m = SENTENCE.exec(answer);
  if (!m) return null;
  const status = /\b(?:HTTP|status)[ :]*(\d{3})\b/i.exec(answer)?.[1] ?? null;
  if (status && status !== '422' && status !== '403') return null;
  const who = m[5].toLowerCase();
  const scope: Scope = who.startsWith('org') ? 'organization' : who.startsWith('repo') ? 'repository' : 'user';
  // Only a name the answer itself gives for a repository; never a guess, a token or an address.
  const repo = scope === 'repository' ? /(?:github\.com[/:]|\brepos\/)([A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}?)(?:\.git)?(?=[/\s'"]|$)/.exec(answer)?.[1] : undefined;
  return { account: repo ?? '', scope, message: m[0].slice(0, 200).replace(/[\w.+-]+@[\w-]+\.[\w.]+|gh[pousr]_\w+|github_pat_\w+/g, '[removed]'), status: status ? Number(status) : null, doing: doing.slice(0, 200), at: now };
}

export const accountName = (d: Disabled) => d.account || tp('Account unverified', '帳戶未核實');
const scopeName = (s: Scope) => ({ user: tp('user', '用戶'), organization: tp('organization', '組織'), repository: tp('repository', '倉庫') })[s];
const still = () => { const s = settings.effective(); return reducedMotion(s) || !motionStore.get().on || !motionStore.get().kinds.drumroll.on || s.look === 'plain'; };

function roll(): void {
  const s = settings.effective();
  if (!s.sounds || s.adhd.lowStimulation || typeof AudioContext === 'undefined') return;
  try {
    const audio = new AudioContext();
    let at = audio.currentTime;
    // Hits speed up from four to sixteen a second, then the crash.
    for (let gap = 0.25; at - audio.currentTime < 2.4; at += gap, gap = Math.max(0.0625, gap * 0.9)) {
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.frequency.value = 160; gain.gain.setValueAtTime(0.12, at); gain.gain.exponentialRampToValueAtTime(0.001, at + 0.06);
      osc.connect(gain).connect(audio.destination); osc.start(at); osc.stop(at + 0.07);
    }
    setTimeout(() => { sound('tada'); void audio.close(); }, 2500);
  } catch { /* no audio device: the card still says everything */ }
}

export function showCard(d: Disabled, drumFirst: boolean): void {
  let rolling = drumFirst && !still();
  if (drumFirst) roll();
  const details = () => [`${tp('Account', '帳戶')}: ${accountName(d)}`, `${tp('Scope', '範圍')}: ${scopeName(d.scope)}`, `GitHub: ${d.message}${d.status ? ` (HTTP ${d.status})` : ''}`, `${tp('While', '當時做緊')}: ${d.doing || tp('unknown', '唔知')}`, `${tp('Time', '時間')}: ${formatTime(d.at)}`].join('\n');
  const settingsUrl = d.scope === 'repository' && d.account ? `https://github.com/${d.account}/settings/actions` : d.scope === 'organization' ? 'https://github.com/settings/organizations' : 'https://github.com/settings/actions';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const modal = openModal((m) => (rolling
    ? html`<div class="drumroll" role="alert"><span class="drum" aria-hidden="true">🥁</span><h2>${tp('Drumroll please', '鼓聲響起')}</h2>
        <button class="plain-btn" @click=${() => { rolling = false; clearTimeout(timer); m.redraw(); }}>${tp('Skip to the answer', '直接睇答案')}</button></div>`
    : html`<div class="drumroll-card" role="alert">${drumFirst && still() ? html`<span class="drum still" aria-hidden="true">🥁</span>` : nothing}
        <h2>${tp('GitHub Actions is turned off for', 'GitHub Actions 已經停用：')} <span class="drum-account">${accountName(d)}</span></h2>
        <pre class="drum-details">${details()}</pre>
        <p class="help">${tp('Nothing here can switch it back on. Check the settings page, or contact GitHub.', '呢度開唔返。去設定頁睇下，或者聯絡 GitHub。')}</p>
        <div class="row"><a class="plain-btn primary shine" href=${settingsUrl} target="_blank" rel="noreferrer">${tp('Open the settings page', '開設定頁')}</a>
          <button class="plain-btn" @click=${() => copy(details())}>${tp('Copy details', '抄詳情')}</button>
          <button class="plain-btn" @click=${() => m.close()}>${tp('Close', '關閉')}</button></div></div>`), { label: tp('Actions turned off', 'Actions 停用'), className: 'drumroll-sheet', onClose: () => clearTimeout(timer) });
  if (rolling) timer = setTimeout(() => { rolling = false; modal.redraw(); }, 2600);
}

/** Looks at a failed host answer. The same account and scope gets one drumroll until it clears. */
export function reportAnswer(ok: boolean, answer: string, doing: string): void {
  if (ok) {
    // The same thing worked again, so the state cleared and a return is news.
    if (drumStore.get().seen.some((d) => d.doing === doing)) drumStore.update((s) => ({ ...s, seen: s.seen.filter((d) => d.doing !== doing) }));
    return;
  }
  const found = detectDisabled(answer, doing);
  if (!found) return;
  if (drumStore.get().seen.some((d) => d.account === found.account && d.scope === found.scope)) return;
  drumStore.update((s) => ({ ...s, seen: [found, ...s.seen] }));
  record('actions', `turned off: ${accountName(found)}`);
  notifications.add({ source: 'fetch', tone: 'error', title: `${tp('GitHub Actions is turned off', 'GitHub Actions 停用')}: ${accountName(found)}`, detail: found.message, href: '#/history' });
  if (drumStore.get().on) showCard(found, true);
}
