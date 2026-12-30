// The AWS sign-in panel both AWS targets share: pick a sign-in, sign in through the browser, check
// which account answers and confirm it. No key or password is ever typed into this app.
import { html, render, nothing } from 'lit';
import { badge, button, facts, radio, select } from './common.mjs';

const L = (en, zh) => ({ en, 'zh-HK': zh });
const KINDS = {
  sso: L('IAM Identity Center sign-in (in the browser)', 'IAM Identity Center 登入（喺瀏覽器）'),
  login: L('Sign-in with your AWS console account (in the browser)', '用 AWS 主控台帳戶登入（喺瀏覽器）'),
  keys: L('Saved keys or a role from your AWS setup', '你 AWS 設定入面儲存咗嘅金鑰或角色'),
};
const NAME = /^[A-Za-z0-9_][A-Za-z0-9_.@+-]{0,63}$/;
const plain = (error) => String(error?.message ?? error).replace(/^Error invoking remote method '[^']+': (\w*Error: )?/, '');

export function mountAwsAccount(element, api, { certificates = false } = {}) {
  const state = { profiles: null, identity: null, checking: false, waiting: false, lines: [], error: '', note: '', newName: 'material-radicle', certs: null, finding: false };
  const values = () => api.values();
  let seen = `${values().profile ?? ''}|${values().region ?? ''}`;
  let shown = '';
  const gone = () => !element.isConnected;
  const kindOf = (name) => state.profiles?.find((p) => p.name === name)?.kind ?? 'login';

  const load = async () => {
    try { state.profiles = (await api.call('profiles', {})).profiles; } catch (error) { state.profiles = []; state.error = plain(error); }
    draw();
  };

  // Changing the sign-in or the region takes back the confirmation.
  const forget = () => {
    state.identity = null;
    state.error = '';
    state.note = '';
    state.certs = null;
  };

  const check = async () => {
    const { profile, region } = values();
    if (!profile) return;
    forget();
    state.checking = true;
    draw();
    try {
      const found = await api.call('whoami', { profile, region });
      if (values().profile === profile) state.identity = found;
    } catch (error) {
      // The command's own exit code says nothing to a person; a missing sign-in is by far the usual cause.
      if (values().profile === profile) state.error = /failed with exit code/.test(plain(error))
        ? api.t(L('Not signed in, or the sign-in has expired. Sign in, then check again.', '未登入，或者登入已經過期。登入之後再檢查。'))
        : plain(error);
    }
    state.checking = false;
    draw();
  };

  const choose = (name) => {
    api.setValue('profile', name);
    api.setValue('account', '');
    check();
  };

  const poll = async () => {
    while (state.waiting && !gone()) {
      await new Promise((done) => setTimeout(done, 700));
      const status = await api.call('signInStatus', {}).catch((error) => ({ running: false, ok: false, error: plain(error) }));
      state.lines = status.lines ?? [];
      if (!status.running) {
        state.waiting = false;
        if (status.ok) { await load(); await check(); return; }
        state.error = typeof status.error === 'object' ? api.t(status.error) : status.error ?? '';
      }
      draw();
    }
  };

  const signIn = async (name) => {
    forget();
    api.setValue('profile', name);
    api.setValue('account', '');
    try {
      await api.call('signIn', { profile: name, region: values().region });
      state.waiting = true;
      state.lines = [];
      draw();
      poll();
    } catch (error) {
      state.error = plain(error);
      draw();
    }
  };

  const cancel = async () => {
    state.waiting = false;
    await api.call('cancelSignIn', {}).catch(() => {});
    state.error = api.t(L('Sign-in cancelled. Nothing was created.', '已取消登入，冇建立任何嘢。'));
    draw();
  };

  const signOut = async () => {
    try {
      const done = await api.call('signOut', { profile: values().profile });
      forget();
      state.note = api.t(done.message);
      api.setValue('account', '');
    } catch (error) {
      state.error = plain(error);
    }
    draw();
  };

  const findCertificates = async () => {
    state.finding = true;
    draw();
    try {
      state.certs = (await api.call('certificates', { profile: values().profile, region: values().region })).certificates;
    } catch (error) {
      state.error = plain(error);
    }
    state.finding = false;
    draw();
  };

  const word = (en, zh) => api.t(L(en, zh));
  const busy = (label) => html`<p role="status">${label}</p><div class="progress busy" role="progressbar" aria-label=${label}><i></i></div>`;

  const certificatePicker = () => html`
    <section class="aws-block">
      <div class="row">${button(word('Find certificates in this region', '搵呢個區域嘅憑證'), { kind: 'outlined', off: state.finding ? ['Looking for certificates now.', '而家搵緊憑證。'] : !values().account && ['Choose an AWS account first. Then this looks in it.', '先揀 AWS 帳戶，之後先喺入面搵。'], on: findCertificates })}</div>
      ${state.certs?.length === 0 ? html`<p class="muted" role="status">${word('No issued certificate here. Request one in AWS Certificate Manager, or leave this empty for plain HTTP.', '呢度冇已簽發嘅憑證。可以喺 AWS Certificate Manager 申請，或者留空用明文 HTTP。')}</p>` : nothing}
      ${state.certs?.length ? html`<div class="field">${select(word('Certificate', '憑證'),
        [['', word('None (plain HTTP)', '唔用（明文 HTTP）')], ...state.certs.map((c) => [c.arn, c.domain])],
        values().certificate ?? '', (v) => api.setValue('certificate', v))}</div>` : nothing}
    </section>`;

  const identityCard = () => {
    const confirmed = values().account === state.identity.account;
    return html`<section class="aws-block" role="status">
      <div class="row"><h2 class="grow">${word('Signed in as', '而家登入嘅係')}</h2>${button(word('Check again', '再檢查'), { kind: 'text', icon: 'refresh', on: check })}</div>
      <p class="muted">${word('Is this the account that should pay for the server? If not, choose another sign-in.', '伺服器係咪由呢個帳戶付款？唔係就揀另一個登入。')}</p>
      <div class="box card">${facts([
        [word('Account', '帳戶'), html`<strong>${state.identity.account}</strong>`],
        [word('Identity', '身分'), html`<code>${state.identity.arn}</code>`],
        [word('Region', '區域'), state.identity.region],
      ])}</div>
      <div class="row">
        ${confirmed
          ? badge(word('Using this account', '用緊呢個帳戶'), 'ok', 'check_circle')
          : button(word('Use this account', '用呢個帳戶'), { kind: 'tonal', icon: 'check', on: () => { api.setValue('account', state.identity.account); draw(); } })}
        ${button(word('Sign out', '登出'), { kind: 'text', on: signOut })}
      </div>
    </section>`;
  };

  const draw = () => {
    if (gone()) return;
    const { profile } = values();
    const typed = state.newName.trim();
    render(html`
      <fieldset class="group">
        <legend>${word('AWS sign-in', 'AWS 登入')}</legend>
        ${state.profiles === null ? busy(word('Reading your AWS sign-ins…', '讀緊你嘅 AWS 登入設定…')) : state.profiles.map((p) =>
          radio({ name: 'aws-profile', title: p.name, detail: api.t(KINDS[p.kind]), checked: p.name === profile, off: state.waiting && ['Waiting for the sign-in in the browser. Finish it there, or cancel it here.', '等緊瀏覽器登入。喺嗰度完成，或者喺度取消。'], pick: () => choose(p.name) }))}
      </fieldset>
      ${state.profiles && !state.waiting ? html`<details class="why aws-new" ?open=${state.profiles.length === 0}>
        <summary>${word('Sign in with a new name', '用新名稱登入')}</summary>
        <div class="field"><label for="aws-new-name">${word('Sign-in name', '登入名稱')}</label>
          <div class="row nowrap"><input id="aws-new-name" spellcheck="false" autocomplete="off" .value=${state.newName} @input=${(e) => { state.newName = e.target.value; draw(); }}
            @keydown=${(e) => { if (e.key !== 'Enter') return; e.preventDefault(); e.stopPropagation(); if (NAME.test(state.newName.trim())) signIn(state.newName.trim()); }}>
          ${button(word('Sign in with the browser', '用瀏覽器登入'), { kind: 'outlined', off: !NAME.test(typed) && ['Type a profile name first: letters, digits, dot, dash or underscore.', '先打設定檔名：字母、數字、點、橫線或者底線。'], on: () => signIn(typed) })}</div></div>
        <p class="muted">${word('For IAM Identity Center, run "aws configure sso" once, then open this screen again.', '用 IAM Identity Center 嘅話，先行一次「aws configure sso」，再開返呢版。')}</p>
      </details>` : nothing}
      ${state.waiting ? html`<section class="box card aws-block" role="status">
        ${busy(word('Waiting for you to finish signing in in the browser. Passwords go only into the browser.', '等緊你喺瀏覽器完成登入。密碼只喺瀏覽器輸入。'))}
        ${state.lines.length ? html`<pre tabindex="0">${state.lines.join('\n')}</pre>` : nothing}
        <div class="row">${button(word('Cancel sign-in', '取消登入'), { kind: 'outlined', on: cancel })}</div>
      </section>` : nothing}
      ${state.checking ? busy(word('Asking AWS who you are…', '問緊 AWS 你係邊個…')) : nothing}
      ${state.note ? html`<p role="status">${state.note}</p>` : nothing}
      ${state.error ? html`<div class="note bad" role="alert"><span class="grow">${state.error}</span></div>` : nothing}
      ${profile && !state.identity && !state.waiting && !state.checking ? html`<div class="row">
        ${button(word('Check sign-in', '檢查登入'), { kind: 'outlined', on: check })}
        ${kindOf(profile) !== 'keys' ? button(word('Sign in with the browser', '用瀏覽器登入'), { kind: 'tonal', icon: 'open_in_new', on: () => signIn(profile) }) : nothing}
      </div>` : nothing}
      ${state.identity && !state.waiting ? identityCard() : nothing}
      ${certificates && values().access === 'public' ? certificatePicker() : nothing}`, element);
  };

  const update = () => {
    const { profile = '', region = '', account = '', access = '', certificate = '' } = values();
    const key = `${profile}|${region}`;
    if (key !== seen) {
      const sameProfile = seen.split('|')[0] === profile;
      seen = key;
      if (sameProfile && state.identity) { forget(); if (account) api.setValue('account', ''); check(); }
    }
    const next = `${key}|${account}|${access}|${certificate}|${document.documentElement.lang}`;
    if (next !== shown) { shown = next; draw(); }
  };

  draw();
  load().then(() => { if (values().profile && !state.identity) check(); });
  return update;
}
