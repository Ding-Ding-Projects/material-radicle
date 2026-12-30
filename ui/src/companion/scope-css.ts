// Lets another page use the app's own style sheet for the shared parts only. Every rule is kept
// inside the given elements, so nothing else on that page changes.

/** The top-level rules of a style sheet, comments left out. */
export function topRules(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out: string[] = [];
  let depth = 0, from = 0, quote = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '{') depth++;
    else if ((c === '}' && --depth === 0) || (c === ';' && depth === 0)) { out.push(text.slice(from, i + 1).trim()); from = i + 1; }
  }
  return out.filter(Boolean);
}

// ":root { --a: b }" would set the value for the whole page, so it is set on the shared parts.
const ROOT = /(^|[{},;]\s*):root((?:\[[^\]]*\]|:not\((?:[^()]|\([^)]*\))*\)|:is\((?:[^()]|\([^)]*\))*\))*)(?=\s*[,{])/g;
export const rootToScope = (rule: string): string => rule.replace(ROOT, (_all, before: string, when: string) => `${before}${when ? `:root${when} ` : ''}:scope`);

export function scopeCss(css: string, roots: string[]): string {
  const outside: string[] = [], inside: string[] = [];
  for (const rule of topRules(css)) (/^@(-webkit-)?(keyframes|font-face|property|import|charset|view-transition)/.test(rule) || /::view-transition/.test(rule) ? outside : inside).push(rule);
  return `${outside.join('\n')}\n@scope (${roots.join(', ')}) {\n${inside.map(rootToScope).join('\n')}\n}`;
}
