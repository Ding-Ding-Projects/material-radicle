// The AWS sign-in panel both AWS targets share: pick a sign-in, sign in through the browser, check
// which account answers and confirm it. No key or password is ever typed into this app.
import { html, render, nothing } from 'lit';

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
      if (values().profile === profile) state.error = plain(error);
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

  const certificatePicker = () => html`
    <div class="aws-block">
      <div class="row"><md-outlined-button type="button" ?disabled=${state.finding || !values().account} @click=${findCertificates}>${api.t(L('Find certificates in this region', '搵呢個區域嘅憑證'))}</md-outlined-button></div>
      ${state.certs?.length === 0 ? html`<p class="muted" role="status">${api.t(L('No issued certificate here. Request one in AWS Certificate Manager, or leave this empty for plain HTTP.', '呢度冇已簽發嘅憑證。可以喺 AWS Certificate Manager 申請，或者留空用明文 HTTP。'))}</p>` : nothing}
      ${state.certs?.length ? html`<mr-select block label=${api.t(L('Certificate', '憑證'))}
        .options=${[{ value: '', label: api.t(L('None (plain HTTP)', '唔用（明文 HTTP）')) }, ...state.certs.map((c) => ({ value: c.arn, label: c.domain, hint: c.arn }))]}
        .value=${String(values().certificate ?? '')} @change=${(e) => api.setValue('certificate', e.target.value)}></mr-select>` : nothing}
    </div>`;

  const identityCard = () => {
    const confirmed = values().account === state.identity.account;
    return html`<section class="card aws-identity" role="status">
      <h2>${api.t(L('Signed in as', '而家登入嘅係'))}</h2>
      <dl>
        <dt>${api.t(L('Account', '帳戶'))}</dt><dd>${state.identity.account}</dd>
        <dt>${api.t(L('Identity', '身分'))}</dt><dd>${state.identity.arn}</dd>
        <dt>${api.t(L('Region', '區域'))}</dt><dd>${state.identity.region}</dd>
      </dl>
      <div class="row">
        ${confirmed
          ? html`<span class="chip ok"><md-icon aria-hidden="true">check_circle</md-icon>${api.t(L('Using this account', '用緊呢個帳戶'))}</span>`
          : html`<md-filled-button type="button" @click=${() => { api.setValue('account', state.identity.account); draw(); }}>${api.t(L('Use this account', '用呢個帳戶'))}</md-filled-button>`}
        <md-text-button type="button" @click=${signOut}>${api.t(L('Sign out', '登出'))}</md-text-button>
      </div>
    </section>`;
  };

  const draw = () => {
    if (gone()) return;
    const { profile } = values();
    const typed = state.newName.trim();
    render(html`
      <fieldset class="programs">
        <legend>${api.t(L('AWS sign-in', 'AWS 登入'))}</legend>
        ${state.profiles === null ? html`<p role="status">${api.t(L('Reading your AWS sign-ins…', '讀緊你嘅 AWS 登入設定…'))}</p>` : state.profiles.map((p) => html`
          <label class="program">
            <input type="radio" name="aws-profile" .checked=${p.name === profile} ?disabled=${state.waiting} @change=${() => choose(p.name)}>
            <span><span class="head"><strong>${p.name}</strong></span><span class="muted">${api.t(KINDS[p.kind])}</span></span>
          </label>`)}
      </fieldset>
      ${state.profiles && !state.waiting ? html`<details class="aws-new" ?open=${state.profiles.length === 0}>
        <summary>${api.t(L('Sign in with a new name', '用新名稱登入'))}</summary>
        <div class="pick">
          <md-outlined-text-field label=${api.t(L('Sign-in name', '登入名稱'))} .value=${state.newName} @input=${(e) => { state.newName = e.target.value; draw(); }}></md-outlined-text-field>
          <md-outlined-button type="button" ?disabled=${!NAME.test(typed)} @click=${() => signIn(typed)}>${api.t(L('Sign in with the browser', '用瀏覽器登入'))}</md-outlined-button>
        </div>
        <p class="muted">${api.t(L('For IAM Identity Center, run "aws configure sso" once, then open this screen again.', '用 IAM Identity Center 嘅話，先行一次「aws configure sso」，再開返呢版。'))}</p>
      </details>` : nothing}
      ${state.waiting ? html`<section class="card" role="status">
        <p>${api.t(L('Waiting for you to finish signing in in the browser. Passwords go only into the browser.', '等緊你喺瀏覽器完成登入。密碼只喺瀏覽器輸入。'))}</p>
        <md-linear-progress indeterminate aria-label=${api.t(L('Waiting', '等緊'))}></md-linear-progress>
        ${state.lines.length ? html`<pre tabindex="0">${state.lines.join('\n')}</pre>` : nothing}
        <div class="row"><md-outlined-button type="button" @click=${cancel}>${api.t(L('Cancel sign-in', '取消登入'))}</md-outlined-button></div>
      </section>` : nothing}
      ${state.checking ? html`<p role="status">${api.t(L('Asking AWS who you are…', '問緊 AWS 你係邊個…'))}</p><md-linear-progress indeterminate aria-label=${api.t(L('Checking', '檢查緊'))}></md-linear-progress>` : nothing}
      ${state.note ? html`<p role="status">${state.note}</p>` : nothing}
      ${state.error ? html`<section class="card error" role="alert"><p>${state.error}</p></section>` : nothing}
      ${profile && !state.waiting && !state.checking ? html`<div class="row aws-actions">
        ${state.identity ? nothing : html`<md-outlined-button type="button" @click=${check}>${api.t(L('Check sign-in', '檢查登入'))}</md-outlined-button>`}
        ${!state.identity && kindOf(profile) !== 'keys' ? html`<md-filled-button type="button" @click=${() => signIn(profile)}>${api.t(L('Sign in with the browser', '用瀏覽器登入'))}</md-filled-button>` : nothing}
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
