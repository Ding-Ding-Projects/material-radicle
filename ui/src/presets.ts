// Start points for editors that would otherwise open blank. Each one says exactly what it fills in,
// never silently replaces text, is written to the history, and can be undone.
import { TemplateResult } from 'lit';
import { html } from './words';
import { t, tf } from './i18n';
import { btn } from './c';
import { dialog, toast, record } from './ui';

export interface Preset { id: string; values: Record<string, string> }

export const PRESETS = {
  issue: [
    { id: 'bug', values: { title: 'Something does not work: ', description: '## What I did\n\n## What I expected\n\n## What happened instead\n', labels: 'bug' } },
    { id: 'idea', values: { title: '', description: '## The problem\n\n## What would help\n', labels: 'idea' } },
    { id: 'question', values: { title: '', description: '', labels: 'question' } },
  ],
  commit: [
    { id: 'fix', values: { message: 'Fix \n\nWhat was wrong:\n\nWhat changes:\n' } },
    { id: 'feature', values: { message: 'Add \n\nWhy:\n\nHow to check:\n' } },
    { id: 'docs', values: { message: 'Docs: \n' } },
  ],
  tag: [
    { id: 'release', values: { note: 'Release\n\nChanges since the last tag:\n\n- \n' } },
  ],
  pattern: [
    { id: 'oid', values: { pattern: '\\b[0-9a-f]{7,40}\\b' } },
    { id: 'rid', values: { pattern: 'rad:z[1-9A-HJ-NP-Za-km-z]{20,}' } },
    { id: 'todo', values: { pattern: '\\b(TODO|FIXME)\\b' } },
  ],
} satisfies Record<string, Preset[]>;

export type PresetSet = keyof typeof PRESETS;

/** The text already there, with the start point added below it field by field. */
export function addBelow(before: Record<string, string>, values: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(values).map(([k, v]) => {
    const old = before[k] ?? '';
    if (!old.trim()) return [k, v];
    if (k === 'title') return [k, old];
    if (k === 'labels') return [k, [...new Set(`${old},${v}`.split(',').map((x) => x.trim()).filter(Boolean))].join(', ')];
    return [k, v.trim() ? `${old.trimEnd()}\n\n${v}` : old];
  }));
}

const used: Partial<Record<PresetSet, { before: Record<string, string>; after: Record<string, string> }>> = {};
const same = (a: Record<string, string>, b: Record<string, string>) => Object.keys(b).every((k) => (a[k] ?? '') === b[k]);

/** `read` returns the editor's current text, `write` replaces it. */
export async function applyPreset(set: PresetSet, preset: Preset, read: () => Record<string, string>, write: (v: Record<string, string>) => void): Promise<void> {
  const before = { ...read() };
  const name = t(`preset.${set}.${preset.id}`);
  const written = Object.keys(preset.values).some((k) => before[k]?.trim() && before[k] !== preset.values[k]);
  let next: Record<string, string> = preset.values;
  if (written) {
    // Two patterns cannot be stacked: the lines between them would become part of the pattern.
    const below = set === 'pattern' ? [] : [{ label: t('preset.below'), value: 'below' }];
    const choice = await dialog(t('preset.replaceTitle'), tf('preset.replaceBody', { name }), [
      { label: t('preset.keep'), value: 'keep' }, ...below, { label: t('preset.replace'), value: 'replace', primary: true },
    ]);
    if (choice === 'below') next = addBelow(before, preset.values);
    else if (choice !== 'replace') return;
  }
  used[set] = { before, after: { ...before, ...next } };
  write(next);
  record('preset', `${set}: ${preset.id}`);
  toast(tf('preset.used', { name }));
}

export function presetBar(set: PresetSet, read: () => Record<string, string>, write: (v: Record<string, string>) => void): TemplateResult {
  // Offered only while the text is still what the start point wrote. Anything typed since, or
  // another form of the same kind, must not be overwritten.
  const last = used[set] && same(read(), used[set]!.after) ? used[set] : undefined;
  return html`<div class="preset-bar" role="group" aria-label=${t('preset.from')}>
    <span class="preset-title">${t('preset.from')}</span>
    ${(PRESETS[set] as Preset[]).map((p) => html`<span class="preset">${btn(t(`preset.${set}.${p.id}`), () => applyPreset(set, p, read, write), { kind: 'outlined' })}<small>${t(`preset.${set}.${p.id}.what`)}</small></span>`)}
    ${last ? btn(t('preset.undo'), () => { write(last.before); delete used[set]; record('preset', `${set}: undone`); toast(t('preset.undone')); }, { kind: 'text', icon: 'undo' }) : ''}
  </div>`;
}
