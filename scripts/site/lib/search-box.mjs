// The one search box of the site: plain words by default, or a regular expression with flags and a
// small builder beside it. search.js gives it life.
import { icon, t, esc } from './html.mjs';

const PIECES = [['^', 'starts with', '開頭係'], ['$', 'ends with', '結尾係'], ['.*', 'anything', '乜都得'], ['|', 'or', '或者'], ['\\b', 'word edge', '字邊'], ['\\w+', 'a word', '一個字'], ['\\d+', 'a number', '一個數'], ['[abc]', 'one of these', '其中一個'], ['[^abc]', 'none of these', '呢啲都唔好'], ['(...)', 'group', '分組'], ['?', 'optional', '有冇都得'], ['\\.', 'a real dot', '真係一點']];
const FLAGS = [['i', 'Ignore capitals', '唔分大細楷', true], ['m', 'Lines start and end', '逐行計頭尾', false], ['s', 'Dot matches new lines', '點都中換行', false]];

export const searchBox = (label, placeholder, yueLabel = label, yuePlaceholder = placeholder) => `<div class="find" data-search>
<div class="bar" role="search">${icon.search}<label class="sr" for="find">${t(label, yueLabel)}</label><input id="find" type="search" autocomplete="off" spellcheck="false" maxlength="200" placeholder="${esc(placeholder)}" data-yue-placeholder="${esc(yuePlaceholder)}">
<button class="chip" type="button" data-regex aria-pressed="false" aria-controls="builder">${icon.regex}Regex</button></div>
<div class="builder" id="builder" hidden>
<div class="chips" role="group" aria-label="Insert a piece 插入一截">${PIECES.map(([p, n, yue]) => `<button class="chip" type="button" data-piece="${esc(p)}"><code>${esc(p)}</code>${t(n, yue)}</button>`).join('')}</div>
<div class="flags">${FLAGS.map(([f, n, yue, on]) => `<label><input type="checkbox" data-flag="${f}"${on ? ' checked' : ''}> ${t(n, yue)} <code>${f}</code></label>`).join('')}</div></div>
<p class="status" role="status">${t('Plain words. Turn on Regex for a pattern.', '打普通字就得。想用 pattern 就開 Regex。')}</p></div>`;
