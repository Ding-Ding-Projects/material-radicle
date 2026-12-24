// Pre-made host account: the deploy app writes the host's owner account into the new data volume
// before the host starts, so it is ready to sign in to. The password is hashed here with the same
// scrypt settings the host uses (server/src/auth-store.mjs) and is never stored, logged or put on a
// command line; only the hash reaches the volume, through stdin of a one-off container.
import { randomBytes, scrypt } from 'node:crypto';
import { L } from './text.mjs';
import { StepError } from './errors.mjs';

export const USERNAME = /^[A-Za-z0-9._-]{1,64}$/;
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 1024;
const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 96 * 1024 * 1024 };
const KEY_LENGTH = 64;

export function accountFields() {
  const on = { name: 'premakeAccount', equals: true };
  return [
    { name: 'premakeAccount', type: 'checkbox', label: L('Pre make the host account', '預先開好主機帳戶'), help: L('Creates the sign-in account now, so the host is ready to sign in to when it starts. Leave it off to create the account in the browser instead.', '而家就開好登入帳戶，主機一開就登入得。唔剔就喺瀏覽器自己開。') },
    { name: 'accountName', type: 'text', label: L('Account name', '帳戶名稱'), pattern: '[A-Za-z0-9._-]{1,64}', patternHelp: L('Letters, numbers, dots, dashes or underscores.', '字母、數字、點、連字號或者底線。'), showIf: on },
    { name: 'accountPassword', type: 'secret', label: L('Password', '密碼'), help: L(`At least ${PASSWORD_MIN} characters. It is not saved by this app.`, `最少 ${PASSWORD_MIN} 個字。呢個程式唔會儲存。`), showIf: on },
    { name: 'accountPasswordAgain', type: 'secret', label: L('Password again', '再輸入密碼'), showIf: on },
  ];
}

/** Checks the account choice. Returns null when the option is off. */
export function checkAccount(values) {
  if (!values.premakeAccount) return null;
  const bad = (en, zh) => { throw new StepError(L(en, zh), { recovery: [L('Fix the account fields, or turn the option off.', '改好帳戶欄位，或者唔剔呢個選項。')] }); };
  if (!USERNAME.test(values.accountName ?? '')) bad('Give the account a name of letters, numbers, dots, dashes or underscores.', '帳戶名稱只可以用字母、數字、點、連字號或者底線。');
  const pw = values.accountPassword ?? '';
  if (pw.length < PASSWORD_MIN) bad(`Use a password of at least ${PASSWORD_MIN} characters.`, `密碼最少要 ${PASSWORD_MIN} 個字。`);
  if (pw.length > PASSWORD_MAX) bad(`Use a password of at most ${PASSWORD_MAX} characters.`, `密碼最多 ${PASSWORD_MAX} 個字。`);
  if (pw !== values.accountPasswordAgain) bad('The two passwords are not the same.', '兩次輸入嘅密碼唔一樣。');
  return { username: values.accountName };
}

export function hashPassword(password) {
  return new Promise((done, fail) => {
    const salt = randomBytes(16);
    scrypt(password, salt, KEY_LENGTH, SCRYPT, (error, key) => (error ? fail(error) : done({ algorithm: 'scrypt', N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, salt: salt.toString('base64'), key: key.toString('base64') })));
  });
}

/** The owner record the host reads from <data>/owner.json. */
export async function ownerRecord(values, now = new Date()) {
  return { username: values.accountName, password: await hashPassword(values.accountPassword), created: now.toISOString() };
}

// Runs inside the image: reads the record from stdin and creates owner.json only if none exists.
export const SEED_SCRIPT = "const fs=require('fs');let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{const dir='/radicle/material-radicle';fs.mkdirSync(dir,{recursive:true,mode:0o700});const o=JSON.parse(d);if(!o||typeof o.username!=='string'||!o.password)process.exit(3);fs.writeFileSync(dir+'/owner.json',JSON.stringify(o,null,2),{flag:'wx',mode:0o600});})";

/** Writes the pre-made account into the instance's data volume. */
export async function seedOwner(host, record, values) {
  const owner = await ownerRecord(values);
  await host.docker(['run', '--rm', '-i', '--entrypoint', 'node', '-v', `${record.volume}:/radicle`, record.image, '-e', SEED_SCRIPT], { input: JSON.stringify(owner), quiet: true, timeout: 120_000 });
}
