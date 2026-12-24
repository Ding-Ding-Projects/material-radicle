// Reads every string in the app with the TypeScript parser, for the missed-word source check.
import ts from 'typescript';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export interface Found {
  file: string;
  line: number;
  /** The fixed parts of the string. A template has one more part than it has values. */
  parts: string[];
  /** How the running app can swap it: an html template, say()/t(), or not at all. */
  via: 'html' | 'say' | 'table' | 'plain';
  inFunction: boolean;
}

/** Sample data, parsers, and the two files that name both sets of words on purpose. */
const SKIP = /^(demo|demo-bridge|words|i18n-words|changelog)\.ts$|^views\/words-setting\.ts$|\/demo(-samples)?\.ts$|^parse\/|\/parse\.ts$|^regex\/engine/;

export function scan(src: string): Found[] {
  const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') ? [p] : []; });
  const out: Found[] = [];
  for (const path of walk(src)) {
    const file = relative(src, path).replace(/\\/g, '/');
    if (SKIP.test(file)) continue;
    const sf = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
    const table = /^i18n/.test(file);
    const parts = (n: ts.TemplateLiteral) => (ts.isNoSubstitutionTemplateLiteral(n) ? [n.text] : [n.head.text, ...n.templateSpans.map((s) => s.literal.text)]);
    const add = (n: ts.Node, p: string[], via: Found['via'], inFunction: boolean) => out.push({ file, line: sf.getLineAndCharacterOfPosition(n.getStart()).line + 1, parts: p, via: table ? 'table' : via, inFunction });
    const visit = (n: ts.Node, fn: boolean) => {
      if (ts.isImportDeclaration(n)) return;
      if (ts.isTaggedTemplateExpression(n)) {
        const tag = n.tag.getText();
        add(n, parts(n.template), tag === 'html' ? 'html' : tag === 'say' ? 'say' : 'plain', fn);
        if (ts.isTemplateExpression(n.template)) n.template.templateSpans.forEach((s) => visit(s.expression, fn));
        return;
      }
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
        const p = n.parent;
        let up: ts.Node = p;
        while (ts.isConditionalExpression(up) || ts.isParenthesizedExpression(up)) up = up.parent;
        const said = ts.isCallExpression(up) && up.expression.getText() === 'say';
        const compared = ts.isBinaryExpression(p) && /^[!=]==?$/.test(p.operatorToken.getText());
        // Object keys and comparisons are never drawn.
        if (!compared && !(ts.isPropertyAssignment(p) && p.name === n)) add(n, [n.text], said ? 'say' : 'plain', fn);
        return;
      }
      if (ts.isTemplateExpression(n)) {
        add(n, parts(n), 'plain', fn);
        n.templateSpans.forEach((s) => visit(s.expression, fn));
        return;
      }
      ts.forEachChild(n, (c) => visit(c, fn || ts.isFunctionLike(n)));
    };
    visit(sf, false);
  }
  return out;
}
