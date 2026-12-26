// Scheduled backups (desktop app): daily or weekly at a quiet moment, saved in a folder of your
// choice on this computer, keeping the newest few. Off until switched on.
import { nothing, type TemplateResult } from 'lit';
import { btn, select, textField } from '../c';
import { card } from './parts';
import { toast, sound } from '../ui';
import { tp } from '../i18n';
import { html } from '../words';

interface Sched { every: 'off' | 'day' | 'week'; folder: string; keep: number; hasPassword: boolean; last: number | null; lastError: string | null; canKeepPassword: boolean }
interface Api { schedule(): Promise<Sched>; set(v: Partial<Sched> & { password?: string }): Promise<{ ok: boolean; error?: string }>; now(): Promise<{ ok: boolean; error?: string; path?: string; skipped?: string }>; pickFolder(): Promise<string | null> }
const api = () => (globalThis as any).materialRadicle?.backups as Api | undefined;
let s: Sched | null = null;
let pw = '';
let busy = false;

export function scheduleCard(update: () => void): TemplateResult | typeof nothing {
  const a = api();
  if (!a) return nothing;
  if (!s) { void a.schedule().then((x) => { s = x; update(); }); return nothing; }
  const set = async (v: Partial<Sched> & { password?: string }) => { const r = await a.set(v); if (!r.ok) toast(r.error ?? '', { tone: 'error' }); s = await a.schedule(); update(); return r.ok; };
  return card(html`<h2 class="md-typescale-title-large">${tp('Back up by itself', '自動備份')}</h2>
    <p class="help">${tp('At a quiet moment, the host makes the same locked backup and this app keeps a copy in the folder you choose. Pick another drive or a cloud folder, so a reinstall cannot take it. The password is kept only locked by Windows.', '喺冇嘢做嗰陣，主機整一樣嘅加密備份，程式喺你揀嘅資料夾留一份。揀另一隻磁碟或者雲端資料夾，重裝都唔會冇咗。密碼只會用 Windows 鎖住保存。')}</p>
    <div class="row">${select(tp('How often', '幾耐一次'), s.every, [['off', tp('Off', '關')], ['day', tp('Every day', '每日')], ['week', tp('Every week', '每星期')]], (v) => void set({ every: v as Sched['every'] }))}
      ${select(tp('Keep the newest', '保留最新'), String(s.keep), [['3', '3'], ['5', '5'], ['10', '10'], ['20', '20']], (v) => void set({ keep: Number(v) }))}</div>
    <div class="row"><span>${s.folder || tp('No folder chosen yet', '未揀資料夾')}</span>${btn(tp('Choose folder', '揀資料夾'), async () => { const f = await a.pickFolder(); if (f) await set({ folder: f }); }, { kind: 'tonal', icon: 'folder_open' })}</div>
    <form class="row" @submit=${(e: Event) => { e.preventDefault(); void set({ password: pw }).then((ok) => { if (ok) { pw = ''; toast(tp('Password kept, locked.', '密碼已經鎖住保存。')); update(); } }); }}>
      ${textField(s.hasPassword ? tp('Change the backup password', '改備份密碼') : tp('Backup password', '備份密碼'), pw, (v) => (pw = v), { type: 'password' })}
      ${btn(tp('Keep password', '保存密碼'), () => void set({ password: pw }).then((ok) => { if (ok) { pw = ''; update(); } }), { kind: 'tonal', icon: 'key' })}</form>
    <p class="help">${tp('Without this password a backup cannot be opened, and nobody can recover it. Write it down somewhere safe.', '冇呢個密碼就開唔到備份，亦冇人可以幫你攞返。記低喺安全嘅地方。')}</p>
    <div class="row">${btn(tp('Back up now', '即刻備份'), async () => { busy = true; update(); const r = await a.now(); busy = false; s = await a.schedule(); toast(r.ok ? tp(`Saved: ${r.path ?? ''}`, `已儲存：${r.path ?? ''}`) : r.error ?? '', { tone: r.ok ? undefined : 'error', timeout: 9000 }); sound(r.ok ? 'success' : 'error'); update(); }, { kind: 'text', icon: 'backup', disabled: busy || !s.folder || !s.hasPassword })}
      <span class="help">${busy ? tp('Backing up…', '備份緊…') : s.last ? tp(`Last backup: ${new Date(s.last).toLocaleString()}`, `上次備份：${new Date(s.last).toLocaleString()}`) : tp('No scheduled backup yet.', '未有自動備份。')}</span></div>
    ${s.lastError ? html`<p class="error">${s.lastError}</p>` : nothing}`, 'backup-schedule');
}
