// The one search box of the site: plain words by default, or a regular expression with a small
// builder beside it. Each page owns its own query, mode and case switch.
import { icon } from './parts.mjs';

const PIECES = [['^', 'starts with'], ['$', 'ends with'], ['.*', 'anything'], ['|', 'or'], ['\\b', 'word edge'], ['\\w+', 'a word'], ['\\d+', 'a number'], ['[abc]', 'one of these'], ['?', 'optional']];
export const searchState = "q: '', rx: false, cs: false";
export const searchBox = (label, placeholder) => `<div class="{{findClass}}" role="search">
<div class="bar">${icon.search}<label class="sr" for="find">${label}</label><input id="find" type="text" autocomplete="off" spellcheck="false" maxlength="120" placeholder="${placeholder}" value="{{q}}" onChange="{{onQuery}}">
<sc-if value="{{hasQuery}}" hint-placeholder-val="{{ false }}"><button class="icon" type="button" aria-label="Clear the search" onClick="{{clearQuery}}">${icon.close}</button></sc-if>
<button class="chip" type="button" aria-pressed="{{rx}}" onClick="{{toggleRx}}">${icon.regex}Regex</button></div>
<sc-if value="{{rx}}" hint-placeholder-val="{{ false }}"><div class="builder"><div class="chips">${PIECES.map(([p, n], i) => `<button class="chip" type="button" onClick="{{piece${i}}}"><code>${p}</code>${n}</button>`).join('')}</div>
<div class="chips"><button class="chip" type="button" aria-pressed="{{cs}}" onClick="{{toggleCs}}">Match capitals</button></div></div></sc-if>
<p class="{{statusClass}}" role="status">{{status}}</p></div>`;
export const searchMethods = String.raw`
finder() {
const q = this.state.q.trim();
if (!q) return { test: () => true };
if (!this.state.rx) { const words = q.toLowerCase().split(/\s+/); return { test: (t) => words.every((w) => t.toLowerCase().includes(w)) }; }
try { const r = new RegExp(q, this.state.cs ? 'u' : 'iu'); return { test: (t) => r.test(t) }; }
catch { return { bad: true, test: () => true }; }
}`;
/** `found` is an expression for the number of results, `noun` what they are. */
export const searchVals = (found, noun, idle) => `q: s.q, rx: s.rx, cs: s.cs, hasQuery: !!s.q, findClass: 'find' + (s.rx ? ' rx' : ''),
onQuery: (e) => this.setState({ q: e.target.value }), clearQuery: () => this.setState({ q: '' }), toggleRx: () => this.setState({ rx: !this.state.rx }), toggleCs: () => this.setState({ cs: !this.state.cs }),
${PIECES.map(([p], i) => `piece${i}: () => this.setState({ q: (this.state.q + ${JSON.stringify(p)}).slice(0, 120) }),`).join('\n')}
statusClass: 'status' + (find.bad ? ' bad' : ''),
status: find.bad ? 'This pattern is not finished yet, so everything is shown.' : s.q.trim() ? ((n) => n === 0 ? 'Nothing matches. Try fewer words.' : n + (n === 1 ? ' ${noun} matches.' : ' ${noun}s match.'))(${found}) : ${JSON.stringify(idle)},`;
