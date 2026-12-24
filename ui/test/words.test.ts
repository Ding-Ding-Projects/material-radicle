// @vitest-environment jsdom
// A word the swap misses is a test failure: in the source, on the drawn pages, and on purpose.
import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { render } from 'lit';
import { phrases, swapper, Phrase, html, say, truths } from '../src/words';
import { settings, sanitize } from '../src/settings';
import { tr, allKeys } from '../src/i18n';
import { scan, Found } from './words-scan';
import data from '../src/words.json';

const FORBIDDEN = new RegExp(data.forbidden);
/** The Chinese Radicle words. */
const CHINESE = /補丁|節點|做種|同伴|收件匣|身份/;
const found = scan(join(__dirname, '..', 'src'));

/** Text that stays exact: values, addresses, setting keys and commands. */
const exact = (s: string) => s.replace(/<code\b[^>]*>[\s\S]*?<\/code>/g, ' ').replace(/\{[^{}]*\}|[\u0001\u0002]/g, ' ')
  .replace(/https?:\S+|\S*\.example\.org\S*|\bnode\.[a-zA-Z]+|did:key:|\brad (node|patch|id) \w+|^\/repos\/.*/g, ' ');
/** The text a reader sees or hears in an html template; markup is left out. */
const seen = (s: string) => [...s.matchAll(/(?:aria-label|title|placeholder|alt|label|supporting-text)="([^"]*)"/g)].map((m) => m[1])
  .concat(s.replace(/<code\b[^>]*>[\s\S]*?<\/code>/g, ' ').split(/<[^<>]*(?:"[^"]*"[^<>]*)*>/)).join(' ');
const sentence = (f: Found, text: string) => /[A-Z\u4e00-\u9fff]|\s/.test(text.trim());

/** Sentences that still have a Radicle word after the phrases, with where they are. */
function missed(list: Phrase[], from: Found[] = found): string[] {
  const swap = swapper(list);
  // The text tables are checked key by key below, as the app reads them.
  return from.filter((f) => f.via !== 'table').flatMap((f) => {
    const out = f.via === 'html' ? seen(swap.html(f.parts).join('\u0001')) : swap.text(f.parts.join('\u0001'));
    const left = exact(out);
    // Single lower-case words are ids and route names, not sentences.
    return FORBIDDEN.test(left) && sentence(f, out) && !KEPT.test(f.parts.join(' ')) ? [`${f.file}:${f.line} ${f.parts.join('{}').replace(/\s+/g, ' ').slice(0, 120)}`] : [];
  });
}
/** Commands to type, IDs and git's own wording. */
const KEPT = /^\s*(rad|git|cargo|curl) [a-z]|^(rad:|did:key:|z6Mk)|^[a-z]+\.[a-zA-Z.]+$|# branch\./;

describe('source check', () => {
  it('leaves no Radicle word in any sentence', () => expect(missed(phrases)).toEqual([]));

  it('sends every sentence it swaps through a route that swaps it on screen', () => {
    const swap = swapper(phrases);
    // Strings at the top of a module are read once, so they are said where they are used.
    const stuck = found.filter((f) => f.via === 'plain' && f.inFunction && sentence(f, f.parts.join('')) && swap.text(f.parts.join('\u0001')) !== f.parts.join('\u0001'))
      .map((f) => `${f.file}:${f.line} ${f.parts.join('{}')}`);
    expect(stuck).toEqual([]);
  });

  it('leaves no Radicle word in any text table, in English or Chinese', () => {
    settings.set({ words: 'github' });
    const bad: string[] = [];
    for (const key of allKeys.filter((k) => !k.startsWith('words.'))) {
      for (const lvl of [1, 2, 3, 4, 5]) {
        settings.set({ funnyEn: lvl, funnyYue: lvl });
        const en = tr(key, 'en');
        const zh = tr(key, 'yue');
        if (FORBIDDEN.test(exact(en))) bad.push(`${key}: ${en}`);
        if (CHINESE.test(zh)) bad.push(`${key}: ${zh}`);
      }
    }
    settings.set({ words: 'radicle' });
    expect([...new Set(bad)]).toEqual([]);
  });

  it('keeps every value of a sentence', () => {
    const holes = (s: string) => (s.match(/\{[^{}]*\}/g) ?? []).length;
    expect(phrases.filter((p) => p.source && [p.en, p.zh].flat().some((v) => holes(String(v)) !== holes(p.source!))).map((p) => p.source)).toEqual([]);
  });

  it('names the file and line when a phrase is taken away', () => {
    const where = found.find((f) => f.parts[0] === 'No peers have pushed to this repository yet.')!;
    const without = phrases.filter((p) => p.source !== where.parts[0]);
    expect(missed(without)).toContain(`${where.file}:${where.line} No peers have pushed to this repository yet.`);
  });
});

describe('the setting', () => {
  it('starts with Radicle words and refuses anything else', () => {
    expect(sanitize({}).words).toBe('radicle');
    expect(sanitize({ words: 'gitlab' }).words).toBe('radicle');
    expect(sanitize({ words: 'github' }).words).toBe('github');
  });

  it('never changes a value put into a sentence, whatever it is called', () => {
    const name = 'seed patch node';
    const el = document.createElement('div');
    const draw = () => render(html`<h1 title="Stop seeding">${name}</h1><p>${say`Remove peer remote ${name}?`}</p><code>rad seed</code>`, el);
    settings.set({ words: 'radicle' });
    draw();
    expect(el.textContent).toContain(`Remove peer remote ${name}?`);
    settings.set({ words: 'github' });
    draw();
    expect(el.querySelector('h1')!.textContent).toBe(name);
    expect(el.querySelector('h1')!.title).toBe('Stop mirroring');
    expect(el.querySelector('p')!.textContent).toBe(`Remove contributor remote ${name}?`);
    expect(el.querySelector('code')!.textContent).toBe('rad seed');
    expect(say(name)).toBe(name);
    settings.set({ words: 'radicle' });
  });

  it('has an English and a Chinese honest sentence for each note', () => {
    for (const t of Object.values(truths)) expect([!!t.en, !!t.zh]).toEqual([true, true]);
  });
});

describe('icon names', () => {
  it('are never translated, or the icon would draw as clipped text', () => {
    const out = swapper([]).html(['<md-icon aria-hidden="true">info</md-icon> info'] as readonly string[], (s) => s.replace(/info/g, 'X'));
    expect(out.join('')).toContain('>info</md-icon>');
  });
});
