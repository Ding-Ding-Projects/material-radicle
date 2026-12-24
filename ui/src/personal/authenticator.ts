// An authenticator: register an account from an otpauth address, a QR picture or a typed secret,
// then read the current code. Everything stays on this computer.
import { html, nothing, TemplateResult } from 'lit';
import jsQR from 'jsqr';
import { createStore, obj, text, newId } from './store';
import { vault, vaultKind } from './vault';
import { totp, parseOtpauth, base32Decode, secondsLeft, cleanParams, checkTotp, newSecret, otpauthUri, grouped, TotpParams, Algorithm, DEFAULTS, Otpauth } from './totp';
import { qrPath } from './qr';
import { newSearch, searchBox, filterBy } from '../regex/search-box';
import { tp } from '../i18n';
import { select } from '../c';
import { copy, record, superConfirm, formatTime } from '../ui';
import { download } from '../exports';
import { pageHeader, card, empty } from '../views/parts';

export interface Account extends TotpParams { id: string; issuer: string; account: string; group: string }
export const accounts = createStore<Account[]>('material-radicle.authenticator.v1', (raw) => (Array.isArray(raw) ? raw : []).slice(0, 500).map(obj).filter((a) => typeof a.id === 'string').map((a) => ({
  id: text(a.id, '', 60), issuer: text(a.issuer, '', 60), account: text(a.account, '', 80), group: text(a.group, '', 40), ...cleanParams(a),
})));

export async function addAccount(o: Otpauth, group = ''): Promise<Account | null> {
  const id = newId();
  if (!base32Decode(o.secret) || !(await vault().put(`totp.${id}`, o.secret))) return null;
  const a: Account = { id, issuer: o.issuer.slice(0, 60), account: o.account.slice(0, 80), group: group.slice(0, 40), ...cleanParams(o) };
  accounts.update((all) => [...all, a]);
  record('authenticator', `added ${a.issuer || a.account}`);
  return a;
}
export async function removeAccounts(ids: string[]): Promise<void> {
  for (const id of ids) await vault().remove(`totp.${id}`);
  accounts.update((all) => all.filter((a) => !ids.includes(a.id)));
  record('authenticator', `removed ${ids.length}`);
}

export const MAX_IMAGE = 4 * 1024 * 1024;
/** Reads an otpauth address out of picture pixels, or null when there is no readable code. */
export const readQr = (data: Uint8ClampedArray, width: number, height: number) => jsQR(data, width, height)?.data ?? null;
async function decodeImage(file: Blob): Promise<string | null> {
  if (file.size > MAX_IMAGE) return null;
  const bitmap = await createImageBitmap(file);
  if (bitmap.width * bitmap.height > 16_000_000) return null;
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width; canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0);
  return readQr(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
}

const search = newSearch();
const codes = new Map<string, { step: number; now: string; next: string; missing: boolean }>();
const picked = new Set<string>();
const form = { uri: '', issuer: '', account: '', secret: '', group: '', algorithm: 'SHA1' as Algorithm, digits: 6, period: 30 };
let note = '';
let showNext = new Set<string>();
let timer: ReturnType<typeof setTimeout> | undefined;
let camera: MediaStream | null = null;
let pair: { secret: string; code: string; reveal: boolean; note: string } | null = null;

/** Whether the page is showing, in the front panel or beside it. */
export const onScreen = () => !!document.querySelector('.dock-page[data-route="authenticator"]') || document.documentElement.dataset.page === 'authenticator';
export function stopCamera(): void {
  camera?.getTracks().forEach((t) => t.stop());
  camera = null;
}

async function register(o: Otpauth | null, update: () => void, bad: string) {
  if (!o) { note = bad; update(); return; }
  const added = await addAccount(o, form.group);
  note = added ? tp('Added. Type the code into the service to finish its setup.', '加咗。將個碼打返入個服務度完成設定。') : tp('The secret could not be stored.', '秘密存唔到。');
  if (added) Object.assign(form, { uri: '', issuer: '', account: '', secret: '' });
  update();
}
const badUri = () => tp('That is not a usable otpauth://totp address.', '呢個唔係用得嘅 otpauth://totp 網址。');

async function fromImage(file: Blob | null | undefined, update: () => void) {
  if (!file) return;
  let found: string | null = null;
  try { found = await decodeImage(file); } catch { found = null; }
  await register(found ? parseOtpauth(found) : null, update, tp('No authenticator QR code could be read from that picture.', '呢張相讀唔到驗證器 QR 碼。'));
}

async function startCamera(update: () => void) {
  try {
    camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
  } catch {
    note = tp('The camera could not be opened. It may be blocked or missing. Use a picture or type the secret.', '開唔到相機，可能冇或者俾人擋住。用圖片或者打秘密啦。'); update(); return;
  }
  update();
  const video = document.querySelector<HTMLVideoElement>('video.scan');
  if (!video) return stopCamera();
  video.srcObject = camera;
  await video.play().catch(() => {});
  const canvas = document.createElement('canvas');
  const tick = () => {
    if (!camera || !video.isConnected) return stopCamera();
    if (video.videoWidth) {
      canvas.width = video.videoWidth; canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(video, 0, 0);
      const data = readQr(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      const parsed = data ? parseOtpauth(data) : null;
      if (parsed) { stopCamera(); void register(parsed, update, badUri()); return; }
    }
    setTimeout(tick, 300);
  };
  tick();
}

async function refreshCodes(list: Account[], update: () => void) {
  let changed = false;
  for (const a of list) {
    const step = Math.floor(Date.now() / 1000 / a.period);
    if (codes.get(a.id)?.step === step) continue;
    const secret = await vault().get(`totp.${a.id}`);
    codes.set(a.id, { step, missing: !secret, now: secret ? await totp(secret, Date.now(), a) : '', next: secret ? await totp(secret, Date.now() + a.period * 1000, a) : '' });
    changed = true;
  }
  if (changed) update();
}

function pairing(update: () => void): TemplateResult {
  if (!pair) return html`<button class="plain-btn" @click=${() => { pair = { secret: newSecret(), code: '', reveal: false, note: '' }; update(); }}>${tp('Show a new code to scan on a phone', '整個新碼俾手機掃')}</button>`;
  const p = pair;
  const o: Otpauth = { issuer: form.issuer || 'Material Radicle', account: form.account || tp('me', '我'), secret: p.secret, ...DEFAULTS };
  const code = qrPath(otpauthUri({ ...o, account: form.account || 'me' }));
  return html`<p>${tp('Scan with a phone, then type the code it shows. The account is kept only after that code is right.', '用手機掃，再打佢顯示嘅碼。啱咗先會儲低。')}</p>
    <svg class="qr" viewBox="0 0 ${code.size} ${code.size}" role="img" aria-label=${tp('QR code holding the new secret. It can be shown as text below.', '載住新秘密嘅 QR 碼，下面可以顯示文字版。')} shape-rendering="crispEdges"><rect width=${code.size} height=${code.size} fill="#fff"></rect><path d=${code.d} fill="#000"></path></svg>
    ${p.reveal ? html`<p><code class="secret">${grouped(p.secret)}</code></p>` : html`<button class="plain-btn" @click=${() => { p.reveal = true; update(); }}>${tp('Show the secret as text', '顯示文字版秘密')}</button>`}
    <label class="plain-field">${tp('Code from the phone', '手機顯示嘅碼')}<input inputmode="numeric" autocomplete="one-time-code" .value=${p.code} @input=${(e: Event) => { p.code = (e.target as HTMLInputElement).value; }}></label>
    <p class="regex-error" role="alert">${p.note}</p>
    <div class="row"><button class="plain-btn primary" @click=${async () => { if (!(await checkTotp(p.secret, p.code))) { p.note = tp('That code does not match. Check the clock on the phone.', '個碼唔啱，檢查手機時間。'); update(); return; } pair = null; await register(o, update, ''); }}>${tp('Check and keep', '核對並儲低')}</button>
      <button class="plain-btn" @click=${() => { pair = null; update(); }}>${tp('Cancel', '取消')}</button></div>`;
}

export function authenticatorView(update: () => void): TemplateResult {
  const all = accounts.get();
  const found = filterBy(search, all, (a) => `${a.issuer} ${a.account} ${a.group}`, update);
  void refreshCodes(all, update);
  clearTimeout(timer);
  timer = setTimeout(() => { if (onScreen()) update(); else stopCamera(); }, 1000);
  const move = (id: string, by: number) => { accounts.update((list) => { const i = list.findIndex((a) => a.id === id), j = i + by; if (j < 0 || j >= list.length) return list; const next = [...list]; [next[i], next[j]] = [next[j], next[i]]; return next; }); update(); };
  const groups = [...new Set(found.items.map((a) => a.group))];
  const input = (label: string, key: 'issuer' | 'account' | 'secret' | 'group' | 'uri', type = 'text') => html`<label class="plain-field">${label}<input type=${type} autocomplete="off" spellcheck="false" .value=${form[key]} @input=${(e: Event) => { form[key] = (e.target as HTMLInputElement).value; }}></label>`;
  return html`${pageHeader(tp('Authenticator', '驗證碼'), tp('One-time codes, kept on this computer. Nothing is sent anywhere.', '一次性驗證碼，只留喺呢部機，唔會傳出去。'))}
    <p class="toy-note">${vaultKind() === 'os' ? tp('Secrets are encrypted by this computer’s operating system.', '秘密由呢部機嘅作業系統加密。') : vaultKind() === 'browser' ? tp('In a browser, secrets are encrypted with a key kept in this browser’s storage. That is weaker than the desktop app, which uses the operating system.', '喺瀏覽器，秘密用存喺瀏覽器嘅密匙加密，冇桌面版用作業系統咁穩陣。') : tp('Secrets cannot be stored safely here, so accounts cannot be added.', '呢度冇辦法安全儲存秘密，所以加唔到帳戶。')}</p>
    ${card(html`<p class="help">${tp(`This computer's time: ${formatTime(Date.now(), { seconds: true })}. If a service refuses a right-looking code, this clock is probably wrong.`, `呢部機而家 ${formatTime(Date.now(), { seconds: true })}。個碼睇落啱但服務唔收，多數係時間唔準。`)}</p>
      ${searchBox({ label: tp('Search accounts', '搜尋帳戶'), state: search, onChange: update })}
      <div class="row"><button class="plain-btn" ?disabled=${!all.length} data-why=${tp('Add an account first.', '要先加一個帳戶。')} @click=${() => download('authenticator-accounts.json', JSON.stringify({ note: 'Secrets are not included in this file.', accounts: all }, null, 2), 'application/json')}>${tp('Export list (no secrets)', '匯出清單（冇秘密）')}</button>
        <button class="plain-btn" ?disabled=${!picked.size} data-why=${tp('Tick at least one account first.', '要先剔最少一個帳戶。')} @click=${async () => { if (!(await superConfirm(tp('Export secrets for the selected accounts into a readable file', '將揀咗帳戶嘅秘密匯出做睇得明嘅檔'), 'authenticator', tp('Export secrets', '匯出秘密')))) return; const lines: string[] = []; for (const a of all.filter((x) => picked.has(x.id))) { const secret = await vault().get(`totp.${a.id}`); if (secret) lines.push(otpauthUri({ ...a, secret })); } download('authenticator-secrets.txt', lines.join('\n'), 'text/plain'); }}>${tp('Export secrets…', '匯出秘密…')}</button>
        <button class="plain-btn" ?disabled=${!picked.size} data-why=${tp('Tick at least one account first.', '要先剔最少一個帳戶。')} @click=${async () => { if (await superConfirm(tp(`Remove ${picked.size} accounts and their secrets`, `移除 ${picked.size} 個帳戶同秘密`), 'authenticator', tp('Remove', '移除'))) { await removeAccounts([...picked]); picked.clear(); update(); } }}>${tp('Remove selected', '移除揀咗嘅')}</button></div>
      ${found.items.length ? groups.map((g) => html`${g ? html`<h2>${g}</h2>` : nothing}<ul class="personal-list codes">${found.items.filter((a) => a.group === g).map((a) => {
        const c = codes.get(a.id);
        const left = secondsLeft(Date.now(), a.period);
        return html`<li><input type="checkbox" aria-label=${`${tp('Select', '揀')} ${a.issuer} ${a.account}`} .checked=${picked.has(a.id)} @change=${(e: Event) => { if ((e.target as HTMLInputElement).checked) picked.add(a.id); else picked.delete(a.id); update(); }}>
          <div class="grow"><strong>${a.issuer || a.account}</strong><span class="help">${a.issuer ? a.account : ''} · ${a.algorithm} · ${a.digits} · ${a.period}s</span>
            ${c?.missing ? html`<span class="regex-error">${tp('Its secret is missing on this computer. Remove it and add it again.', '呢部機搵唔到佢嘅秘密，移除再加過。')}</span>`
              : html`<button class="otp" aria-label=${`${tp('Copy code', '抄驗證碼')} ${c?.now ?? ''}`} @click=${() => c && copy(c.now)}>${c ? grouped(c.now, Math.ceil(a.digits / 2)) : '…'}</button>
              <span class="help">${tp(`${left} seconds left`, `仲有 ${left} 秒`)}</span><progress max=${a.period} .value=${left}></progress>
              ${showNext.has(a.id) ? html`<span class="help">${tp('Next', '下一個')}: ${c ? grouped(c.next, Math.ceil(a.digits / 2)) : ''}</span>` : nothing}`}</div>
          <span class="row"><button class="panel-btn" aria-pressed=${String(showNext.has(a.id))} @click=${() => { if (!showNext.delete(a.id)) showNext.add(a.id); update(); }}>${tp('Next code', '下一個碼')}</button>
            <button class="panel-btn" aria-label=${tp('Move up', '上移')} @click=${() => move(a.id, -1)}>↑</button><button class="panel-btn" aria-label=${tp('Move down', '下移')} @click=${() => move(a.id, 1)}>↓</button></span></li>`;
      })}</ul>`) : empty(all.length ? tp('No account matches.', '冇帳戶符合。') : tp('No accounts yet. Add one below.', '仲未有帳戶，喺下面加。'), 'key')}`)}
    ${card(html`<h2 class="md-typescale-title-large">${tp('Add an account', '加帳戶')}</h2>
      <p class="regex-error" role="status">${note}</p>
      ${input(tp('Paste an otpauth:// address', '貼 otpauth:// 網址'), 'uri', 'password')}
      <button class="plain-btn" @click=${() => void register(parseOtpauth(form.uri), update, badUri())}>${tp('Add from address', '用網址加')}</button>
      <div class="row"><label class="file-btn">${tp('QR picture file', 'QR 圖片檔')}<input type="file" accept="image/*" @change=${(e: Event) => void fromImage((e.target as HTMLInputElement).files?.[0], update)}></label>
        <button class="plain-btn" @click=${async () => { try { for (const item of await navigator.clipboard.read()) { const type = item.types.find((t) => t.startsWith('image/')); if (type) return void fromImage(await item.getType(type), update); } note = tp('There is no picture on the clipboard.', '剪貼簿冇圖片。'); } catch { note = tp('The clipboard could not be read here.', '呢度讀唔到剪貼簿。'); } update(); }}>${tp('QR picture from clipboard', '剪貼簿 QR 圖')}</button>
        ${camera ? html`<button class="plain-btn" @click=${() => { stopCamera(); update(); }}>${tp('Stop camera', '閂相機')}</button>` : html`<button class="plain-btn" @click=${() => void startCamera(update)}>${tp('Scan with camera', '用相機掃')}</button>`}</div>
      ${camera ? html`<video class="scan" muted playsinline></video>` : nothing}
      <details><summary>${tp('Type the secret', '自己打秘密')}</summary>
        ${input(tp('Service', '服務'), 'issuer')}${input(tp('Account', '帳戶'), 'account')}${input(tp('Secret (base32)', '秘密（base32）'), 'secret', 'password')}${input(tp('Group', '分組'), 'group')}
        <div class="row">${select(tp('Algorithm', '算法'), form.algorithm, ['SHA1', 'SHA256', 'SHA512'].map((x) => [x, x] as [string, string]), (v) => { form.algorithm = v as Algorithm; })}
          ${select(tp('Digits', '位數'), String(form.digits), ['6', '7', '8'].map((x) => [x, x] as [string, string]), (v) => { form.digits = +v; })}
          <label class="plain-field">${tp('Seconds', '秒數')}<input type="number" min="5" max="300" .value=${String(form.period)} @change=${(e: Event) => { form.period = +(e.target as HTMLInputElement).value; }}></label></div>
        <button class="plain-btn" @click=${() => { const secret = form.secret.replace(/[\s-]/g, '').toUpperCase(); void register(base32Decode(secret) && (form.issuer || form.account) ? { issuer: form.issuer, account: form.account, secret, ...cleanParams(form) } : null, update, tp('Give a service or account name and a base32 secret (letters A to Z and digits 2 to 7).', '要有服務或帳戶名，同 base32 秘密（A 至 Z 同 2 至 7）。')); }}>${tp('Add', '加')}</button></details>
      <details ?open=${!!pair}><summary>${tp('Pair a phone with a new secret', '用新秘密配對手機')}</summary>${pairing(update)}</details>`)}`;
}
export const resetAuthenticatorView = () => { stopCamera(); pair = null; note = ''; codes.clear(); picked.clear(); showNext = new Set(); clearTimeout(timer); };
