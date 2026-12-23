// Every article under docs/ is bundled into the build, so help works with no network.
const files = import.meta.glob('../../../docs/**/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export interface Article { id: string; path: string; title: string; group: string; body: string }

export const articleId = (path: string) => path.replace(/^.*?docs\//, '').replace(/\.md$/, '').replace(/\//g, '.').toLowerCase();

export const ARTICLES: Article[] = Object.entries(files).map(([path, body]) => {
  const id = articleId(path);
  return { id, path: path.replace(/^.*?docs\//, 'docs/'), title: /^#\s+(.+)$/m.exec(body)?.[1].trim() ?? id, group: id.includes('.') ? id.split('.')[0] : 'general', body };
}).sort((a, b) => a.group.localeCompare(b.group) || a.title.localeCompare(b.title));

/** A link from one article to another opens inside the app. */
export function inAppLink(from: Article, href: string): string | null {
  if (!/\.md(#.*)?$/.test(href) || /^[a-z]+:/i.test(href)) return null;
  const to = new URL(href, `http://x/${from.path}`).pathname.slice(1);
  const found = ARTICLES.find((a) => a.path.toLowerCase() === to.toLowerCase());
  return found ? `#/help/${found.id}` : null;
}
