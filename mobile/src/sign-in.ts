// Signing in to a host. The password goes from this sheet to the host and, when the person stays
// signed in, into the phone's key store. It is kept nowhere else.
import { nothing } from 'lit';
import { html } from '../../ui/src/words';
import { tp } from '../../ui/src/i18n';
import { btn, icon, toggle } from '../../ui/src/c';
import { openModal, type Modal } from '../../ui/src/modal';
import { passField } from './parts.ts';

interface What { ok: true; mode: 'signin' | 'register' | 'password'; name: string; url: string; insecure: boolean; canStay: boolean }
type Values = { username?: string; password?: string; register?: boolean; stay?: boolean; current?: string; next?: string };
type Result = { ok: boolean; error?: string };
const MIN = 10;

export function askSignIn(what: What, send: (v: Values) => Promise<Result>): Promise<Result> {
  return new Promise((resolve) => {
    const v = { username: '', password: '', repeat: '', current: '', stay: true };
    let problem = '', busy = false, done: Result = { ok: false, error: tp('Nothing was changed.', '冇改到嘢。') };
    const making = what.mode !== 'signin';
    const title = what.mode === 'signin' ? tp('Sign in', '登入') : what.mode === 'register' ? tp('Create the owner account', '開主人帳戶') : tp('Change the password', '改密碼');
    const submit = async (e: Event, m: Modal) => {
      e.preventDefault();
      if (busy) return;
      problem = making && v.password.length < MIN ? tp(`Use at least ${MIN} characters.`, `最少 ${MIN} 個字。`)
        : making && v.password !== v.repeat ? tp('The two passwords are not the same.', '兩個密碼唔一樣。') : '';
      if (!problem) {
        busy = true; m.redraw();
        const r = await send(what.mode === 'password' ? { current: v.current, next: v.password } : { username: v.username.trim(), password: v.password, register: what.mode === 'register', stay: v.stay }).catch((err): Result => ({ ok: false, error: String(err?.message ?? err) }));
        busy = false;
        if (r.ok) { done = r; m.close(); return; }
        problem = r.error ?? tp('That did not work.', '唔得。');
      }
      m.redraw();
    };
    openModal((m) => html`<form class="phone-form" autocomplete="on" @submit=${(e: Event) => void submit(e, m)}>
      <div class="sheet-head"><h2>${title}</h2><button type="button" class="plain-btn sheet-close" aria-label=${tp('Close', '閂')} @click=${() => m.close()}>×</button></div>
      <p class="phone-where" data-user-text><strong>${what.name}</strong><code>${what.url}</code></p>
      ${what.insecure ? html`<p class="phone-note warn">${icon('warning')}<span>${tp('This address uses plain http, so the password crosses the network unprotected. Use it only on a network you trust.', '呢個地址用緊冇加密嘅 http，密碼會冇保護咁經過網絡。淨係喺信得過嘅網絡先好用。')}</span></p>` : nothing}
      ${what.mode === 'register' ? html`<p class="help">${tp('This host has no owner yet. The first account owns it.', '呢部主機未有主人。第一個開嘅帳戶就係主人。')}</p>` : nothing}
      ${what.mode === 'password' ? passField(tp('Password now', '而家嘅密碼'), v.current, (x) => { v.current = x; }, 'current-password')
        : html`<label class="phone-field"><span>${tp('Name', '名')}</span><input name="username" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" data-no-draft required maxlength="64" .value=${v.username} @input=${(e: Event) => { v.username = (e.target as HTMLInputElement).value; }}></label>`}
      ${passField(what.mode === 'signin' ? tp('Password', '密碼') : tp('New password', '新密碼'), v.password, (x) => { v.password = x; }, making ? 'new-password' : 'current-password')}
      ${making ? passField(tp('The same password again', '再打一次'), v.repeat, (x) => { v.repeat = x; }, 'new-password') : nothing}
      ${what.canStay && what.mode !== 'password' ? toggle(tp('Stay signed in on this phone', '喺呢部電話保持登入'), v.stay, (x) => { v.stay = x; m.redraw(); }, tp('Kept in the key store of the phone, encrypted.', '加密咗放喺電話嘅鎖匙庫。')) : nothing}
      ${problem ? html`<p class="phone-note bad" role="alert">${icon('error')}<span>${problem}</span></p>` : nothing}
      <button class="phone-big shine" ?disabled=${busy}>${busy ? tp('Asking the host…', '問緊主機…') : title}</button>
    </form>`, { label: title, className: 'sheet phone-sheet', onClose: () => { v.password = v.repeat = v.current = ''; resolve(done); } });
  });
}
