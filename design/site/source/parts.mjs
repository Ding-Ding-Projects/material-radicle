// Shared pieces of every board: page shell, header, footer, icons and the features data.
import { readFileSync } from 'node:fs';

const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const icon = {
  arrow: I('<path d="M5 12h14M13 6l6 6-6 6"></path>'), back: I('<path d="M19 12H5M11 6l-6 6 6 6"></path>'), menu: I('<path d="M4 7h16M4 12h16M4 17h16"></path>'), close: I('<path d="M6 6l12 12M18 6L6 18"></path>'),
  search: I('<circle cx="11" cy="11" r="6.5"></circle><path d="M16 16l4.5 4.5"></path>'), copy: I('<rect x="9" y="9" width="11" height="11" rx="2.5"></rect><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15"></path>'),
  pause: I('<path d="M9 6v12M15 6v12"></path>'), play: I('<path d="M8 5.5v13l10-6.5z"></path>'), person: I('<circle cx="12" cy="4.8" r="1.8"></circle><path d="M4.5 9.2c5 1.2 10 1.2 15 0M12 10.2v4.3M12 14.5L8.8 21M12 14.5l3.2 6.5"></path>'), gear: I('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"></path><circle cx="16" cy="7" r="2.6"></circle><circle cx="8" cy="17" r="2.6"></circle>'),
  check: I('<path d="M5 12.5l4.5 4.5L19 7.5"></path>'), down: I('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"></path>'), regex: I('<path d="M15 4v8M11.6 6l6.8 4M18.4 6l-6.8 4"></path><circle cx="7" cy="18" r="1.4" fill="currentColor"></circle>'),
};
export const FONTS = 'https://fonts.googleapis.com/css2?family=Google+Sans+Flex:ROND,wght@0..100,400..700&amp;family=Google+Sans+Code:wght@400..600&amp;display=swap';
export const REPO = 'https://github.com/Ding-Ding-Projects/material-radicle';
export const DOCKER = 'docker run -d --name material-radicle -p 127.0.0.1:8080:8080 -p 8776:8776 -v radicle-home:/radicle ghcr.io/ding-ding-projects/material-radicle:latest';

export const features = readFileSync(new URL('../../../docs/FEATURES.md', import.meta.url), 'utf8').split('\n').filter((l) => /^\| `/.test(l)).map((l) => { const [, id, area, state, , name] = l.split('|').map((c) => c.trim()); return { id: id.replace(/`/g, ''), area, state, name: name.replace(/\b([Aa])n repository/g, '$1 repository').replace(/^\w/, (c) => c.toUpperCase()) }; });
export const areas = [...new Set(features.map((f) => f.area))];
export const done = features.filter((f) => f.state === 'done').length;

const NAV = [['Guide', 'How it works'], ['Docs', 'Docs'], ['Features', 'Features'], ['Host', 'Host it yourself'], ['Download', 'Download']];
export function header(current) {
  const links = NAV.map(([f, label]) => `<a href="${f}.dc.html"${f === current ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  return `<header class="top"><div class="wrap">
<a class="logo" href="Main.dc.html"><img src="./icon.svg" alt="" width="34" height="34">Material Radicle</a>
<nav aria-label="Main">${links}</nav>
<button class="icon tool" type="button" aria-label="Search everything">${icon.search}</button>
<button class="icon tool" type="button" aria-label="Accessibility tools">${icon.person}</button>
<a class="icon gear" href="Settings.dc.html" aria-label="Settings">${icon.gear}</a>
<a class="btn fill slim" href="https://ding-ding-projects.github.io/material-radicle/app/">Try the app</a>
<button class="icon menu" type="button" aria-label="{{menuLabel}}" aria-expanded="{{menuOpen}}" onClick="{{toggleMenu}}"><sc-if value="{{menuOpen}}" hint-placeholder-val="{{ false }}">${icon.close}</sc-if><sc-if value="{{menuShut}}" hint-placeholder-val="{{ true }}">${icon.menu}</sc-if></button>
</div><sc-if value="{{menuOpen}}" hint-placeholder-val="{{ false }}"><nav class="sheet" aria-label="Menu">${links}<a class="btn fill" href="https://ding-ding-projects.github.io/material-radicle/app/">Try the app</a></nav></sc-if></header>`;
}

export const footer = `<footer class="foot"><div class="wrap">
<div style="display: grid; gap: 14px; align-content: start"><a class="logo" href="Main.dc.html"><img src="./icon.svg" alt="" width="34" height="34">Material Radicle</a>
<p class="small muted" style="max-width: 38ch">An independent client for Radicle. It is not made by the Radicle team. MIT licence with additional terms.</p></div>
<div class="cols">
<div><h3>Use it</h3><ul><li><a href="Download.dc.html">Download</a></li><li><a href="Host.dc.html">Host it yourself</a></li><li><a href="Features.dc.html">Features</a></li></ul></div>
<div><h3>Learn</h3><ul><li><a href="Guide.dc.html">How a patch travels</a></li><li><a href="Docs.dc.html">Documentation</a></li><li><a href="Canvas.dc.html">Design canvas</a></li></ul></div>
<div><h3>Project</h3><ul><li><a href="${REPO}">Source on GitHub</a></li><li><a href="${REPO}/releases">Releases</a></li><li><a href="Settings.dc.html">Site settings</a></li></ul></div>
</div></div></footer>`;

/** One whole board. `state`, `vals` and `methods` are source text added to the shared class. */
export function board({ title, current, body, w, h, dark = false, state = '', vals = '', methods = '', mount = '' }) {
  const props = { accent: { editor: 'color', default: '#0b57d0', options: ['#0b57d0', '#0b6e63', '#4b45c6', '#b0460a'], section: 'Look' }, motion: { editor: 'boolean', default: true, section: 'Look' }, dark: { editor: 'boolean', default: dark, section: 'Look' }, $preview: { width: w, height: h } };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="./site.css">
<link rel="stylesheet" href="./material.css">
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="${FONTS}">
<style>
body{margin:0}
</style>
</helmet>
<div class="{{rootClass}}" style="--accent: {{accent}}">
${header(current)}
${body.trim()}
${footer}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='${JSON.stringify(props)}'>
class Component extends DCLogic {
state = { menu: false, reduced: false${state ? `, ${state}` : ''} };
componentDidMount() {
this.quiet = matchMedia('(prefers-reduced-motion: reduce)');
this.onQuiet = () => this.setState({ reduced: this.quiet.matches });
this.quiet.addEventListener('change', this.onQuiet);
this.onQuiet();
${mount}
}
componentWillUnmount() { this.quiet.removeEventListener('change', this.onQuiet); }
${methods}
renderVals() {
const s = this.state, p = this.props;
const moving = (p.motion ?? true) && !s.reduced;
return {
accent: p.accent ?? '#0b57d0',
rootClass: 'mr' + ((p.dark ?? ${dark}) ? ' dark' : '') + (moving ? '' : ' still'),
menuOpen: s.menu, menuShut: !s.menu, menuLabel: s.menu ? 'Close the menu' : 'Open the menu',
toggleMenu: () => this.setState({ menu: !this.state.menu }),
${vals}
};
}
}
</script>
</body>
</html>
`;
}
