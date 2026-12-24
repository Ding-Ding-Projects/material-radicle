// Reads the documentation articles (docs/articles) and the wiki pages (docs/wiki) and turns their
// Markdown into the site's HTML.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Marked } from 'marked';

export const CATEGORIES = [
  ['work', 'Review and discuss', '審閱同傾偈', 'patch-alice'],
  ['repos', 'Repositories and the network', '倉庫同網絡', 'network'],
  ['code', 'Code and Git', '程式碼同 Git', 'git-history'],
  ['run', 'Run it', '開嚟用', 'nodes'],
  ['app', 'The app itself', '個程式本身', 'settings'],
];
export const WIKI_ORDER = ['Home', 'Getting-started', 'How-it-works', 'Troubleshooting', 'Security-and-privacy', 'Building-from-source'];

export const slugOf = (text) => text.toLowerCase().replace(/<[^>]*>|&[a-z#0-9]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';
export const plain = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** Markdown to HTML with anchors on headings; `href` rewrites every link. */
export function render(markdown, href, prefix = '') {
  const headings = [];
  const seen = new Map();
  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        let id = prefix + slugOf(html);
        const n = seen.get(id) ?? 0;
        seen.set(id, n + 1);
        if (n) id += `-${n + 1}`;
        headings.push({ id, depth, html });
        return `<h${depth} id="${id}">${html}</h${depth}>\n`;
      },
      link({ href: to, tokens }) { return `<a href="${href(to)}">${this.parser.parseInline(tokens)}</a>`; },
      table(token) {
        const cell = (c, tag) => `<${tag}>${this.parser.parseInline(c.tokens)}</${tag}>`;
        return `<div class="tablewrap" tabindex="0" role="region" aria-label="Table"><table><thead><tr>${token.header.map((c) => cell(c, 'th')).join('')}</tr></thead><tbody>${token.rows.map((r) => `<tr>${r.map((c) => cell(c, 'td')).join('')}</tr>`).join('')}</tbody></table></div>\n`;
      },
      code({ text }) { return `<pre tabindex="0"><code>${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</code></pre>\n`; },
    },
  });
  return { html: marked.parse(markdown), headings };
}

function frontMatter(source, file) {
  const match = source.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) throw new Error(`${file} has no front matter.`);
  const meta = Object.fromEntries(match[1].split('\n').map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
  for (const key of ['title', 'title_yue', 'summary', 'summary_yue', 'category', 'order']) if (!meta[key]) throw new Error(`${file} is missing "${key}".`);
  return { meta, body: match[2] };
}

export function readArticles(root) {
  const dir = join(root, 'docs', 'articles');
  const list = readdirSync(dir).filter((f) => f.endsWith('.md')).map((file) => {
    const { meta, body } = frontMatter(readFileSync(join(dir, file), 'utf8'), file);
    if (!CATEGORIES.some(([id]) => id === meta.category)) throw new Error(`${file} has an unknown category.`);
    return { slug: file.slice(0, -3), ...meta, order: Number(meta.order), body };
  });
  const rank = (a) => CATEGORIES.findIndex(([id]) => id === a.category) * 100 + a.order;
  return list.sort((a, b) => rank(a) - rank(b));
}

export function readWiki(root) {
  const dir = join(root, 'docs', 'wiki');
  const files = readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3));
  const unlisted = files.filter((f) => !WIKI_ORDER.includes(f));
  if (unlisted.length) throw new Error(`Add these wiki pages to WIKI_ORDER: ${unlisted.join(', ')}`);
  return WIKI_ORDER.map((slug) => {
    const body = readFileSync(join(dir, `${slug}.md`), 'utf8').replace(/\r\n/g, '\n');
    const title = body.match(/^# (.+)$/m)?.[1];
    if (!title) throw new Error(`docs/wiki/${slug}.md has no title.`);
    return { slug, title, body: body.replace(/^# .+\n/, '') };
  });
}
