// "Did you clean the mess yet?" A small note after some hours of use. It never takes focus.
import { render } from 'lit';
import { html } from '../words';
import { settings, Settings } from '../settings';
import { notifications } from '../notifications';
import { t } from '../i18n';
import { sound, toast } from '../ui';

const HOUR = 3_600_000;

export function quietNow(s: Settings, now: number): boolean {
  if (!s.tidyQuiet) return false;
  const h = new Date(now).getHours();
  return h >= 22 || h < 8;
}

/** Whether the reminder is due. The first one comes after the interval of use, then at most once
 *  per interval, and the times are saved so restarts and other windows count too. */
export function due(s: Settings, now: number, busy: boolean): boolean {
  if (!s.tidy || busy || quietNow(s, now) || !s.tidySince) return false;
  return now - (s.lastCleanReminder || s.tidySince) >= s.tidyHours * HOUR;
}

let note: HTMLElement | null = null;
/** The note leaves by itself; the line in the notification centre stays. */
export const NOTE_MS = 20_000;
let leaving: ReturnType<typeof setTimeout> | undefined;
const hide = () => { clearTimeout(leaving); note?.remove(); note = null; };

export function showTidy(now = Date.now()): void {
  settings.set({ lastCleanReminder: now });
  const message = t('clean.reminder.product');
  const detail = t('clean.reminder.expectations');
  notifications.add({ source: 'reminder', tone: 'info', title: message, detail } as any);
  hide();
  note = document.createElement('aside');
  note.className = 'tidy-note';
  note.setAttribute('role', 'status');
  render(html`<p><strong>${message}</strong></p><p>${detail}</p><div class="row">
    <button type="button" class="plain-btn" @click=${() => { hide(); toast(t('tidy.thanks')); }}>${t('tidy.cleaned')}</button>
    <button type="button" class="plain-btn" @click=${() => { settings.set({ lastCleanReminder: Date.now(), tidyHours: settings.get().tidyHours }); hide(); }}>${t('tidy.later')}</button>
    <button type="button" class="plain-btn" @click=${() => { settings.set({ tidy: false }); hide(); toast(t('tidy.off')); }}>${t('tidy.turnOff')}</button></div>`, note);
  document.body.append(note);
  // Not while the person is pointing at it or has the keyboard in it.
  const leave = () => { if (note?.matches(':hover, :focus-within')) leaving = setTimeout(leave, NOTE_MS); else hide(); };
  leaving = setTimeout(leave, NOTE_MS);
  if (!settings.effective().adhd.lowStimulation) sound('open');
}

let timer: ReturnType<typeof setInterval> | undefined;
export function startTidy(): void {
  if (timer) return;
  if (!settings.get().tidySince) settings.set({ tidySince: Date.now() });
  timer = setInterval(() => {
    const busy = !!note || !!document.querySelector('.scrim') || !!document.fullscreenElement || document.visibilityState === 'hidden';
    if (due(settings.effective(), Date.now(), busy)) showTidy();
  }, 60_000);
}
