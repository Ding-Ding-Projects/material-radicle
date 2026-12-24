import { settings, Settings, ScheduleRule } from '../settings';
import { btn, toggle, select, textField } from '../c';
import { t, tf } from '../i18n';
import { record, sound } from '../ui';
import { html } from '../words';

const VALUES: Record<ScheduleRule['key'], string[]> = {
  look: ['modern', 'plain'], theme: ['system', 'light', 'dark'], language: ['en', 'yue', 'both'], density: ['comfortable', 'compact'],
};
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function schedules(s: Settings, update: () => void) {
  const rules = s.schedules;
  const save = (list: ScheduleRule[]) => { settings.set({ schedules: list }); record('setting', 'schedule'); sound('toggle'); update(); };
  const edit = (i: number, patch: Partial<ScheduleRule>) => save(rules.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const days = [0, 1, 2, 3, 4, 5, 6].map((n) => t(`day.${n}`));
  return html`<p class="help">${tf('set.schedules.intro', { zone: Intl.DateTimeFormat().resolvedOptions().timeZone })}</p>
    ${rules.map((r, i) => html`<div class="schedule-rule">
      ${select(t('set.schedules.setting'), r.key, [['look', t('set.look')], ['theme', t('set.theme')], ['language', t('set.language')], ['density', t('set.density')]], (v) => edit(i, { key: v as ScheduleRule['key'], value: VALUES[v as ScheduleRule['key']][0] }))}
      ${select(t('set.schedules.value'), r.value, VALUES[r.key].map((v) => [v, v] as [string, string]), (v) => edit(i, { value: v }))}
      <label class="plain-field"><span>${t('set.schedules.from')}</span><input type="time" .value=${r.from} @change=${(e: Event) => edit(i, { from: (e.target as HTMLInputElement).value })}></label>
      <label class="plain-field"><span>${t('set.schedules.to')}</span><input type="time" .value=${r.to} @change=${(e: Event) => edit(i, { to: (e.target as HTMLInputElement).value })}></label>
      <fieldset class="days"><legend>${t('set.schedules.days')}</legend>${days.map((d, n) => html`<label><input type="checkbox" .checked=${r.days.includes(n)} @change=${(e: Event) => edit(i, { days: (e.target as HTMLInputElement).checked ? [...r.days, n] : r.days.filter((y) => y !== n) })}> ${d}</label>`)}</fieldset>
      ${toggle(t('set.schedules.on'), r.enabled, (v) => edit(i, { enabled: v }))}
      ${btn(t('set.schedules.remove'), () => save(rules.filter((_, j) => j !== i)), { kind: 'text', icon: 'delete' })}
    </div>`)}
    ${btn(t('set.schedules.add'), () => save([...rules, { id: newId(), key: 'theme', value: 'dark', from: '19:00', to: '07:00', days: [], enabled: true }]), { kind: 'tonal', icon: 'add' })}`;
}
