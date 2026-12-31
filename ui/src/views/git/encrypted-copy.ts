import { nothing } from 'lit';
import { apiBase, isDemo } from '../../api';
import { capabilities } from '../../bridge';
import { btn, progress, textField } from '../../c';
import { tp } from '../../i18n';
import { openModal } from '../../modal';
import { html } from '../../words';
import { MIN_LENGTH, MIN_SCORE, strength } from '../storage/strength';
import { storageAction } from '../storage/state';

export function protectedEndpoint(address: string) {
  try {
    const url = new URL(address);
    return url.protocol === 'https:' || (url.protocol === 'http:' && ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname));
  } catch { return false; }
}
function trusted() {
  const host = capabilities().hostUrl || apiBase();
  if ((globalThis as any).materialRadicle?.bridge) return !host || protectedEndpoint(host);
  return protectedEndpoint(location.href) && (!host || protectedEndpoint(new URL(host, location.href).href));
}

export function encryptedCopy(name: string, source?: string) {
  let local = name.toLowerCase().slice(0, 64), password = '', again = '', busy = false, error = '';
  const label = tp('Public with encrypted files', '公開分享加密檔案');
  const clear = () => { password = again = ''; };
  const origin = capabilities().hostUrl || apiBase();
  const available = () => !isDemo() && trusted() && origin === (capabilities().hostUrl || apiBase());
  const valid = () => /^[a-z0-9][a-z0-9._-]{0,63}$/.test(local) && [...password].length >= MIN_LENGTH
    && strength(password).score >= MIN_SCORE && password === again;
  const modal = openModal(m => html`<div data-no-draft>
    <h2>${label}</h2>
    <p>${source ? tp('Copy only the latest committed files. History, unsaved edits and the original folder stay where they are.', '只複製最新提交嘅檔案。紀錄、未提交嘅修改同原本嘅資料夾都留喺原處。')
      : tp('Add files in Encrypted storage after setup.', '設定好之後，去加密儲存加入檔案。')}</p>
    <p>${tp('Anyone can download the encrypted data. The host uses your password to encrypt the files and their names. Keep the password safe. It cannot be recovered.', '任何人都可以下載加密資料。主機會用你嘅密碼加密檔案同檔名。請保管好密碼，遺失咗就搵唔返。')}</p>
    ${busy ? html`<div role="status">${progress()}${tp('Encrypting files…', '加密緊檔案…')}</div>` : !available()
      ? html`<p role="alert">${tp('Use HTTPS or open the app locally on the host to enter a password. Sample mode cannot create encrypted files.', '請用 HTTPS 或喺主機本機開啟程式輸入密碼。示範模式唔可以建立加密檔案。')}</p>`
      : html`<div class="guided-form">
        ${textField(tp('Local name', '本機名稱'), local, v => { local = v.trim().toLowerCase(); m.redraw(); })}
        <label class="plain-field">${tp('Password', '密碼')}<input type="password" autocomplete="new-password" data-no-draft @input=${(e: Event) => { password = (e.target as HTMLInputElement).value; m.redraw(); }}></label>
        <label class="plain-field">${tp('Confirm password', '確認密碼')}<input type="password" autocomplete="new-password" data-no-draft @input=${(e: Event) => { again = (e.target as HTMLInputElement).value; m.redraw(); }}></label>
        <p aria-live="polite">${again && again !== password ? tp('Passwords do not match.', '兩次輸入嘅密碼唔一樣。')
          : !/^[a-z0-9][a-z0-9._-]{0,63}$/.test(local) ? tp('Use a short local name with letters, digits, dots, underscores or dashes.', '請用英文字母、數字、點、底線或者橫線改名。')
          : !valid() ? tp('Choose a strong passphrase of at least eight characters and enter it twice.', '請輸入最少八個字嘅強密碼，再輸入一次。') : tp('Ready to encrypt. Automatic sync will be enabled.', '可以加密，將會開啟自動同步。')}</p></div>`}
    ${error ? html`<p role="alert">${error}</p>` : nothing}
    <div class="row">${btn(tp('Close', '關閉'), () => m.close(), { kind: 'text' })}
      ${!busy && available() ? btn(tp('Create encrypted copy', '建立加密副本'), create, { icon: 'lock', disabled: !valid() }) : nothing}</div>
  </div>`, { label, onClose: () => { closed = true; clear(); } });
  let closed = false;
  async function create() {
    if (busy || !valid() || !available()) return;
    busy = true;
    error = '';
    modal.redraw();
    try {
      const request = storageAction<{ name: string }>({ op: 'storage-encrypted-public', name: local, source, password });
      clear();
      const result = await request;
      if (!result.value) { error = result.error; return; }
      if (!closed) { modal.close(); location.hash = '#/storage/' + encodeURIComponent(result.value.name); }
    } catch { error = tp('Check Encrypted storage before trying again.', '再試之前請先檢查加密儲存。'); }
    finally { clear(); busy = false; modal.redraw(); }
  }
}
