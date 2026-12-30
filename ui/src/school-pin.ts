// The School mode PIN. Only a salted, slow hash is stored. It is a convenience lock, not a security
// boundary: clearing the browser data removes it.
import { own } from './storage-key';
import { nothing } from 'lit';
import { openModal } from './modal';
import { t } from './i18n';
import { btn } from './c';
import { html } from './words';

export const PIN_KEY = own('material-radicle.school-pin');
export const pinSupported = () => typeof crypto !== 'undefined' && !!crypto.subtle;

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s: string) => new Uint8Array((s.match(/../g) ?? []).map((x) => parseInt(x, 16)));

async function derive(pin: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: 100_000 }, key, 256));
}

export async function storePin(pin: string): Promise<void> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  localStorage.setItem(PIN_KEY, JSON.stringify({ salt: hex(salt), hash: await derive(pin, salt) }));
}

export async function checkPin(pin: string): Promise<boolean> {
  const raw = localStorage.getItem(PIN_KEY);
  if (!raw) return false;
  if (raw.startsWith('{')) {
    try {
      const { salt, hash } = JSON.parse(raw);
      return (await derive(pin, unhex(salt))) === hash;
    } catch {
      return false;
    }
  }
  // A PIN saved by an earlier version: one unsalted-by-random SHA-256.
  const old = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`material-radicle:${pin}`));
  return hex(old) === raw;
}

/** Asks for a PIN. With `create`, asks twice and stores it. Resolves true when School mode may change. */
export function askPin(create: boolean): Promise<boolean> {
  return new Promise((resolve) => {
    let pin = '';
    let again = '';
    let error = '';
    let result = false;
    const title = t(create ? 'pin.create' : 'pin.enter');
    const submit = async (e: Event) => {
      e.preventDefault();
      if (create && pin.length < 4) error = t('pin.short');
      else if (create && pin !== again) error = t('pin.differ');
      else if (create) { await storePin(pin); result = true; modal.close(); return; }
      else if (await checkPin(pin)) { result = true; modal.close(); return; }
      else error = t('pin.wrong');
      modal.redraw();
    };
    const field = (label: string, set: (v: string) => void, first: boolean) => html`<label class="plain-field"><span>${label}</span><input type="password" inputmode="numeric" autocomplete="off" maxlength="64" ?autofocus=${first} @input=${(e: Event) => set((e.target as HTMLInputElement).value)}></label>`;
    const modal = openModal(() => html`<form @submit=${submit}>
      <h2>${title}</h2>
      ${create ? html`<p class="help">${t('pin.about')}</p>` : nothing}
      ${field(t('pin.label'), (v) => { pin = v; }, true)}
      ${create ? field(t('pin.again'), (v) => { again = v; }, false) : nothing}
      <p class="regex-error" role="alert">${error}</p>
      <div class="row">${btn(t('action.cancel'), () => modal.close(), { kind: 'text' })}<button class="plain-btn primary-btn" type="submit">${t('action.continue')}</button></div>
    </form>`, { label: title, onClose: () => resolve(result) });
  });
}
