import { nothing } from 'lit';
import { html } from '../words';
import { settings, Settings, ScheduleRule, RULE_KEYS } from '../settings';
import { btn, toggle, select } from '../c';
import { t, tf, tp } from '../i18n';
import { record, sound, formatTime, toast } from '../ui';
import { vault, vaultKind } from '../personal/vault';
import { outcomeOf, refreshSources, tokenId, saveToken } from '../personal/schedule-sources';

type Key = ScheduleRule['key'];
const VALUES: Partial<Record<Key, string[]>> = {
  look: ['modern', 'plain'], theme: ['system', 'light', 'dark'], language: ['en', 'yue', 'both'], density: ['comfortable', 'compact'], reducedMotion: ['system', 'on', 'off'],
};
const FIRST: Record<Key, string> = { look: 'plain', theme: 'dark', language: 'en', density: 'compact', reducedMotion: 'on', seedColor: '#006a6a', fontScale: '1.2', displayName: 'Material Radicle' };
const keyName = (k: Key) => ({ look: t('set.look'), theme: t('set.theme'), language: t('set.language'), density: t('set.density'), seedColor: t('set.colour'), reducedMotion: t('set.motion'), fontScale: t('set.textSize'), displayName: t('set.appName') })[k];
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const toMin = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3));

/** The parts of one day a rule covers, as percentages, for the time bar. */
export const bars = (from: string, to: string): [number, number][] => {
  const a = toMin(from) / 14.4, b = toMin(to) / 14.4;
  return b > a ? [[a, b - a]] : [[a, 100 - a], [0, b]];
};

export function schedules(s: Settings, update: () => void) {
  const rules = s.schedules.filter((r) => !(s.schoolMode && r.key === 'language'));
  const all = s.schedules;
  const save = (list: ScheduleRule[]) => { settings.set({ schedules: list }); record('setting', 'schedule'); sound('toggle'); void refreshSources(update); update(); };
  const edit = (id: string, patch: Partial<ScheduleRule>) => save(all.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const move = (id: string, by: number) => { const list = [...all]; const i = list.findIndex((x) => x.id === id), j = i + by; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; save(list); };
  const days = [0, 1, 2, 3, 4, 5, 6].map((n) => t(`day.${n}`));
  const text = (label: string, value: string, set: (v: string) => void, type = 'text', placeholder = '') => html`<label class="plain-field"><span>${label}</span><input type=${type} placeholder=${placeholder} .value=${value} @change=${(e: Event) => set((e.target as HTMLInputElement).value)}></label>`;
  return html`<p class="help">${tp("Times follow this computer's clock, including daylight saving changes. When two rules cover the same moment, the lower one in this list wins. Equal start and end times mean the whole day.", '時間跟呢部機個鐘，夏令時間都一樣。兩條規則撞時間，清單下面嗰條贏。開始同結束一樣即係全日。')}</p>
    ${rules.map((r, i) => {
      const outcome = outcomeOf(r);
      return html`<fieldset class="schedule-rule"><legend>${r.name || `${tp('Rule', '規則')} ${i + 1}`}</legend>
      ${text(tp('Name', '名'), r.name ?? '', (v) => edit(r.id, { name: v.slice(0, 60) }))}
      ${select(t('set.schedules.setting'), r.key, RULE_KEYS.filter((k) => !(s.schoolMode && k === 'language')).map((k) => [k, keyName(k)] as [string, string]), (v) => edit(r.id, { key: v as Key, value: FIRST[v as Key] }))}
      ${VALUES[r.key] ? select(t('set.schedules.value'), r.value, VALUES[r.key]!.map((v) => [v, v] as [string, string]), (v) => edit(r.id, { value: v }))
        : text(t('set.schedules.value'), r.value, (v) => edit(r.id, { value: v.slice(0, 60) }), r.key === 'seedColor' ? 'color' : r.key === 'fontScale' ? 'number' : 'text')}
      ${text(t('set.schedules.from'), r.from, (v) => v && edit(r.id, { from: v }), 'time')}
      ${text(t('set.schedules.to'), r.to, (v) => v && edit(r.id, { to: v }), 'time')}
      <div class="time-bar" role="img" aria-label=${`${r.from} – ${r.to}`}>${bars(r.from, r.to).map(([left, width]) => html`<span style=${`left:${left}%;width:${width}%`}></span>`)}</div>
      ${text(tp('From date (optional)', '開始日期（可以留空）'), r.startDate ?? '', (v) => edit(r.id, { startDate: v }), 'date')}
      ${text(tp('To date (optional)', '結束日期（可以留空）'), r.endDate ?? '', (v) => edit(r.id, { endDate: v }), 'date')}
      <fieldset class="days"><legend>${t('set.schedules.days')}</legend>${days.map((d, n) => html`<label><input type="checkbox" .checked=${r.days.includes(n)} @change=${(e: Event) => edit(r.id, { days: (e.target as HTMLInputElement).checked ? [...r.days, n] : r.days.filter((y) => y !== n) })}> ${d}</label>`)}</fieldset>
      ${select(tp('Also needs', '另外要'), r.source ?? 'time', [['time', tp('Nothing, just the times', '淨係睇時間')], ['api', tp('A web address that says yes', '一個網址話得')], ['ha', tp('A Home Assistant switch', 'Home Assistant 開關')]], (v) => edit(r.id, { source: v as ScheduleRule['source'] }))}
      ${r.source === 'api' ? html`${text(tp('HTTPS address', 'HTTPS 網址'), r.url ?? '', (v) => edit(r.id, { url: v.trim() }), 'url', 'https://example.org/on.json')}<p class="help">${tp('It must answer {"version":1,"active":true}. A "value" text may override the value above.', '要回 {"version":1,"active":true}。可以用 "value" 蓋過上面個值。')}</p>` : nothing}
      ${r.source === 'ha' ? html`${text(tp('Home Assistant address', 'Home Assistant 網址'), r.url ?? '', (v) => edit(r.id, { url: v.trim() }), 'url', 'http://homeassistant.local:8123')}
        ${text(tp('Entity', '實體'), r.entity ?? '', (v) => edit(r.id, { entity: v.trim() }), 'text', 'input_boolean.evening')}
        ${text(tp('Access token', '存取金鑰'), '', (v) => { if (v) void saveToken(r, v).then((ok) => { if (!ok) toast(tp('The token was not saved. Type the Home Assistant address first.', '金鑰冇儲到，要先打 Home Assistant 網址。'), { tone: 'error' }); return refreshSources(update); }); }, 'password', tp('saved tokens are never shown', '儲咗就唔會再顯示'))}
        <p class="help">${vaultKind() === 'os' ? tp('The token is encrypted by the operating system.', '金鑰由作業系統加密。') : tp('In a browser the token is kept in browser storage, encrypted with a browser key, and Home Assistant must allow this page (CORS).', '喺瀏覽器，金鑰用瀏覽器密匙加密存放，而且 Home Assistant 要准呢頁讀（CORS）。')}</p>` : nothing}
      ${r.source && r.source !== 'time' ? html`<p role="status" class=${outcome?.error ? 'regex-error' : 'help'}>${!outcome ? tp('Not read yet.', '未讀。') : outcome.error ? `${tp('Failed, so the saved setting stays', '讀唔到，沿用原本設定')}: ${outcome.error}` : `${outcome.on ? tp('Says yes', '話得') : tp('Says no', '話唔得')} · ${formatTime(outcome.at)}`}</p>` : nothing}
      ${toggle(t('set.schedules.on'), r.enabled, (v) => edit(r.id, { enabled: v }))}
      <div class="row">${btn(tp('Move up', '上移'), () => move(r.id, -1), { kind: 'text' })}${btn(tp('Move down', '下移'), () => move(r.id, 1), { kind: 'text' })}
      ${btn(t('set.schedules.remove'), () => { void vault().remove(tokenId(r.id)); save(all.filter((x) => x.id !== r.id)); }, { kind: 'text', icon: 'delete' })}</div>
    </fieldset>`;
    })}
    ${btn(t('set.schedules.add'), () => save([...all, { id: newId(), key: 'theme', value: 'dark', from: '19:00', to: '07:00', days: [], enabled: true }]), { kind: 'tonal', icon: 'add' })}`;
}
