// First-run setup: choose where the data comes from, a look and a language, then start.
import { phone } from './phone';
import { nothing } from 'lit';
import { settings } from './settings';
import { btn, select, textField, toggle } from './c';
import { refresh } from './load';
import { t, tf } from './i18n';
import { openModal, Modal } from './modal';
import { api } from './api';
import { bridgeAvailable, canAct, resetBridgeCache } from './bridge';
import { toast } from './ui';
import { wordsStep } from './views/words-setting';
import { html } from './words';
import { setupPanel } from './setup';
import { startTour } from './records/tour';

/** Asks the node and the host, and says what really answered. */
async function checkHost(): Promise<string[]> {
  const lines: string[] = [];
  try { await api.root(); lines.push(t('ob.check.node.ok')); } catch (e) { lines.push(`${t('ob.check.node.bad')} ${e instanceof Error ? e.message : ''}`); }
  resetBridgeCache();
  await bridgeAvailable();
  lines.push(canAct() ? t('ob.check.host.ok') : t('ob.check.host.bad'));
  return lines;
}

export function startOnboarding(): void {
  // Closing the window half way keeps the place.
  let step = settings.get().setupStep;
  let checked: string[] = [];
  let checking = false;
  const redraw = (m: Modal) => () => m.redraw();
  let finished = false;
  openModal((m) => {
    const s = settings.get();
    const update = redraw(m);
    const steps = [
      { title: t('ob.welcome'), body: html`<p>${t('ob.welcome.body')}</p>` },
      { title: t('ob.data'), body: html`${setupPanel(update)}
        ${textField(t('set.api'), s.apiBase, (v) => settings.set({ apiBase: v.trim() }), { supporting: t('ob.data.hint') })}
        ${toggle(t('set.demo'), s.demo, (v) => { settings.set({ demo: v }); update(); }, t('set.demo.help'))}
        <div class="row">${btn(t('ob.check'), () => { checking = true; update(); void checkHost().then((l) => { checked = l; checking = false; update(); }); }, { kind: 'tonal', icon: 'network_check', disabled: checking, why: t('ob.checking') })}</div>
        <ul role="status">${checked.map((l) => html`<li>${l}</li>`)}</ul>` },
      { title: t('ob.look'), body: html`
        ${select(t('set.look'), s.look, [['modern', t('set.look.modern')], ['plain', t('set.look.plain')]], (v) => { settings.set({ look: v as any }); update(); })}
        ${select(t('set.language'), s.language, [['en', 'English'], ['yue', '廣東話'], ['both', 'Both · 雙語']], (v) => { settings.set({ language: v as any }); update(); })}` },
      { title: t('words.ob.title'), body: wordsStep(s.words, update), next: t(`words.ob.continue.${s.words}`) },
      { title: t('ob.done'), body: html`<p>${t('ob.done.body')}</p>` },
    ].filter((x) => !phone() || x.title !== t('ob.data')); // a phone gets its data from the Hosts page
    step = Math.min(Math.max(step, 0), steps.length - 1);
    const cur = steps[step];
    const last = step === steps.length - 1;
    return html`<p class="muted">${tf('ob.step', { step: step + 1, of: steps.length })}</p>
      <h2 class="md-typescale-headline-small">${cur.title}</h2>${cur.body}
      <div class="row">${step > 0 ? btn(t('ob.back'), () => { step--; settings.set({ setupStep: step }); update(); }, { kind: 'text' }) : nothing}
        ${last ? nothing : btn(t('ob.skip'), () => m.close(), { kind: 'text' })}
        ${btn(last ? t('ob.start') : ('next' in cur && cur.next) || t('ob.next'), () => { if (last) { finished = true; m.close(); } else { step++; settings.set({ setupStep: step }); update(); } }, { important: true })}</div>`;
  }, { label: t('ob.welcome'), className: 'onboarding', onClose: () => {
    settings.set({ onboarded: true, ...(finished ? { setupStep: 0 } : {}) });
    refresh();
    if (finished && !settings.get().tourDone) toast(t('tour.offer'), { action: t('tour.take'), onAction: () => startTour(0), timeout: 12000 });
  } });
}
