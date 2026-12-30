import fs from 'node:fs';
const R = 'repo/' + encodeURIComponent('rad:z3demoGardenWq8mLrT1p3PpL9Zr4L');
const pages = ['home','repos','inbox','notifications','git','github-sync','storage','backup','tools','draw','extensions','nodes','ci','identity','signin','connect','accounts','explore','appearance','locks','tickets','authenticator','activity','meter','history','changelog','updates','questions','problems','data','help','settings'];
const S = pages.map((p) => ({ name: p, at: p, tall: true }));
const add = (name, at, o = {}) => S.push({ name, at, tall: true, ...o });
for (const s of ['source','commits','issues','patches','peers','activity','network','git','settings']) add(`repo-${s}`, `${R}/${s}`);
add('repo-issue', `${R}/issue/a1b2c3d4e5f60718293a4b5c6d7e8f9012345678`); add('repo-new-issue', `${R}/new-issue`);
add('repo-patch', `${R}/patch/p1a2b3c4d5e6f70818293a4b5c6d7e8f90123456`); add('repo-patch-changes', `${R}/patch/p1a2b3c4d5e6f70818293a4b5c6d7e8f90123456/changes`);
for (const t of ['converter','base64','types','json','api','models','machines','servers']) add(`tool-${t}`, `tools/${t}`);
for (const g of ['new','demo-garden/changes','demo-garden/history','demo-garden/branches']) add(`git-${g.replace('demo-garden/','')}`, `git/${g}`, { host: g !== 'new' });
for (const s of ['appearance','connection','data','help','language','school','sound','access','time','schedules','name','wording','motion']) add(`settings-${s}`, `settings/${s}`);
const pop = (name, at, steps, o = {}) => S.push({ name, at, do: steps, ...o });
pop('pop-palette','home',[{click:'.palette-btn'}]); pop('pop-catalog','home',[{click:'.rail .more-btn'}]); pop('pop-access','home',[{click:'.access-btn'}]);
pop('pop-menu','repos',[{right:'.repo-card, .card'}]); pop('pop-onboarding','home',[],{set:{onboarded:false}}); pop('pop-find-tab','home',[{click:'.dock-bar .tab-new >> nth=0'}]); pop('pop-layouts','home',[{click:'.dock-bar .tab-new >> nth=1'}]);
pop('pop-tabmenu','home',[{click:'.dock-bar .tab-new >> nth=3'}]); pop('pop-select','settings/appearance',[{click:'mr-select'}]); pop('pop-info','settings/appearance',[{click:'.explain-btn'}]);
pop('pop-confirm','repos',[{js:"document.querySelector('.dock-page')?.scrollTo(0,0)"}]);
for (const p of ['home','repos','repo-patch','settings','nodes','git-history','pop-palette','pop-menu','repo-source']) { const s = S.find((x) => x.name === p); S.push({ ...s, name: `dark-${p}`, dark: true }); }
for (const p of ['home','repos','repo-patch','settings','nodes','git','tools','inbox','repo-source','storage','pop-catalog','pop-palette']) { const s = S.find((x) => x.name === p); S.push({ ...s, name: `phone-${p}`, size: [390, 800], do: p === 'pop-catalog' ? [{ click: '.more-btn' }] : s.do }); }
S.push({ name: 'plain-home', at: 'home', set: { look: 'plain' } }, { name: 'hub-repo', at: `${R}/source`, set: { words: 'github' }, tall: true }, { name: 'hub-home', at: 'home', set: { words: 'github' }, tall: true });
S.push({ name: 'contrast-home', at: 'home', set: { contrast: true } }, { name: 'orange-dark-home', at: 'home', dark: true, set: { seedColor: '#c2570c' } });
for (const p of ['home','repos','git-changes','storage','repo-issue','pop-access']) { const x = S.find((y) => y.name === p); S.push({ ...x, name: `lit-${p}`, motion: true }); if (p === 'home') S.push({ ...x, name: 'lit-dark-home', motion: true, dark: true }); }
const only = process.argv[2]?.split(','); const flags = process.argv.slice(3);
fs.writeFileSync(new URL('./plan.json', import.meta.url), JSON.stringify({ deploy: flags.includes('deploy'), site: flags.includes('site'), shots: only && only[0] !== 'all' ? S.filter((s) => only.some((o) => s.name === o || (o.endsWith('*') && s.name.startsWith(o.slice(0, -1))))) : S }, null, 1)); console.log('shots', S.length);
