// Who this computer is on the network.
import { nothing } from 'lit';
import { btn, textField } from '../../c';
import { canAct } from '../../bridge';
import { pageHeader } from '../parts';
import { t } from '../../i18n';
import { go } from '../../router';
import { parseSelf, SelfInfo } from '../../parse/self';
import { act, copyValue, hostData, panel, redraw, whyNoHost } from './shared';
import { showSection } from './nodes';
import { html, say } from '../../words';
import { hub } from '../github/l';
import { ownProfile } from '../github/profile';

const create = { alias: '', pass: '' };

async function createIdentity() {
  const passphrase = create.pass;
  create.pass = ''; // never kept after it is sent
  if (await act({ op: 'auth', alias: create.alias, passphrase }, 'Identity created', 'self')) create.alias = '';
  redraw();
}

function fact(name: string, value: string, label: string, purpose: string) {
  return value ? html`<dt>${name}</dt><dd>${copyValue(value, label)}<span class="help">${purpose}</span></dd>` : nothing;
}

function view(info: SelfInfo | null) {
  if (!info) return html`<p>The identity could not be read from the text rad printed. It is shown below.</p>`;
  return html`
    ${panel('You', '', html`<dl class="facts people-facts">
      ${fact(say('Alias'), info.alias, 'alias', say('The name other people see beside what you publish. It is not unique.'))}
      ${fact(say('DID'), info.did, say('DID'), say('Your identity as a person. Give it to someone who wants to add you as a delegate of a repository.'))}
      ${fact(say('Node ID'), info.nid, say('node id'), say('The same key without the did:key: prefix. Peers use it to connect to you and to follow you.'))}
    </dl>`)}
    ${panel('SSH key', say('Git signs what you publish with this key, through your SSH agent.'), html`<dl class="facts people-facts">
      ${info.ssh ? html`<dt>SSH agent</dt><dd>${info.ssh}<span class="help">Whether an SSH agent holding the key is reachable.</span></dd>` : nothing}
      ${fact('Fingerprint', info.keyHash, 'key fingerprint', 'A short check of the key, for comparing by eye.')}
      ${fact('Public key', info.keyFull, 'public key', 'The public half in OpenSSH form. Safe to share; the private half never leaves this computer.')}
    </dl>`)}
    ${info.home ? panel('Where it is kept', '', html`<dl class="facts people-facts">
      ${fact('Radicle home', info.home, 'folder path', 'Everything below lives here. Back up the keys folder: a lost key cannot be recovered.')}
      ${fact('Configuration', info.config, 'file path', say('Settings, also editable on the Nodes page.'))}
      ${fact('Storage', info.storage, 'folder path', say('The repositories your node holds.'))}
      ${fact('Keys', info.keys, 'folder path', 'Your private and public key.')}
      ${fact(say('Node'), info.nodeDir, 'folder path', say('The node database, log and control socket.'))}
    </dl>`) : nothing}`;
}

export function identityView(update: () => void) {
  if (hub()) return ownProfile(account(), update);
  return html`${pageHeader(t('nav.identity'), say('Your Radicle identity: your DID, your node id and the alias other people see.'))}
    ${account()}`;
}

function account() {
  return html`<div class="page-grid identity-grid">${canAct()
      ? hostData('self', { op: 'self' }, (out) => view(parseSelf(out)))
      : panel('Your identity', say('Your identity lives on the machine that runs your node.'), html`${hostData('self', { op: 'self' }, () => html``)}<div class="row">${btn(say('Connect to a host'), () => { location.hash = '#/connect'; }, { kind: 'tonal', icon: 'lan' })}${btn(say('Open Accounts'), () => { location.hash = '#/accounts'; }, { kind: 'text', icon: 'switch_account' })}</div>`)}
    ${panel(say('Create an identity'), say('Only for a computer with no Radicle identity yet. The passphrase locks your key; leave it empty for none. It goes straight to rad and is not kept by the app.'), html`
      <form class="row" @submit=${(e: Event) => { e.preventDefault(); void createIdentity(); }}>
        ${textField(say('Alias'), create.alias, (v) => (create.alias = v.trim()), { placeholder: 'my-name' })}
        ${textField('Passphrase (optional)', create.pass, (v) => (create.pass = v), { type: 'password' })}
        ${btn(say('Create identity'), () => createIdentity(), { important: true, icon: 'key', disabled: !canAct() })}</form>${whyNoHost()}`)}
    ${panel(say('Who you follow and what you seed'), say('Following, blocking and seeding are on the Nodes page.'), html`<div class="row">${btn('Open policies', () => { showSection('policies'); go('nodes'); }, { kind: 'tonal', icon: 'policy' })}</div>`)}</div>`;
}
