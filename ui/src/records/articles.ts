// Every article under docs/ is bundled into the build, so help works with no network.
const files = import.meta.glob('../../../docs/**/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export interface Article { id: string; path: string; title: string; titleYue?: string; group: string; body: string }

export const articleId = (path: string) => path.replace(/^.*?docs\//, '').replace(/\.md$/, '').replace(/\//g, '.').toLowerCase();

/** The website articles start with a block of fields between two "---" lines. It is not text to read. */
export function frontMatter(source: string): { meta: Record<string, string>; body: string } {
  const text = source.replace(/\r\n/g, '\n');
  const found = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  if (!found) return { meta: {}, body: text };
  const meta = Object.fromEntries(found[1].split('\n').filter((l) => l.includes(':')).map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
  return { meta, body: found[2] };
}

export const ARTICLES: Article[] = Object.entries(files).map(([path, source]) => {
  const id = articleId(path);
  const { meta, body } = frontMatter(source);
  return { id, path: path.replace(/^.*?docs\//, 'docs/'), title: meta.title || (/^#\s+(.+)$/m.exec(body)?.[1].trim() ?? id), titleYue: meta.title_yue, group: id.includes('.') ? id.split('.')[0] : 'general', body: meta.title ? `# ${meta.title}\n${body}` : body };
}).sort((a, b) => a.group.localeCompare(b.group) || a.title.localeCompare(b.title));

/** A link from one article to another opens inside the app. */
export function inAppLink(from: Article, href: string): string | null {
  if (!/\.md(#.*)?$/.test(href) || /^[a-z]+:/i.test(href)) return null;
  const to = new URL(href, `http://x/${from.path}`).pathname.slice(1);
  const found = ARTICLES.find((a) => a.path.toLowerCase() === to.toLowerCase());
  return found ? `#/help/${found.id}` : null;
}
