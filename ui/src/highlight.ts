// Syntax highlighting with highlight.js, loaded only when a source file is shown. The library
// escapes its input; the result is cleaned once more so only <span class> tags can survive.
import DOMPurify from 'dompurify';

const LOADERS: Record<string, () => Promise<{ default: any }>> = {
  bash: () => import('highlight.js/lib/languages/bash'), c: () => import('highlight.js/lib/languages/c'), cpp: () => import('highlight.js/lib/languages/cpp'),
  css: () => import('highlight.js/lib/languages/css'), diff: () => import('highlight.js/lib/languages/diff'), dockerfile: () => import('highlight.js/lib/languages/dockerfile'),
  go: () => import('highlight.js/lib/languages/go'), ini: () => import('highlight.js/lib/languages/ini'), java: () => import('highlight.js/lib/languages/java'),
  javascript: () => import('highlight.js/lib/languages/javascript'), json: () => import('highlight.js/lib/languages/json'), kotlin: () => import('highlight.js/lib/languages/kotlin'),
  markdown: () => import('highlight.js/lib/languages/markdown'), nix: () => import('highlight.js/lib/languages/nix'), php: () => import('highlight.js/lib/languages/php'),
  python: () => import('highlight.js/lib/languages/python'), ruby: () => import('highlight.js/lib/languages/ruby'), rust: () => import('highlight.js/lib/languages/rust'),
  sql: () => import('highlight.js/lib/languages/sql'), swift: () => import('highlight.js/lib/languages/swift'), typescript: () => import('highlight.js/lib/languages/typescript'),
  xml: () => import('highlight.js/lib/languages/xml'), yaml: () => import('highlight.js/lib/languages/yaml'),
};

const EXTENSIONS: Record<string, string> = {
  sh: 'bash', bash: 'bash', zsh: 'bash', c: 'c', h: 'c', cc: 'cpp', cpp: 'cpp', cxx: 'cpp', hpp: 'cpp', css: 'css', scss: 'css', diff: 'diff', patch: 'diff',
  go: 'go', toml: 'ini', ini: 'ini', cfg: 'ini', java: 'java', js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascript', json: 'json',
  kt: 'kotlin', kts: 'kotlin', md: 'markdown', markdown: 'markdown', nix: 'nix', php: 'php', py: 'python', rb: 'ruby', rs: 'rust', sql: 'sql', swift: 'swift',
  ts: 'typescript', tsx: 'typescript', mts: 'typescript', html: 'xml', htm: 'xml', xml: 'xml', svg: 'xml', vue: 'xml', yml: 'yaml', yaml: 'yaml',
};

export const HIGHLIGHT_LIMIT = 300_000;

export function languageFor(name: string): string | null {
  const base = name.split('/').pop()!.toLowerCase();
  if (base === 'dockerfile') return 'dockerfile';
  if (!base.includes('.')) return null;
  return EXTENSIONS[base.slice(base.lastIndexOf('.') + 1)] ?? null;
}

export function escapeCode(s: string): string {
  return s.replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'));
}

/** Splits highlighted HTML into lines, closing and reopening spans so every line stands alone. */
export function splitLines(html: string): string[] {
  const lines: string[] = [];
  const open: string[] = [];
  let line = '';
  for (const token of html.split(/(<[^>]*>|\n)/)) {
    if (!token) continue;
    if (token === '\n') { lines.push(line + '</span>'.repeat(open.length)); line = open.join(''); continue; }
    if (token.startsWith('</')) open.pop();
    else if (token.startsWith('<')) open.push(token);
    line += token;
  }
  lines.push(line + '</span>'.repeat(open.length));
  return lines;
}

/** The lines of a text file. A final newline does not start another line. */
export function textLines(code: string): string[] {
  const lines = code.replace(/\r\n/g, '\n').split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

/** One safe HTML string per line. Unknown or very large files come back escaped and uncoloured. */
export async function highlightLines(code: string, name: string): Promise<string[]> {
  const text = textLines(code).join('\n');
  const lang = languageFor(name);
  if (!lang || text.length > HIGHLIGHT_LIMIT) return escapeCode(text).split('\n');
  try {
    const [core, grammar] = await Promise.all([import('highlight.js/lib/core'), LOADERS[lang]()]);
    const hljs = core.default;
    if (!hljs.getLanguage(lang)) hljs.registerLanguage(lang, grammar.default);
    const html = hljs.highlight(text, { language: lang, ignoreIllegals: true }).value;
    return splitLines(DOMPurify.sanitize(html, { ALLOWED_TAGS: ['span'], ALLOWED_ATTR: ['class'] }));
  } catch {
    return escapeCode(text).split('\n');
  }
}
