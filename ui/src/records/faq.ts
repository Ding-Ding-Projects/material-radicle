// The questions page and the README section both come from docs/faq.md.
import source from '../../../docs/faq.md?raw';

export interface Question { id: string; q: string; a: string }
export function parseFaq(text: string): Question[] {
  return text.replace(/\r\n/g, '\n').split(/^## /m).slice(1).map((block) => {
    const [head, ...rest] = block.split('\n');
    const m = /^(.*?)\s*\{#([a-z0-9-]+)\}\s*$/.exec(head);
    return { id: m?.[2] ?? head.toLowerCase().replace(/[^a-z0-9]+/g, '-'), q: (m?.[1] ?? head).trim(), a: rest.join('\n').trim() };
  });
}
export const QUESTIONS = parseFaq(source);
