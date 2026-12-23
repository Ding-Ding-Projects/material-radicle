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

export async function startSetup(): Promise<void> {
  const setup = desktopSetup();
  if (!setup || running) return;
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
}

export function setupBanner(): TemplateResult | typeof nothing {
  if (!needed()) return nothing;
  if (running) return html`<div class="setup-banner" aria-busy="true"><p role="status">${line}</p><div class="setup-bar">${progress()}</div></div>`;
  const [text, button, icon] = offer();
  return html`<div class="setup-banner ${failure ? 'failed' : ''}" role=${failure ? 'alert' : 'note'}><p>${failure || t(text)}</p>${btn(t(button), () => void startSetup(), { icon, important: true })}</div>`;
}

/** The same offer inside the first-run window, which draws itself. */
export function setupPanel(draw: () => void): TemplateResult | typeof nothing {
  alsoDraw = draw;
  return setupBanner();
}

setWayOut((why) => desktopSetup() && !running && (why === WHY_OUTDATED || (why === WHY_NO_BRIDGE && !canAct()))
  ? html` <button type="button" class="text-btn" @click=${() => void startSetup()}>${t(offer()[1])}</button>` : nothing);
