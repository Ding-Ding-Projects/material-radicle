import { pageHeader, card } from './parts';
import { t } from '../i18n';
import { formatTime } from '../ui';
import { history } from '../history';
import { CHANGELOG } from '../changelog';
import { html } from '../words';
import { quickAddress } from './quick';
import { nothing } from 'lit';
import { questions } from './copies/view';

export function helpView(update: () => void = () => {}, part = '') {
  return html`${pageHeader(t('nav.help'), 'How to use the app and Radicle. Works offline.')}
  <div class="page-copies">${part === 'copies' ? questions(update) : nothing}</div>
  <div class="grid">
    ${card(html`<h2 class="md-typescale-title-large">What is Radicle?</h2><p>Radicle is a peer-to-peer way to share Git repositories. There is no central server: nodes copy (seed) repositories from each other. Issues, patches and reviews are stored inside the repository as signed Git objects, so they travel with the code.</p>`)}
    ${card(html`<h2 class="md-typescale-title-large">Where the data comes from</h2><p>This app reads from a radicle-httpd service. That can be your own node, a public seed node, or the one the Docker host runs. Set it here, or in Settings, Connection.</p>${quickAddress()}`)}
    ${card(html`<h2 class="md-typescale-title-large">Keyboard</h2><dl class="faq"><dt><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd></dt><dd>Search everything: pages, settings, repositories and actions.</dd><dt><kbd>Ctrl</kbd>+<kbd>W</kbd></dt><dd>Close the current tab. A browser may keep this shortcut for itself; the tab menu does the same.</dd><dt><kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>T</kbd></dt><dd>Reopen the last closed tab.</dd><dt>On a tab: arrow keys</dt><dd>Move between tabs. With <kbd>Alt</kbd>+<kbd>Shift</kbd> the tab moves. <kbd>Delete</kbd> closes it.</dd><dt>Right click</dt><dd>Actions for whatever is under the pointer.</dd></dl>`)}
    ${card(html`<h2 class="md-typescale-title-large">Frequently asked questions</h2><dl class="faq">
      <dt>Can I write issues and comments here?</dt><dd>Yes, in the desktop app and the Docker host, which have a Radicle identity. In a browser pointed at a public seed you can read only.</dd>
      <dt>Is my data sent anywhere?</dt><dd>Only to the Radicle node you connect to. Settings, history and personal wording stay on this device.</dd>
      <dt>What is the plain look?</dt><dd>A setting that swaps the Material 3 design for your system's stock controls. Everything still works; it uses less memory.</dd></dl>`)}
  </div>
  ${part === 'copies' ? nothing : questions(update)}`;
}

export function changelogView() {
  return html`${pageHeader(t('nav.changelog'), 'What changed in each version.')}${CHANGELOG.map((c) => card(html`<h2 class="md-typescale-title-large">${c.version} <span class="muted">${c.date}</span></h2><ul data-user-text>${c.items.map((i) => html`<li>${i}</li>`)}</ul>`))}`;
}

export function historyView(update: () => void) {
  const list = history.all();
  return html`${pageHeader(t('nav.history'), 'Every change you made in this app, newest first. Stored only on this device.')}
    ${card(list.length ? html`<ol class="history">${list.slice(0, 300).map((h) => html`<li data-user-text><time datetime=${new Date(h.at).toISOString()}>${formatTime(h.at, { seconds: true })}</time> <strong>${h.kind}</strong> ${h.detail}</li>`)}</ol>` : html`<p>No changes yet.</p>`)}`;
}
