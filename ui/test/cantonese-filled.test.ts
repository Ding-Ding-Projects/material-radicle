// Sentences that reach a dialog or a toast with their values already in them.
import { describe, expect, it } from 'vitest';
import { inCantonese } from '../src/cantonese';
import { jobName } from '../src/words';
import { settings } from '../src/settings';

describe('Cantonese for finished sentences', () => {
  it('finds the entry with holes and keeps the values', () => {
    expect(inCantonese('Delete branch feature/a?')).toBe('刪除分支 feature/a？');
    expect(inCantonese('Cannot turn PNG into PDF.')).toBe('PNG 轉唔到做 PDF。');
  });
  it('leaves text it has no entry for', () => {
    expect(inCantonese('fatal: not a git repository')).toBe('fatal: not a git repository');
  });
  it('says what happened to a job in Cantonese and keeps the job name', () => {
    settings.set({ language: 'yue' });
    expect(jobName('node-inventory finished')).toBe('node-inventory 做完');
    expect(jobName('Could not load /repos')).toBe('載唔到 /repos');
    settings.set({ language: 'en' });
    expect(jobName('node-inventory finished')).toBe('node-inventory finished');
  });
});
