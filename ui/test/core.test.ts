import { describe, it, expect, beforeEach } from 'vitest';
import { sanitize, scheduledOverrides, defaults } from '../src/settings';
import { validateVocabulary, saveVocabulary, applyVocabulary, clearVocabulary } from '../src/vocab';
import { normaliseRepo, normaliseIssue, normalisePatch, shortId } from '../src/api';
import { toCsv, toMarkdown } from '../src/exports';
import { matcher, newSearch } from '../src/views/search';
import { demo } from '../src/demo';

describe('settings', () => {
  it('keeps good values and repairs bad ones one by one', () => {
    const s = sanitize({ look: 'plain', funnyEn: 99, theme: 'purple', seedColor: 'red' });
    expect(s.look).toBe('plain');
    expect(s.funnyEn).toBe(5);
    expect(s.theme).toBe('system');
    expect(s.seedColor).toBe(defaults.seedColor);
  });
  it('applies a schedule that crosses midnight', () => {
    const rules = [{ id: 'a', key: 'theme' as const, value: 'dark', from: '22:00', to: '06:00', days: [], enabled: true }];
    expect(scheduledOverrides(rules, new Date(2026, 0, 1, 23, 0)).theme).toBe('dark');
    expect(scheduledOverrides(rules, new Date(2026, 0, 1, 3, 0)).theme).toBe('dark');
    expect(scheduledOverrides(rules, new Date(2026, 0, 1, 12, 0)).theme).toBeUndefined();
  });
});

describe('personal wording', () => {
  beforeEach(() => clearVocabulary());
  it('refuses broken files and never applies them partly', () => {
    expect(validateVocabulary('{').ok).toBe(false);
    expect(validateVocabulary('[]').ok).toBe(false);
    expect(validateVocabulary('{"a":"b","a":"c"}').ok).toBe(false);
    expect(validateVocabulary(JSON.stringify({ ['x'.repeat(200)]: 'y' })).ok).toBe(false);
    expect(saveVocabulary('{"repository":}').ok).toBe(false);
    expect(applyVocabulary('Open repository')).toBe('Open repository');
  });
  it('replaces whole words and plurals, and clears back to the original', () => {
    expect(saveVocabulary(JSON.stringify({ entries: { repository: 'vault' } })).ok).toBe(true);
    expect(applyVocabulary('Repository and repositorys')).toBe('Vault and vaults');
    clearVocabulary();
    expect(applyVocabulary('Repository')).toBe('Repository');
  });
});

describe('api normalisers', () => {
  it('reads the radicle-httpd repository shape', () => {
    const r = normaliseRepo(demo.answer('/repos/x'));
    expect(r.name).toBe('demo-garden');
    expect(r.issues.open).toBe(2);
    expect(r.delegates.length).toBe(2);
  });
  it('reads issues and patches', () => {
    const i = normaliseIssue((demo.answer('/repos/x/issues?state=open') as any[])[0]);
    expect(i.discussion.length).toBe(2);
    const p = normalisePatch((demo.answer('/repos/x/patches?state=open') as any[])[0]);
    expect(p.revisions[0].reviews[0].verdict).toBe('accept');
  });
  it('shortens ids', () => {
    expect(shortId('rad:z3gqcJUoA1n9HaHKufZs5FCSGazv5')).toMatch(/^rad:z3gqcJ…/);
  });
});

describe('exports and search', () => {
  it('writes CSV and Markdown', () => {
    expect(toCsv([{ a: 1, b: 'x,y' }])).toBe('a,b\n1,"x,y"');
    expect(toMarkdown([{ a: 1 }])).toContain('| a |');
  });
  it('supports plain and regex search', () => {
    const s = newSearch();
    s.text = 'gar';
    expect(matcher(s).test('demo-garden')).toBe(true);
    s.regex = true; s.text = '^demo-(g|l)';
    expect(matcher(s).test('demo-lantern')).toBe(true);
    s.text = '(';
    expect(matcher(s).error).toBeTruthy();
  });
});
