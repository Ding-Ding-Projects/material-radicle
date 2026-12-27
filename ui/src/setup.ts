// "Set up now" in the desktop app. The work happens in the main process (desktop/src/setup.mjs);
// this shows the offer wherever Radicle is missing, the progress, and what went wrong.
import { html, nothing, TemplateResult } from 'lit';
import { isDemo } from './api';
import { canAct, capabilities, checked, resetBridgeCache, WHY_NO_BRIDGE, WHY_OUTDATED } from './bridge';
import { btn, progress, setWayOut } from './c';
import type { Outcome } from './hosts';
import { t } from './i18n';
import { refresh } from './load';
import { sound, toast } from './ui';
import { jobs } from './jobs';
import { bi } from './views/github/l';

interface Setup { run(): Promise<Outcome>; onProgress(fn: (line: string) => void): () => void }
const desktopSetup = () => (globalThis as any).materialRadicle?.setup as Setup | undefined;

let running = false;
let line = '';
let failure = '';
let alsoDraw: () => void = () => {};
/** Draws the page again and keeps everything it has loaded. */
const redraw = () => { refresh('setup:'); alsoDraw(); };

/** Whether setup could help: the desktop app, with an answer from the host that says no. */
const needed = () => Boolean(desktopSetup()) && !isDemo() && (running || (checked() && (!canAct() || Boolean(capabilities().outdated))));
/** What is missing: the sentence, the button and its icon. */
function offer(): [string, string, string] {
  if (capabilities().outdated) return ['setup.outdated', 'setup.update', 'upgrade'];
  return capabilities().state === 'signed-out' ? ['setup.signIn', 'setup.finish', 'login'] : ['setup.needed', 'setup.start', 'rocket_launch'];
}

export async function startSetup(): Promise<boolean> {
  const setup = desktopSetup();
  if (!setup || running) return false;
  running = true; failure = ''; line = t('setup.starting');
  redraw();
  const stop = setup.onProgress((l) => { line = l; redraw(); });
  const r = await setup.run().catch((e): Outcome => ({ ok: false, error: String(e) }));
  stop();
  running = false;
  if (r.ok) { toast(r.message ?? ''); sound('success'); } else { failure = r.error ?? ''; sound('error'); }
  resetBridgeCache();
  refresh();
  alsoDraw();
  return r.ok;
}

/** Says that the host is too old for an action, with the update in the same message; then `again`. */
export function offerHostUpdate(message: string, again: () => void): void {
  if (!desktopSetup()) { toast(message, { tone: 'error', timeout: 10000 }); return; }
  toast(message, {
    tone: 'error', timeout: 60_000, action: t('setup.update'),
    onAction: () => { toast(t('setup.starting')); void startSetup().then((ok) => { if (ok) again(); else if (failure) toast(failure, { tone: 'error', timeout: 15000 }); }); },
    extra: html`<label><input type="checkbox" .checked=${autoUpdateOn()} @change=${(e: Event) => setAutoUpdate((e.target as HTMLInputElement).checked)}> ${bi('Update the host by itself from now on', '以後主機自己更新')}</label>`,
  });
}

// Automatic host updates. On by default: an older host is updated by itself at a quiet moment,
// at most once every six hours, so a failed update is not tried again and again. "Not now" waits a day.
const AUTO = 'mr.hostAutoUpdate';
const TRIED = 'mr.hostUpdateTried';
const SNOOZE = 'mr.hostUpdateSnooze';
const stored = (k: string): number => Number(localStorage.getItem(k) ?? 0) || 0;
export const autoUpdateOn = (): boolean => localStorage.getItem(AUTO) !== 'off';
export function setAutoUpdate(on: boolean): void { localStorage.setItem(AUTO, on ? 'on' : 'off'); alsoDraw(); refresh('setup:'); }
/** What the automatic update waits for, or '' when it can start now. */
export function updateWaitsFor(): string {
  const busy = jobs.running();
  if (busy.length) return `${busy.length} action${busy.length === 1 ? '' : 's'} still running (${busy.map((j) => j.title).slice(0, 2).join(', ')})`;
  return '';
}
function maybeAutoUpdate(): void {
  if (running || !autoUpdateOn() || !capabilities().outdated || !desktopSetup()) return;
  const now = Date.now();
  if (now < stored(SNOOZE) || now - stored(TRIED) < 6 * 3_600_000 || updateWaitsFor()) return;
  localStorage.setItem(TRIED, String(now));
  queueMicrotask(() => void startSetup());
}

export function setupBanner(): TemplateResult | typeof nothing {
  if (!needed()) return nothing;
  maybeAutoUpdate();
  if (running) return html`<div class="setup-banner" aria-busy="true"><p role="status">${line}</p><div class="setup-bar">${progress()}</div></div>`;
  const [text, button, icon] = offer();
  const outdated = capabilities().outdated;
  const waits = outdated && autoUpdateOn() ? updateWaitsFor() : '';
  return html`<div class="setup-banner ${failure ? 'failed' : ''}" role=${failure ? 'alert' : 'note'}><p>${failure || t(text)}${waits ? html` <small>${bi('Updates by itself once nothing is running:', '冇嘢行緊就會自己更新：')} ${waits}.</small>` : nothing}</p>${btn(t(button), () => void startSetup(), { icon, important: true })}
    ${outdated ? btn(bi('Not now', '遲啲先'), () => { localStorage.setItem(SNOOZE, String(Date.now() + 86_400_000)); alsoDraw(); refresh('setup:'); }, { kind: 'text' }) : nothing}
    ${outdated ? html`<label class="plainpick"><input type="checkbox" .checked=${autoUpdateOn()} @change=${(e: Event) => setAutoUpdate((e.target as HTMLInputElement).checked)}> ${bi('Update the host by itself', '主機自己更新')}</label>` : nothing}</div>`;
}

/** The same offer inside the first-run window, which draws itself. */
export function setupPanel(draw: () => void): TemplateResult | typeof nothing {
  alsoDraw = draw;
  return setupBanner();
}

setWayOut((why) => desktopSetup() && !running && (why === WHY_OUTDATED || (why === WHY_NO_BRIDGE && !canAct()))
  ? html` <button type="button" class="text-btn" @click=${() => void startSetup()}>${t(offer()[1])}</button>` : nothing);
