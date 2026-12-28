// The API client and local models at 360 px, for the screens a phone is used for most.
import { badge, bar, boardOnly, btn, chip, code, dot, ic, iconBtn, iff, li, list, mut, note, panel, row, v } from '../lib.mjs';
import { API_CSS, codeView, done, hv, pick, pickVals, spin, status, verb } from '../api-parts.mjs';

const top = (title, sub, back, end = '') => `<header style="display:flex;align-items:center;gap:4px;min-height:60px;padding:0 8px 0 4px;background:${v('surface-container')}"><a href="${back}.dc.html" aria-label="Back" style="width:48px;height:48px;display:grid;place-items:center;color:inherit;flex:none">${ic('arrow_back', 22)}</a><div style="flex:1;min-width:0"><h1 style="margin:0;font-size:18px;line-height:22px;font-weight:600">${title}</h1><span style="font-size:13px;color:${v('on-surface-variant')}">${sub}</span></div>${end}</header>`;
const menu = (l) => iconBtn('more_vert', l, { size: 48 });
const phone = (o) => ({ w: 360, h: 780, phone: true, page: 'phone', ...o, css: `${API_CSS}${o.css ?? ''}` });

export default [
  phone({
    name: 'Phone-Api-Request', title: 'Send a request on a phone',
    note: { shows: 'The request and its answer on one small screen. The address stays readable and Send stays at the bottom, near the thumb.', try: 'Press Send. Switch between the parts of the request.', unbuilt: 'All of it. The collection list opens from Back.' },
    state: "{ part: 'params', st: 'ok' }",
    body: `${top('List repositories', 'Example, read only', 'Api-Start', menu('More for this request'))}<main style="flex:1;min-height:0;overflow:auto;padding:12px;display:grid;grid-template-columns:minmax(0,1fr);align-content:start;gap:12px">
<div style="display:flex;gap:10px;align-items:flex-start;padding:12px;border:1px solid ${v('outline')};border-radius:12px;background:${v('surface')};font-family:'Google Sans Code',monospace;font-size:13px;line-height:20px">${verb('GET')}<span style="overflow-wrap:anywhere;min-width:0">${hv('base')}/api/v1/repos?show=pinned&amp;perPage=10</span></div>
${pick('part', [['params', 'Values'], ['auth', 'Sign in'], ['test', 'Tests']], { aria: 'Part of the request' }).replaceAll('min-height:34px', 'min-height:48px')}
${iff('part_params', panel('Values', list([['show', 'pinned'], ['perPage', '10']].map(([a, b]) => li(`${code(a)}<span style="flex:1"></span>${code(b)}`, { h: 46 }))), { flush: true, count: 2 }))}
${iff('part_auth', panel('Sign in', `<span>None. This address works without it.</span>`), false)}
${iff('part_test', panel('Tests', list([li(`${done()}<span>It answers</span>`, { h: 46 }), li(`${done()}<span>Every repository has an id</span>`, { h: 46 })]), { flush: true }), false)}
<div aria-live="polite">${iff('st_ok', panel('Answer', codeView('[\n  {\n    "rid": "rad:z3demoGardenZr4L",\n    "threshold": 1,\n    "seeding": 42\n  }\n]', { square: true, label: 'Answer' }), { flush: true, actions: `${status(200, 'OK')}${mut('13 ms')}` }))}${iff('st_wait', panel('Answer', `${row(`${spin()}<span>Waiting</span>`)}${bar(55)}`), false)}</div></main>
<div style="padding:10px 12px;border-top:1px solid ${v('outline-variant')};background:${v('surface-container')};display:flex;gap:8px">${btn('Code', { kind: 'outlined', icon: 'code', href: 'Api-Code.dc.html', style: 'min-height:48px;' })}${btn('Send', { kind: 'filled', icon: 'send', on: 'go', style: 'min-height:48px;flex:1;' })}</div>`,
    vals: `${pickVals('part', ['params', 'auth', 'test'])} st_ok: s.st === 'ok', st_wait: s.st === 'wait', go: () => { this.setState({ st: 'wait' }); clearTimeout(this.t); this.t = setTimeout(() => this.setState({ st: 'ok' }), 800); },`,
  }),
  phone({
    name: 'Phone-Api-Run', title: 'Check a run on a phone',
    note: { shows: 'The result of the morning run, with the one failure first.', try: 'Run it again and watch it fill.', unbuilt: 'All of it. Setting up a run is easier on a wide screen, but every control is there too.' },
    state: '{ n: 9 }',
    body: `${top('My checks', 'Today 07:15 EST', 'Api-Runner', menu('More for this run'))}<main style="flex:1;min-height:0;overflow:auto;padding:12px;display:grid;grid-template-columns:minmax(0,1fr);align-content:start;gap:12px">
${panel('{{ title }}', `${bar(0, 'primary', 'pct')}<div role="status">${mut('{{ sub }}')}</div>`)}
${iff('over', `${panel('Failed', `<ul style="list-style:none;margin:-1px 0 0;padding:0"><li style="padding:10px 16px 12px;display:grid;gap:8px">${row(`${verb('GET')}<strong style="font-weight:600">Open patches</strong>`)}<span style="color:var(--del);line-height:1.45">No patch waits over a week: the oldest is 9 days old.</span>${row(btn('Open the request', { kind: 'outlined', href: 'Api-Scripts.dc.html', style: 'min-height:48px;' }))}</li></ul>`, { flush: true, count: 1 })}`)}
${panel('Passed', list([['GET', 'Node is healthy', '6 ms'], ['POST', 'Tell the team', '48 ms'], ['GET', 'Open patches', '21 ms']].map(([m, t, ms]) => li(`${done()}${verb(m)}<span style="flex:1">${t}</span>${mut(ms)}`, { h: 46 })).concat(li(btn('Show 5 more', { kind: 'text', style: 'min-height:48px;margin-left:-14px;' }), { h: 48 }))), { flush: true, count: 8 })}</main>
<div style="padding:10px 12px;border-top:1px solid ${v('outline-variant')};background:${v('surface-container')};display:flex;gap:8px">${btn('Compare', { kind: 'outlined', icon: 'difference', href: 'Api-Compare.dc.html', style: 'min-height:48px;' })}${btn('Run again', { kind: 'filled', icon: 'play_arrow', on: 'go', style: 'min-height:48px;flex:1;' })}</div>`,
    vals: `pct: s.n / 9 * 100 + '%', over: s.n === 9, title: s.n === 9 ? '1 test failed' : 'Running', sub: s.n + ' of 9 requests' + (s.n === 9 ? ', 11 tests passed' : ''), go: () => { clearTimeout(this.t); const step = (n) => { this.setState({ n }); if (n < 9) this.t = setTimeout(() => step(n + 1), 220); }; step(0); },`,
  }),
  phone({
    name: 'Phone-Ollama-Chat', title: 'Chat on a phone',
    note: { shows: 'A local model answering on a small screen. The phone shows it, the host computer does the work.', try: 'Press Send, then Stop half way.', unbuilt: 'All of it. The answer comes from the host, so the note under the box says where the words go.' },
    state: "{ n: 12 }",
    css: '\n.thread>li{animation:come .24s cubic-bezier(.2,0,0,1) both}',
    body: `${top('Changes in a week', 'demo-coder 7b on the host', 'Ollama-Chat', menu('More for this conversation'))}<main style="flex:1;min-height:0;overflow:auto;padding:16px 12px;display:flex;flex-direction:column;justify-content:flex-end" aria-live="polite"><ol class="thread" style="list-style:none;margin:0;padding:0;display:grid;grid-template-columns:minmax(0,1fr);gap:14px"><li style="justify-self:end;max-width:88%;padding:10px 14px;border-radius:14px 14px 4px 14px;background:${v('secondary-container')};color:${v('on-secondary-container')};line-height:1.5">Write a git command that shows what changed in the last week.</li><li style="display:grid;grid-template-columns:minmax(0,1fr);gap:10px"><p style="margin:0;line-height:1.6">{{ said }}</p>${iff('ended', `${codeView('git log --stat \\\n  --since="1 week ago"', { lang: 'js', label: 'Code from the answer' })}<div style="display:flex;align-items:center">${iconBtn('content_copy', 'Copy the answer', { size: 48 })}${iconBtn('refresh', 'Answer again', { size: 48, on: 'go' })}${mut('58 words, 21 a second')}</div>`)}</li></ol></main>
<div style="padding:10px 12px;border-top:1px solid ${v('outline-variant')};background:${v('surface-container')};display:grid;gap:6px"><div style="display:flex;gap:8px;align-items:flex-end"><textarea aria-label="Message" rows="1" placeholder="Ask something" style="flex:1;min-width:0;min-height:48px;padding:13px 14px;border:1px solid ${v('outline')};border-radius:14px;background:${v('surface')};color:${v('on-surface')};font:inherit;resize:none"></textarea>${iff('still', btn('Send', { kind: 'filled', icon: 'send', on: 'go', style: 'min-height:48px;' }))}${iff('going', btn('Stop', { kind: 'outlined', icon: 'stop', on: 'stop', style: 'min-height:48px;' }), false)}</div>${mut('Goes to your host only.')}</div>`,
    vals: `ended: s.n >= 12, going: s.n < 12 && !s.cut, still: s.n >= 12 || !!s.cut, said: 'This lists every commit of the last seven days with the files it touched. Add a path at the end to look at one folder.'.split(' ').slice(0, s.n >= 12 ? 99 : s.n * 2).join(' ') || 'Thinking', stop: () => { clearTimeout(this.t); this.setState({ cut: true }); }, go: () => { clearTimeout(this.t); const step = (n) => { this.setState({ n, cut: false }); if (n < 12) this.t = setTimeout(() => step(n + 1), 110); }; step(0); },`,
  }),
];
