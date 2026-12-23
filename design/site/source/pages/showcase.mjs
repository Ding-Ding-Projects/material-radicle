import { icon } from '../parts.mjs';

/** The page that shows every board. It is given the board list, so a new board cannot be missed. */
export function showcase(boards, pages, sizes) {
  const file = (f) => f.replace('.dc.html', '');
  const isPhone = ([, b]) => b[2] < 600;
  // A phone board stands beside its desktop board; the rest of the category shares the next row.
  const arrange = (list) => {
    const pair = list.flatMap((b, i) => (isPhone(b) ? [[list[i - 1], 8], [b, 4]] : []));
    const rest = list.filter((b) => !pair.some(([p]) => p === b));
    return [...pair, ...rest.map((b) => [b, 12 / rest.length])];
  };
  const card = ([[f, [, name, w, h0]], span]) => `<figure style="--span: ${span}"><a class="sheetimg" href="${f}" tabindex="-1" aria-hidden="true"><img src="./boards/${file(f)}.webp" alt="" width="${w}" height="${sizes[f] ?? h0}"></a><figcaption><a href="${f}">${name}</a><span class="small muted">Drawn at ${w} wide</span></figcaption></figure>`;
  return {
    title: 'Design canvas: Material Radicle', current: 'Canvas', state: 'whole: false',
    vals: "whole: s.whole, top: !s.whole, showTop: () => this.setState({ whole: false }), showWhole: () => this.setState({ whole: true }), wall: 'wall' + (s.whole ? ' whole' : ''),",
    body: `
<main><div class="wrap">
<div class="head-page"><h1 class="page">Every page, as it was designed</h1>
<div style="display: flex; flex-wrap: wrap; gap: 20px 40px; align-items: center; justify-content: space-between"><p class="lead" style="max-width: 32em">These are the boards this website is built from. The pictures are made from the boards themselves, and each one opens as a working page.</p>
<div class="switch" role="group" aria-label="How much of each board to show"><button type="button" aria-pressed="{{top}}" onClick="{{showTop}}">Top of the page</button><button type="button" aria-pressed="{{whole}}" onClick="{{showWhole}}">Whole page</button></div></div></div>
${pages.map(([id, name]) => `<section class="cat"><h2>${name}</h2><div class="{{wall}}">${arrange(Object.entries(boards).filter(([, b]) => b[0] === id)).map(card).join('')}</div></section>`).join('')}
<section class="cat" style="padding-bottom: var(--section)"><h2>The app has a canvas of its own</h2><p class="lead" style="margin-block: 16px">The designs of the app are kept beside its source.</p><a class="go" href="https://github.com/Ding-Ding-Projects/material-radicle/tree/main/design">Open the design folder ${icon.arrow}</a></section>
</div></main>`,
  };
}
