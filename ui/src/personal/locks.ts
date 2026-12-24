// Toy locks: any one thing can be locked from its menu with its own secret. It is for fun, not
// security: whoever can delete the app's data can remove every lock, and the app says so.
import { html, nothing, TemplateResult } from 'lit';
import { pageOf, withoutPage } from './appearance';
import { createStore, obj, text, num, newId } from './store';
import { openPanel } from './panel';
import { vault, vaultKind } from './vault';
import { newSecret, checkTotp, otpauthUri, grouped, DEFAULTS } from './totp';
import { qrPath } from './qr';
import { createGame } from './ladder-ui';
import { createLadder } from '../../../server/src/ladder.mjs';
import { settings } from '../settings';
import { tp } from '../i18n';
import { record, toast, confirm, sound } from '../ui';

export type Policy = 'pin' | 'password' | 'pin+password' | 'password+totp' | 'pin+totp' | 'password+pin+totp';
export const POLICIES: Policy[] = ['pin', 'password', 'pin+password', 'password+totp', 'pin+totp', 'password+pin+totp'];
export type Duration = 'surface' | 'close' | number;
export interface Hash { salt: string; hash: string }
export interface Lock { id: string; selector: string; page: string; name: string; kind: 'element' | 'appearance'; href?: string; policy: Policy; pin?: Hash; password?: Hash; duration: Duration; createdAt: number }
export interface Target { selector: string; page: string; name: string; kind: Lock['kind']; href?: string }

const needs = (p: Policy, part: 'pin' | 'password' | 'totp') => p.split('+').includes(part);
const cleanHash = (v: unknown): Hash | undefined => { const h = obj(v); return typeof h.salt === 'string' && typeof h.hash === 'string' && h.salt.length < 100 && h.hash.length < 100 ? { salt: h.salt, hash: h.hash } : undefined; };

function cleanLock(raw: unknown): Lock | null {
  const r = obj(raw);
  if (!POLICIES.includes(r.policy) || typeof r.id !== 'string' || typeof r.selector !== 'string' || !r.selector || r.selector.length > 600) return null;
  const pin = cleanHash(r.pin), password = cleanHash(r.password);
  if ((needs(r.policy, 'pin') && !pin) || (needs(r.policy, 'password') && !password)) return null;
  return {
    id: r.id.slice(0, 60), selector: r.selector, page: text(r.page, '*', 40), name: text(r.name, 'element', 120), kind: r.kind === 'appearance' ? 'appearance' : 'element',
    ...(typeof r.href === 'string' && r.href.startsWith('#/') ? { href: r.href.slice(0, 200) } : {}),
    policy: r.policy, ...(pin ? { pin } : {}), ...(password ? { password } : {}),
    duration: r.duration === 'surface' || r.duration === 'close' ? r.duration : num(r.duration, 1, 720, 5), createdAt: num(r.createdAt, 0, 1e15, 0),
  };
}

export const lockStore = createStore<{ locks: Lock[]; attempts: Record<string, { count: number; until: number; strikes: number }> }>('material-radicle.locks.v1', (raw) => ({
  locks: (Array.isArray(obj(raw).locks) ? obj(raw).locks : []).slice(0, 200).map(cleanLock).filter(Boolean) as Lock[],
  attempts: Object.fromEntries(Object.entries(obj(obj(raw).attempts)).slice(0, 200).map(([k, v]) => [k, { count: num(obj(v).count, 0, 100, 0), until: num(obj(v).until, 0, 1e15, 0), strikes: num(obj(v).strikes, 0, 30, 0) }])),
}));
export const locks = () => lockStore.get().locks;

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
export async function hashSecret(secret: string, salt = b64(crypto.getRandomValues(new Uint8Array(16)))): Promise<Hash> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100_000 }, key, 256);
  return { salt, hash: b64(new Uint8Array(bits)) };
}

// ---- Unlocked state lives in memory only, so everything is locked again on launch. ----
const unlocked = new Map<string, { until: number; surface?: string }>();
export function isUnlocked(id: string): boolean {
  const u = unlocked.get(id);
  if (!u) return false;
  if (Date.now() >= u.until || (u.surface !== undefined && u.surface !== location.hash)) { unlocked.delete(id); return false; }
  return true;
}
export function lockAgain(id?: string): void { if (id) unlocked.delete(id); else unlocked.clear(); mark(); }
function open(lock: Lock) {
  unlocked.set(lock.id, lock.duration === 'surface' ? { until: Infinity, surface: location.hash } : { until: lock.duration === 'close' ? Infinity : Date.now() + lock.duration * 60_000 });
  if (typeof lock.duration === 'number') setTimeout(mark, lock.duration * 60_000 + 50);
  mark();
}

/** The longest a wrong-try wait ever gets. A toy lock must never shut its owner out for years. */
export const MAX_WAIT_MS = 15 * 60_000;
/** Seconds still to wait after too many wrong tries, or 0. Also capped, in case the clock was moved. */
export const waitFor = (id: string) => Math.min(MAX_WAIT_MS / 1000, Math.max(0, Math.ceil(((lockStore.get().attempts[id]?.until ?? 0) - Date.now()) / 1000)));
const setAttempts = (id: string, a: { count: number; until: number; strikes: number }) => lockStore.update((s) => ({ ...s, attempts: { ...s.attempts, [id]: a } }));

export interface Given { pin?: string; password?: string; code?: string }
/** The one check used by the keypad and the typed fields, with one shared attempt budget. */
export async function tryUnlock(lock: Lock, given: Given): Promise<'open' | 'wrong' | 'wait'> {
  if (waitFor(lock.id)) return 'wait';
  const before = lockStore.get().attempts[lock.id] ?? { count: 0, until: 0, strikes: 0 };
  const count = before.count + 1;
  // Count before checking, so parallel guesses cannot slip through. Each fifth miss doubles the wait.
  setAttempts(lock.id, count >= 5 ? { count: 0, until: Date.now() + Math.min(MAX_WAIT_MS, 30_000 * 2 ** before.strikes), strikes: before.strikes + 1 } : { ...before, count });
  let ok = true;
  if (needs(lock.policy, 'pin')) ok = (await hashSecret(given.pin ?? '', lock.pin!.salt)).hash === lock.pin!.hash && ok;
  if (needs(lock.policy, 'password')) ok = (await hashSecret(given.password ?? '', lock.password!.salt)).hash === lock.password!.hash && ok;
  if (needs(lock.policy, 'totp')) { const secret = await vault().get(`lock.${lock.id}`).catch(() => null); ok = !!secret && (await checkTotp(secret, given.code ?? '')) && ok; }
  if (!ok) return waitFor(lock.id) ? 'wait' : 'wrong';
  setAttempts(lock.id, { count: 0, until: 0, strikes: 0 });
  open(lock);
  return 'open';
}

export async function createLock(target: Target, policy: Policy, secrets: { pin?: string; password?: string; totp?: string }, duration: Duration, id = newId()): Promise<Lock | null> {
  if (needs(policy, 'totp') && !(secrets.totp && (await vault().put(`lock.${id}`, secrets.totp).catch(() => false)))) return null;
  const lock: Lock = { id, ...target, policy, duration, createdAt: Date.now(), ...(needs(policy, 'pin') ? { pin: await hashSecret(secrets.pin!) } : {}), ...(needs(policy, 'password') ? { password: await hashSecret(secrets.password!) } : {}) };
  lockStore.update((s) => ({ ...s, locks: [...s.locks.filter((l) => !(l.selector === lock.selector && l.page === lock.page)), lock] }));
  record('lock', `locked ${lock.name}`);
  mark();
  return lock;
}

/** Only an open lock can be removed. */
export async function removeLock(id: string): Promise<boolean> {
  const lock = locks().find((l) => l.id === id);
  if (!lock || !isUnlocked(id)) return false;
  await vault().remove(`lock.${id}`);
  lockStore.update((s) => ({ ...s, locks: s.locks.filter((l) => l.id !== id) }));
  unlocked.delete(id);
  record('lock', `removed the lock on ${lock.name}`);
  mark();
  return true;
}

export const lockedAppearance = (key: string) => locks().find((l) => l.kind === 'appearance' && l.selector === key && !isUnlocked(l.id));
export const lockedSetting = (itemId: string) => locks().find((l) => l.kind === 'element' && (withoutPage(l.selector) === `#setting-${itemId}` || withoutPage(l.selector).startsWith(`#setting-${itemId} `)) && !isUnlocked(l.id));
export const lockedRoute = (hash: string) => locks().find((l) => l.href && (hash === l.href || hash.startsWith(`${l.href}/`)) && !isUnlocked(l.id));

// ---- Enforcement ----
/** The pages that lead back in are never locked: without them a forgotten secret would be a dead end. */
export const ESCAPE_PAGES = ['tickets', 'locks'];
const onEscapePage = (path: EventTarget[]) => { const at = path.find((n): n is Element => n instanceof Element); return !!at?.closest('main') && ESCAPE_PAGES.includes(pageOf(at)); };
/** A lock on the whole window, or anything on a way-out page, is refused. */
export function lockable(el: Element): boolean {
  if (el === document.body || el === document.documentElement || el.id === 'app') return false;
  if ((el.tagName !== 'MAIN' && el.querySelector('main')) || el.querySelector('.dock-page')) return false;
  return !(ESCAPE_PAGES.includes(pageOf(el)) && el.closest('main'));
}
const find = (l: Lock): Element | null => {
  if (l.kind !== 'element') return null;
  // The same page can be on screen in more than one panel, so every match counts.
  try { return [...document.querySelectorAll(l.selector)].find((el) => (l.page === '*' || pageOf(el) === l.page) && lockable(el)) ?? null; } catch { return null; }
};
const lockedElement = (path: EventTarget[]): Lock | undefined => locks().find((l) => !isUnlocked(l.id) && (() => { const el = find(l); return !!el && path.includes(el); })());

let marked = false;
/** Shows locked things as disabled. */
export function mark(): void {
  if (typeof document === 'undefined') return;
  // This runs after every change to the page, so with no locks it must cost next to nothing.
  if (!locks().length && !marked) return;
  const wanted = new Set(locks().filter((l) => !isUnlocked(l.id)).map(find).filter(Boolean) as Element[]);
  for (const el of document.querySelectorAll('[data-locked]')) if (!wanted.has(el)) { el.removeAttribute('data-locked'); el.removeAttribute('aria-disabled'); }
  marked = wanted.size > 0;
  for (const el of wanted) if (!el.hasAttribute('data-locked')) { el.setAttribute('data-locked', ''); el.setAttribute('aria-disabled', 'true'); }
}

const EVENTS = ['click', 'auxclick', 'dblclick', 'pointerdown', 'mousedown', 'keydown', 'keyup', 'keypress', 'beforeinput', 'input', 'change', 'submit', 'paste', 'drop'];
function guard(e: Event) {
  const path = e.composedPath();
  if (onEscapePage(path)) return;
  const lock = lockedElement(path);
  if (!lock) return;
  if (e.type.startsWith('key')) {
    const k = e as KeyboardEvent;
    if (['Tab', 'Escape', 'Shift', 'F10', 'ContextMenu'].includes(k.key) || k.ctrlKey || k.metaKey || k.altKey) return;
  }
  e.preventDefault();
  e.stopImmediatePropagation();
  const activate = e.type === 'click' || (e.type === 'keydown' && ['Enter', ' '].includes((e as KeyboardEvent).key));
  if (activate) promptUnlock(lock, find(lock) as HTMLElement);
}

let lastHash = '';
function guardRoute() {
  const lock = lockedRoute(location.hash);
  if (lock) { location.replace(lastHash && !lockedRoute(lastHash) ? lastHash : '#/home'); promptUnlock(lock, null); }
  else lastHash = location.hash;
}

export function installLockGuard(): () => void {
  for (const type of EVENTS) addEventListener(type, guard, true);
  addEventListener('hashchange', guardRoute);
  const watch = new MutationObserver(() => mark());
  watch.observe(document.body, { childList: true, subtree: true });
  guardRoute();
  mark();
  return () => { for (const type of EVENTS) removeEventListener(type, guard, true); removeEventListener('hashchange', guardRoute); watch.disconnect(); };
}

// ---- Screens ----
const localLadder = createLadder();
const policyName = (p: Policy) => p.split('+').map((x) => ({ pin: tp('PIN', 'PIN'), password: tp('Password', '密碼'), totp: tp('one-time code', '一次性驗證碼') })[x]).join(' + ');
export const durationName = (d: Duration) => (d === 'surface' ? tp('This screen only', '淨係呢一版') : d === 'close' ? tp('Until the app closes', '直到關閉') : tp(`${d} minutes`, `${d} 分鐘`));
export const describePolicy = policyName;
export const TOY_NOTE = () => tp("This lock is for fun. Anyone with this computer can remove it by deleting the app's data. It is not security.", '呢把鎖純粹好玩。掂到呢部機嘅人刪咗個 app 資料就冇咗。佢唔係保安。');

export function promptUnlock(lock: Lock, anchor: Element | null, done?: () => void): void {
  const given: Given = {};
  let note = '';
  const game = createGame({ start: async () => localLadder.start(lock.id, { school: settings.get().schoolMode }), answer: async (nonce, value) => localLadder.answer(lock.id, nonce, value) },
    () => panel.redraw(), () => { setAttempts(lock.id, { ...lockStore.get().attempts[lock.id], count: 0, until: 0 }); note = ''; panel.redraw(); });
  let ticking: ReturnType<typeof setInterval> | undefined;
  const submit = async () => {
    const r = await tryUnlock(lock, given);
    if (r === 'open') { panel.close(); record('lock', `unlocked ${lock.name}`); done?.(); return; }
    sound('invalid');
    if (r === 'wait') localLadder.newLockout(lock.id);
    note = r === 'wait' ? '' : tp('Not right. Try again.', '唔啱，再試。');
    given.pin = ''; given.code = '';
    panel.redraw();
  };
  const panel = openPanel('unlock', () => `${tp('Unlock', '開鎖')} “${lock.name}”`, () => {
    const wait = waitFor(lock.id);
    clearInterval(ticking);
    if (wait) ticking = setInterval(() => panel.redraw(), 1000);
    const enter = (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); void submit(); } };
    return html`<p class="help">${policyName(lock.policy)} · ${tp('stays open', '開咗之後')}: ${durationName(lock.duration)}</p>
      ${needs(lock.policy, 'pin') ? html`<label class="plain-field">PIN<input class="pin-entry" type="password" inputmode="numeric" autocomplete="off" .value=${given.pin ?? ''} @input=${(e: Event) => { given.pin = (e.target as HTMLInputElement).value; }} @keydown=${enter}></label>
        <div class="keypad" role="group" aria-label=${tp('PIN keypad', 'PIN 鍵盤')}>${['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓'].map((k) => html`<button aria-label=${k === '⌫' ? tp('Delete', '刪除') : k === '✓' ? tp('Unlock', '開鎖') : k} @click=${() => { if (k === '✓') return void submit(); given.pin = k === '⌫' ? (given.pin ?? '').slice(0, -1) : `${given.pin ?? ''}${k}`; panel.redraw(); }}>${k}</button>`)}</div>` : nothing}
      ${needs(lock.policy, 'password') ? html`<label class="plain-field">${tp('Password', '密碼')}<input type="password" autocomplete="off" @input=${(e: Event) => { given.password = (e.target as HTMLInputElement).value; }} @keydown=${enter}></label>` : nothing}
      ${needs(lock.policy, 'totp') ? html`<label class="plain-field">${tp('Current one-time code', '而家嘅一次性驗證碼')}<input inputmode="numeric" autocomplete="one-time-code" .value=${given.code ?? ''} @input=${(e: Event) => { given.code = (e.target as HTMLInputElement).value; }} @keydown=${enter}></label>` : nothing}
      <p class="regex-error" role="alert">${wait ? tp(`Too many tries. Wait ${wait} seconds.`, `試得太多，等 ${wait} 秒。`) : note}</p>
      <div class="row"><button class="plain-btn primary" ?disabled=${!!wait} @click=${() => void submit()}>${tp('Unlock', '開鎖')}</button>
        <a href=${`#/tickets/${lock.id}`} @click=${() => panel.close()}>${tp('Forgotten your password?', '唔記得密碼？')}</a></div>
      ${wait ? game.view() : nothing}`;
  }, { anchor, width: 340, height: 520, onClose: () => { clearInterval(ticking); game.stop(); } });
}

export function openLockWizard(target: Target, anchor: Element | null, done?: () => void): void {
  const existing = locks().find((l) => l.selector === target.selector && l.page === target.page);
  if (existing) { promptUnlock(existing, anchor, done); return; }
  const id = newId();
  let step = 0, policy: Policy = 'pin', note = '', code = '', reveal = false, duration: Duration = 5;
  const s: { pin: string; pin2: string; password: string; password2: string } = { pin: '', pin2: '', password: '', password2: '' };
  const secret = newSecret();
  const uri = () => otpauthUri({ issuer: 'Material Radicle', account: target.name.slice(0, 40), secret, ...DEFAULTS });
  const field = (label: string, key: keyof typeof s, numeric = false) => html`<label class="plain-field">${label}<input type="password" inputmode=${numeric ? 'numeric' : 'text'} autocomplete="new-password" .value=${s[key]} @input=${(e: Event) => { s[key] = (e.target as HTMLInputElement).value; }}></label>`;
  const problem = async (): Promise<string> => {
    if (needs(policy, 'pin') && (!/^\d{4,12}$/.test(s.pin) || s.pin !== s.pin2)) return tp('Type the same PIN of 4 to 12 digits twice.', '打兩次相同嘅 4 至 12 位 PIN。');
    if (needs(policy, 'password') && (s.password.length < 4 || s.password !== s.password2)) return tp('Type the same password of at least 4 characters twice.', '打兩次相同、最少 4 個字嘅密碼。');
    if (needs(policy, 'totp') && !(await checkTotp(secret, code))) return tp('That code does not match. Check the clock on the phone and type the current one.', '個碼唔啱。檢查手機時間，再打而家嗰個。');
    return '';
  };
  const panel = openPanel('lock-wizard', () => `${tp('Lock', '鎖住')} “${target.name}”`, () => {
    const steps = [tp('How', '點鎖'), tp('Secret', '秘密'), tp('How long', '開幾耐'), tp('Done', '完成')];
    const code_ = needs(policy, 'totp') ? qrPath(uri()) : null;
    let body: TemplateResult;
    if (step === 0) body = html`<fieldset><legend>${tp('What should open it', '用咩開')}</legend>${POLICIES.map((p) => html`<label class="radio-row"><input type="radio" name="policy" .checked=${p === policy} ?disabled=${needs(p, 'totp') && vaultKind() === 'none'} @change=${() => { policy = p; }}> ${policyName(p)}</label>`)}</fieldset>`;
    else if (step === 1) body = html`${needs(policy, 'pin') ? html`${field(tp('New PIN', '新 PIN'), 'pin', true)}${field(tp('PIN again', '再打 PIN'), 'pin2', true)}` : nothing}
      ${needs(policy, 'password') ? html`${field(tp('New password', '新密碼'), 'password')}${field(tp('Password again', '再打密碼'), 'password2')}` : nothing}
      ${code_ ? html`<p>${tp('Scan this with an authenticator app, then type the code it shows.', '用驗證器 app 掃，再打佢顯示嘅碼。')}</p>
        <svg class="qr" viewBox="0 0 ${code_.size} ${code_.size}" role="img" aria-label=${tp('QR code for this lock. The same secret can be shown as text below.', '呢把鎖嘅 QR 碼，下面可以顯示文字版。')} shape-rendering="crispEdges"><rect width=${code_.size} height=${code_.size} fill="#fff"></rect><path d=${code_.d} fill="#000"></path></svg>
        ${reveal ? html`<p><code class="secret">${grouped(secret)}</code></p>` : html`<button class="plain-btn" @click=${() => { reveal = true; panel.redraw(); }}>${tp('Show the secret as text', '顯示文字版秘密')}</button>`}
        <label class="plain-field">${tp('Current code', '而家嘅碼')}<input inputmode="numeric" autocomplete="one-time-code" .value=${code} @input=${(e: Event) => { code = (e.target as HTMLInputElement).value; }}></label>` : nothing}
      <p class="help">${tp('Each lock has its own secret. Opening one never opens another.', '每把鎖有自己嘅秘密，開一把唔會開到另一把。')}</p>`;
    else if (step === 2) body = html`<fieldset><legend>${tp('Stays open for', '開咗幾耐')}</legend>${(['surface', 5, 30, 'close'] as Duration[]).map((d) => html`<label class="radio-row"><input type="radio" name="duration" .checked=${d === duration} @change=${() => { duration = d; }}> ${durationName(d)}</label>`)}</fieldset>`;
    else body = html`<p>${tp('Locked. It also locks again every time the app starts.', '鎖好喇。每次開 app 都會再鎖。')}</p>`;
    return html`<ol class="wizard-steps">${steps.map((name, i) => html`<li aria-current=${i === step ? 'step' : nothing}>${name}</li>`)}</ol>
      <p class="toy-note">${TOY_NOTE()} <a href="#/locks">${tp('All locks', '全部鎖')}</a></p>${body}
      <p class="regex-error" role="alert">${note}</p>
      <div class="row">${step > 0 && step < 3 ? html`<button class="plain-btn" @click=${() => { step -= 1; note = ''; panel.redraw(); }}>${tp('Back', '返回')}</button>` : nothing}
        <button class="plain-btn primary" @click=${async () => {
          if (step === 3) { panel.close(); return; }
          note = step === 1 ? await problem() : '';
          if (!note && step === 2) {
            const made = await createLock(target, policy, { pin: s.pin, password: s.password, totp: secret }, duration, id);
            if (!made) note = tp('The secret could not be stored, so nothing was locked.', '秘密存唔到，所以冇鎖到。');
            else done?.();
          }
          if (!note) step += 1;
          panel.redraw();
        }}>${step === 2 ? tp('Lock it', '鎖住') : step === 3 ? tp('Close', '關閉') : tp('Next', '下一步')}</button></div>`;
  }, { anchor, width: 360, height: 540 });
}

export async function removeAfterAsking(lock: Lock): Promise<void> {
  if (!isUnlocked(lock.id)) { toast(tp('Open the lock first, then remove it.', '先開鎖，再移除。'), { tone: 'error' }); promptUnlock(lock, null); return; }
  if (await confirm(tp('Remove this lock', '移除呢把鎖'), `${lock.name}: ${tp('its secret is deleted too.', '佢嘅秘密都會刪除。')}`, tp('Remove', '移除'))) await removeLock(lock.id);
}
