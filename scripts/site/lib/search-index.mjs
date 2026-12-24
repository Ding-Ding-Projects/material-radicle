// The list the documentation search runs over: every guide, wiki page and feature.
import { plain, render } from './content.mjs';
import { describe } from '../pages/features.mjs';

const text = (body) => plain(render(body, (to) => to).html);

export const searchIndex = (articles, wiki, data) => [
  ...articles.map((a) => ({ title: a.title, title_yue: a.title_yue, where: 'Guide', where_yue: '指南', url: `docs/${a.slug}.html`, more: a.summary_yue, text: `${a.summary} ${text(a.body)}` })),
  ...wiki.map((w) => ({ title: w.title, where: 'Wiki', where_yue: 'Wiki', url: `docs/wiki/${w.slug}.html`, text: text(w.body) })),
  ...data.features.map(describe).map((f) => ({ title: f.title, where: `Feature, ${f.ok ? 'works' : 'works in part'}`, where_yue: f.ok ? '功能，用得' : '功能，得一半', url: `features.html#f-${f.id}`, text: `${f.area} ${f.command} ${f.why}` })),
];
