import { app, avatar, badge, btn, chip, col, cols, count, field, head, help, ic, iff, mut, p, panel, plainFrame, RADICLE_NAMES, radio, row, split, table, truth, v } from '../lib.mjs';

/** The same small repository in both wordings, so the choice is made by looking. */
const sample = (words) => {
  const gh = words === 'github';
  const w = gh ? ['demo-alice / demo-garden', 'Watch', 'Mirror', '42', 'Code', 'Issues', 'Pull requests', 'Add an RSS feed', 'approved these changes', 'Approve', 'Request changes', 'Maintainers', 'Stop mirroring'] : ['demo-garden', 'Watch', 'Seed', '42', 'Source', 'Issues', 'Patches', 'Add an RSS feed', 'accepted revision 2', 'Accept', 'Reject', 'Delegates', 'Stop seeding'];
  const z = gh ? ['demo-alice / demo-garden', '關注', '鏡像', '42', '程式碼', '議題', '拉取請求', 'Add an RSS feed', '批准了這些變更', '批准', '要求修改', '維護者', '停止鏡像'] : ['demo-garden', '關注', '做種', '42', '原始碼', '議題', '補丁', 'Add an RSS feed', '接受了修訂版本 2', '接受', '拒絕', '代表', '停止做種'];
  const x = (i) => `{{ ${gh ? 'g' : 'r'}${i} }}`;
  const seg = (i, on) => `<span style="padding:6px 2px;border-bottom:2px solid ${on ? v('primary') : 'transparent'};font-weight:${on ? 650 : 500}">${x(i)}</span>`;
  const pill = (t) => `<span style="padding:4px 12px;border-radius:999px;border:1px solid ${v('outline')};color:${v('primary')};font-size:13px;font-weight:600;white-space:nowrap">${t}</span>`;
  return { vals: w.map((e, i) => `${gh ? 'g' : 'r'}${i}: zh ? ${JSON.stringify(z[i])} : ${JSON.stringify(e)},`).join(' '), html: `<div style="display:grid;gap:12px;padding:14px 16px;border-radius:14px;border:1px solid ${v('outline-variant')};background:${v('surface')};animation:pop .3s cubic-bezier(.2,0,0,1) ${gh ? 120 : 0}ms both">
${row(`<strong style="font-size:16px;flex:1 1 180px">${x(0)}</strong>${pill(x(1))}${pill(`${x(2)} ${x(3)}`)}`)}
<div style="display:flex;gap:16px;font-size:13px;border-bottom:1px solid ${v('outline-variant')}">${seg(4)}${seg(5)}${seg(6, true)}</div>
${row(`${ic('merge', 18, 0, `color:${v('primary')}`)}<strong>${x(7)}</strong>`)}
${row(`${avatar('demo-bo')}<span style="font-size:13px"><strong>demo-bo</strong> ${x(8)}</span>`)}
${row(pill(x(9)) + pill(x(10)))}
${row(`<span style="font-size:13px;color:${v('on-surface-variant')}">${x(11)}</span>${avatar('demo-alice')}${avatar('demo-bo')}`)}</div>` };
};
const before = sample('radicle');
const after = sample('github');
const preview = (stack) => `${row(`<span style="flex:1"></span>${chip('English', 'langEn', 'toEn')}${chip('中文', 'langZh', 'toZh')}`)}
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(${stack ? 280 : 300}px,100%),1fr));gap:16px;align-items:start">${col(`<h3 style="margin:0;font-size:14px;font-weight:600">Radicle words</h3>${before.html}`, 8)}${col(`<h3 style="margin:0;font-size:14px;font-weight:600">GitHub words</h3>${after.html}`, 8)}</div>`;
const WORDS = [['Seed', 'Mirror', 'Your server keeps a full copy and shares it with others.'], ['Patch', 'Pull request', 'It has an ID instead of a number.'], ['Revision', 'Update', 'Every push to a pull request is kept and can be reviewed.'], ['Accept, reject', 'Approve, request changes', 'Reviews are advice. They never lock a merge.'], ['Delegate', 'Maintainer', 'Each maintainer signs with their own key.'], ['Threshold', 'Maintainers needed', 'It counts maintainers who push the merge, not reviews.'], ['Inbox', 'Notifications', 'They come from your own server.'], ['Node', 'Your server', 'It can be the computer you are using now.'], ['Alias, DID', 'Username, account ID', 'Two people can share a username. The ID tells them apart.'], ['Peers of a repository', 'Forks', 'A fork is your own branches in the same repository.']];
const common = `lang: s.lang ?? this.props.lang ?? 'en', langEn: (s.lang ?? this.props.lang ?? 'en') === 'en', langZh: (s.lang ?? this.props.lang) === 'zh', toEn: set({ lang: 'en' }), toZh: set({ lang: 'zh' }),
...(() => { const zh = (s.lang ?? this.props.lang) === 'zh'; return { ${before.vals} ${after.vals} }; })(),
isRad: (s.words ?? this.props.words ?? 'radicle') === 'radicle', isGh: (s.words ?? this.props.words) === 'github', pickRad: set({ words: 'radicle' }), pickGh: set({ words: 'github' }),`;
const props = { words: { editor: 'enum', options: ['radicle', 'github'], default: 'radicle', section: 'State' }, lang: { editor: 'enum', options: ['en', 'zh'], default: 'en', section: 'State' } };
const choices = col(radio('Radicle words', 'Seed, patch, delegate, node. The words used by Radicle\'s own guides.', 'isRad', 'pickRad') + radio('GitHub words', 'Mirror, pull request, maintainer, your server. Pages are laid out the way GitHub users expect.', 'isGh', 'pickGh'), 8).replace('<div', '<div role="radiogroup" aria-label="Words the app uses"');

export default [
  {
    name: 'Main', title: 'Words the app uses', page: 'setting', props,
    note: { shows: 'The setting, in Settings, Language and wording. Both wordings side by side on the same repository. Off (Radicle words) is the default.', try: 'Choose GitHub words: the rail, the tabs and the message at the top change at once. Switch the preview to Chinese.', unbuilt: 'Everything here. The setting would be stored as "words" beside the language.' },
    body: app({ nav: 'Settings', live: true }, `${head('Settings', 'Every choice is saved on this device and applies at once.')}
${iff('isGh', `<div role="status" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:10px 14px;border-radius:14px;background:${v('secondary-container')};color:${v('on-secondary-container')};animation:rise .3s both">${ic('check_circle', 20)}<span style="flex:1 1 260px">GitHub words are on. Nothing was moved or removed, and every link still works.</span>${btn('Undo', { kind: 'outlined', on: 'pickRad' })}</div>`, false)}
${split(`${panel('Words the app uses', `${help('You can switch at any time. Your repositories, drafts and settings stay as they are.')}${choices}`)}
${panel('See the difference', preview())}`, `${panel('What each word becomes', table(['Radicle', 'GitHub words'], WORDS.map(([a, b]) => [a, `<strong>${b}</strong>`]), 260), { flush: true })}
${panel('What never changes', `${p('Commands and IDs stay exact, so anything you copy still works in a terminal.')}${p('Text that people wrote, such as issues and commit messages, is never rewritten.')}${p('The search finds both words. Typing "seed" still finds Mirror.')}`)}`, { side: 340 })}`),
    vals: `${common}
...(() => { const on = (s.words ?? this.props.words) === 'github'; const o = {}; for (const [g, r] of Object.entries(${JSON.stringify(RADICLE_NAMES)})) o['nav_' + g.replace(' ', '_')] = on ? g : r; return o; })(),`,
  },
  {
    name: 'First-Run', title: 'First run, choose your words', page: 'setting', props: { words: props.words, lang: props.lang },
    note: { shows: 'A new step in first-run setup, after the look and language. The same choice with the same preview.', try: 'Choose a wording and watch the button under it. Go back or skip: Radicle words stay.', unbuilt: 'This step. Setup has four steps today, this makes five.' },
    body: plainFrame(`<div style="width:min(960px,100%);display:grid;gap:18px">${`<div style="display:grid;gap:8px">${mut('Step 4 of 5')}<div aria-hidden="true" style="display:flex;gap:6px">${[1, 1, 1, 1, 0].map((x) => `<span style="flex:1;height:4px;border-radius:2px;background:${x ? v('primary') : v('surface-container-highest')};transform-origin:left;animation:grow .5s both"></span>`).join('')}</div></div>`}
<h1 style="margin:0;font-size:28px;line-height:34px;font-weight:600">Which words do you know?</h1>
${p('Material Radicle works with Radicle, where people share code directly and there is no central site. If you come from GitHub, the app can use the words and page layout you already know.')}
${choices}
${preview(true)}
${truth('With GitHub words on, a short note appears wherever Radicle works differently, for example how a merge is agreed.')}
${row(`${btn('Back', { kind: 'text' })}${btn('Skip setup', { kind: 'text' })}<span style="flex:1"></span>${iff('isRad', btn('Continue with Radicle words', { kind: 'filled' }))}${iff('isGh', btn('Continue with GitHub words', { kind: 'filled' }), false)}`)}
${help('You can change this later in Settings, Language and wording.')}</div>`, { right: badge('Sample data', 'merged') }),
    vals: common,
  },
];
