// The one search box of the site: plain words by default, or a regular expression with flags and a
// small builder beside it. search.js gives it life.
import { icon, t, esc } from './html.mjs';

const PIECES = [['^', 'starts with'], ['$', 'ends with'], ['.*', 'anything'], ['|', 'or'], ['\\b', 'word edge'], ['\\w+', 'a word'], ['\\d+', 'a number'], ['[abc]', 'one of these'], ['[^abc]', 'none of these'], ['(...)', 'group'], ['?', 'optional'], ['\\.', 'a real dot']];
const FLAGS = [['i', 'Ignore capitals', true], ['m', 'Lines start and end', false], ['s', 'Dot matches new lines', false]];

export const searchBox = (label, placeholder) => `<div class="find" data-search>
<div class="bar" role="search">${icon.search}<label class="sr" for="find">${label}</label><input id="find" type="search" autocomplete="off" spellcheck="false" maxlength="200" placeholder="${esc(placeholder)}">
<button class="chip" type="button" data-regex aria-pressed="false" aria-controls="builder">${icon.regex}Regex</button></div>
<div class="builder" id="builder" hidden>
<div class="chips" role="group" aria-label="Insert a piece">${PIECES.map(([p, n]) => `<button class="chip" type="button" data-piece="${esc(p)}"><code>${esc(p)}</code>${n}</button>`).join('')}</div>
<div class="flags">${FLAGS.map(([f, n, on]) => `<label><input type="checkbox" data-flag="${f}"${on ? ' checked' : ''}> ${n} <code>${f}</code></label>`).join('')}</div></div>
<p class="status" role="status">${t('Plain words. Turn on Regex for a pattern.', '打普通字就得。想用 pattern 就開 Regex。')}</p></div>`;
