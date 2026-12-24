import { describe, it, expect } from 'vitest';
import { filterOptions } from '../src/select-box';
import '../src/select-box';

const OPTS = [{ value: 'en', label: 'English' }, { value: 'yue', label: '廣東話' }, { value: 'both', label: 'Both · 雙語', hint: 'side by side' }];

describe('mr-select', () => {
  it('filters by plain text, case-insensitively, and treats symbols as text', () => {
    expect(filterOptions(OPTS, 'eng', false).list.map((o) => o.value)).toEqual(['en']);
    expect(filterOptions(OPTS, '.', false).list).toEqual([]);
    expect(filterOptions(OPTS, 'side', false).list.map((o) => o.value)).toEqual(['both']);
  });
  it('filters by regex and reports a broken pattern without losing the list', () => {
    expect(filterOptions(OPTS, '^(en|yue)$', true).list.map((o) => o.value)).toEqual(['en', 'yue']);
    const bad = filterOptions(OPTS, '(', true);
    expect(bad.error).toBeTruthy();
    expect(bad.list).toHaveLength(3);
  });
  it('opens with a search bar and regex switch, picks with the keyboard and fires change', async () => {
    const el = document.createElement('mr-select') as any;
    el.setAttribute('label', 'Language');
    document.body.append(el);
    el.options = OPTS;
    el.value = 'en';
    let changed = '';
    el.addEventListener('change', () => { changed = el.value; });
    el.open();
    const pop = [...document.body.children].find((n) => n.shadowRoot?.querySelector('.pop')) as HTMLElement;
    const input = pop.shadowRoot!.querySelector('input')!;
    expect(pop.shadowRoot!.querySelector('.rx')!.getAttribute('aria-pressed')).toBe('false');
    input.value = 'both';
    input.dispatchEvent(new Event('input'));
    expect(pop.shadowRoot!.querySelectorAll('[role="option"]')).toHaveLength(1);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(changed).toBe('both');
    expect(el.hasAttribute('open')).toBe(false);
    expect(el.getAttribute('id')).toBeNull();
  });
  it('shows the words its page passes in', () => {
    const el = document.createElement('mr-select') as any;
    document.body.append(el);
    el.options = OPTS;
    el.words = { search: '搜尋', choose: '請揀', regex: '正規表示式', bad: '用唔到', nothing: '冇符合', choices: (n: number) => `${n} 個選項`, match: (n: number, total: number) => `${n}/${total}` };
    el.open();
    const pop = [...document.body.children].filter((n) => n.shadowRoot?.querySelector('.pop')).pop() as HTMLElement;
    const input = pop.shadowRoot!.querySelector('input')!;
    expect(input.getAttribute('placeholder')).toBe('搜尋');
    expect(pop.shadowRoot!.textContent).toContain('3 個選項');
    input.value = 'zzz';
    input.dispatchEvent(new Event('input'));
    expect(pop.shadowRoot!.textContent).toContain('冇符合');
    el.close(false);
  });
});
