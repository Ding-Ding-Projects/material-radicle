// The Account page: create the owner account, sign in and out, change the password and decide
// whether reading needs a sign-in. In the desktop app it shows the selected connection instead.
import { moment } from '../motion/moment';
import { nothing, TemplateResult } from 'lit';
import { changePassword, hostStatus, register, setRequireSignInToRead, signIn, signOut, AuthResult, HostStatus } from '../auth';
import { apiBase, isDemo } from '../api';
import { bridgeCapabilities, resetBridgeCache } from '../bridge';
import { btn, toggle } from '../c';
import { DEMO_REFUSAL, desktopHosts, Hosts, LOCAL, Outcome, SavedHost } from '../hosts';
import { load, refresh } from '../load';
import { createGame, hostGameClient } from '../personal/ladder-ui';
import { t } from '../i18n';
import { toast } from '../ui';
import { card, pageHeader } from './parts';
import { signInForm, passwordForm, ownerForm } from './account-forms';
import { html, say } from '../words';
import { phone } from '../phone';

let problem = '';
let busy = false;
let game: ReturnType<typeof createGame> | null = null;

/** Runs a sign-in change, reports it and reloads everything that depends on it. */
async function apply(action: () => Promise<AuthResult | Outcome>, done: string, update: () => void): Promise<boolean> {
  if (busy) return false;
  busy = true;
  problem = '';
  update();
  const r = isDemo() ? { ok: false, error: DEMO_REFUSAL } : await action();
  busy = false;
  if (r.ok) {
    game?.stop();
    game = null;
    toast(done);
    resetBridgeCache();
    refresh();
  } else {
    problem = r.error ?? 'That did not work.';
  }
  update();
  return r.ok;
}

/** While the host makes this browser wait, a game can end the wait. It never signs anyone in. */
function waitGame(update: () => void): TemplateResult | typeof nothing {
  if (!/Too many attempts/.test(problem) && !game) return nothing;
  game ??= createGame(hostGameClient(apiBase()), update, () => { problem = ''; update(); });
  return card(game.view());
}

export function accountView(update: () => void): TemplateResult {
  const hosts = isDemo() ? undefined : desktopHosts();
  return html`${pageHeader(t('nav.account'), say('The sign-in of the host that runs your node actions.'))}
    ${problem ? html`<p class="account-problem" role="alert">${problem}</p>` : nothing}
    ${waitGame(update)}
    ${hosts ? desktopAccount(hosts, update) : webAccount(update)}`;
}

/** Desktop: the password is typed in a separate window owned by the app, never in this page. */
function desktopAccount(hosts: Hosts, update: () => void): TemplateResult {
  return load('auth:desktop', () => hosts.list(), (list) => {
    const host = list.hosts.find((h) => h.id === list.active);
    if (phone() && !host) return card(html`<h2 class="md-typescale-title-large">${say('No host yet')}</h2><p>${say('An account belongs to a host. Add yours first.')}</p><div class="row">${btn(t('nav.hosts'), () => { location.hash = '#/connect'; }, { icon: 'lan' })}</div>`);
    if (list.active === LOCAL || !host) return card(html`<h2 class="md-typescale-title-large">This computer</h2>
      <p>Actions run on this computer, which needs no account.</p>
      <p>To use another host and sign in to it, open <a href="#/connect">Hosts</a>.</p>`);
    return desktopHostCard(hosts, host, update);
  });
}

function desktopHostCard(hosts: Hosts, host: SavedHost, update: () => void): TemplateResult {
  return card(html`<h2 class="md-typescale-title-large">${host.name}</h2>
    <p><code>${host.url}</code></p>
    <p>${host.signedIn ? html`Signed in as <strong>${host.user}</strong>.` : say('Not signed in.')}</p>
    <div class="row">${host.signedIn
      ? html`${btn('Sign out', () => apply(() => hosts.signOut(host.id), 'Signed out', update), { kind: 'tonal', icon: 'logout', disabled: busy })}
        ${btn('Change password', () => apply(() => hosts.changePassword(host.id), 'Password changed', update), { kind: 'text', icon: 'password', disabled: busy })}`
      : btn('Sign in', () => apply(() => hosts.signIn(host.id), 'Signed in', update), { icon: 'login', disabled: busy })}</div>
    ${host.signedIn ? readToggle(Boolean(host.requireSignInToRead), (on) => apply(() => hosts.setRequireSignIn(host.id, on), 'Saved', update)) : nothing}`);
}

function readToggle(on: boolean, set: (v: boolean) => void): TemplateResult {
  return toggle(say('Require sign-in to read'), on, set, say('When on, repositories, issues and patches on this host are shown only after signing in. Peers still replicate them over Radicle as before.'));
}

/** What the sample account looks like while demo data is on. */
const SAMPLE: HostStatus = { hasOwner: true, signedIn: true, user: 'sample-owner', requireSignInToRead: false };

function webAccount(update: () => void): TemplateResult {
  return load('auth:status', async () => {
    if (isDemo()) return SAMPLE;
    await bridgeCapabilities();
    return hostStatus();
  }, (status) => {
    if (!status) return card(html`<h2 class="md-typescale-title-large">Nothing to sign in to</h2>
      <p>This page is not served by a Material Radicle host, so it has no account. Browsing still works.</p>
      <div class="row">${btn('Check again', () => refresh('auth:'), { kind: 'tonal', icon: 'refresh' })}</div>`);
    if (!status.hasOwner) return card(html`<h2 class="md-typescale-title-large">Create the owner account</h2>
      <p>This host has no owner yet. <strong>The first account registered owns it</strong>, so create yours before anyone else on the network does.</p>
      ${ownerForm(busy, (name, password) => apply(async () => { const done = await register(name, password); moment('account', say('Owner account created')); return done; }, 'Owner account created', update), (message) => { problem = message; update(); })}`);
    if (!status.signedIn) return card(html`<h2 class="md-typescale-title-large">Sign in</h2>
      ${signInForm(busy, (name, password) => apply(() => signIn(name, password), 'Signed in', update))}
      <p class="help">Forgot the password? Delete <code>owner.json</code> in the host data folder, then register again.</p>`);
    return html`${isDemo() ? html`<p class="help">Sample account shown because demo data is on.</p>` : nothing}
    ${card(html`<h2 class="md-typescale-title-large">Signed in</h2>
      <p>You are <strong>${status.user}</strong> on <code>${apiBase() || location.origin}</code>.</p>
      <div class="row">${btn('Sign out', () => apply(signOut, 'Signed out', update), { kind: 'tonal', icon: 'logout', disabled: busy })}</div>
      ${readToggle(status.requireSignInToRead, (on) => apply(() => setRequireSignInToRead(on), 'Saved', update))}`)}
    ${card(html`<h2 class="md-typescale-title-large">Change password</h2>
      <p class="help">Every other browser and app signed in to this host has to sign in again.</p>
      ${passwordForm(busy, (current, next) => apply(() => changePassword(current, next), 'Password changed', update), (message) => { problem = message; update(); })}`)}`;
  });
}
