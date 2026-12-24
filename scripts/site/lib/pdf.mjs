// A phone-size PDF of every guide and wiki page, with a tappable list of contents, printed by the
// same headless browser that checks the site.
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from '../../../design/site/tools/browser.mjs';
import { esc, REPO } from './html.mjs';
import { render } from './content.mjs';

const SITE = 'https://ding-ding-projects.github.io/material-radicle/';

export function pdfPage(articles, wiki) {
  const names = new Map([...articles.map((a) => [a.slug, `a-${a.slug}`]), ...wiki.map((w) => [w.slug, `w-${w.slug}`])]);
  const href = (to) => {
    if (/^[a-z]+:/i.test(to)) return to;
    const [path, hash] = to.split('#');
    const name = names.get(path.replace(/\.(md|html)$/, '').replace(/^.*\//, ''));
    if (name) return `#${name}`;
    return !path && hash ? to : `${SITE}docs/${to}`;
  };
  const parts = [
    ...articles.map((a) => ({ id: `a-${a.slug}`, title: a.title, lead: a.summary, body: a.body })),
    ...wiki.map((w) => ({ id: `w-${w.slug}`, title: `Wiki: ${w.title}`, lead: '', body: w.body })),
  ];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Material Radicle documentation</title><style>
@page { size: 90mm 160mm; margin: 9mm 7mm 11mm; }
html { font: 10pt/1.5 system-ui, 'Segoe UI', Roboto, sans-serif; color: #15141f; }
body { margin: 0; overflow-wrap: anywhere; }
h1 { font-size: 17pt; line-height: 1.2; margin: 0 0 3mm; } h2 { font-size: 13pt; margin: 6mm 0 2mm; } h3 { font-size: 11pt; margin: 4mm 0 1mm; }
h1, h2, h3 { break-after: avoid; }
section { break-before: page; }
a { color: #4b45c6; }
pre { background: #f2f2f7; padding: 2mm; border-radius: 2mm; white-space: pre-wrap; font-size: 8pt; }
code { font-size: 8.5pt; }
table { border-collapse: collapse; width: 100%; font-size: 8pt; } th, td { border-bottom: 1px solid #d8d7e2; padding: 1mm; text-align: left; vertical-align: top; }
ol.contents { padding-left: 5mm; } ol.contents li { padding: 1.2mm 0; }
</style></head><body>
<h1>Material Radicle documentation</h1>
<p>Every guide and wiki page. An independent client for Radicle, not made by the Radicle team. The website has the newest version: <a href="${SITE}">${SITE}</a>. Source: <a href="${REPO}">${REPO}</a></p>
<h2 id="contents">Contents</h2><ol class="contents">${parts.map((p) => `<li><a href="#${p.id}">${esc(p.title)}</a></li>`).join('')}</ol>
${parts.map((p) => `<section id="${p.id}"><h1>${esc(p.title)}</h1>${p.lead ? `<p><strong>${esc(p.lead)}</strong></p>` : ''}${render(p.body, href, `${p.id}-`).html}<p><a href="#contents">Back to the contents</a></p></section>`).join('\n')}
</body></html>`;
}

export async function printPdf(html, file) {
  const dir = mkdtempSync(join(tmpdir(), 'mr-pdf-'));
  writeFileSync(join(dir, 'print.html'), html);
  const browser = await launch();
  try {
    const page = await browser.page();
    await page.go(pathToFileURL(join(dir, 'print.html')).href);
    await page.eval('document.fonts.ready.then(() => 1)');
    const { data } = await page.send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true, generateDocumentOutline: true, generateTaggedPDF: true });
    writeFileSync(file, Buffer.from(data, 'base64'));
  } finally {
    await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
