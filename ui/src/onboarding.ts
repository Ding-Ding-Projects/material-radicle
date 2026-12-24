// First-run setup: choose where the data comes from, a look and a language, then start.
import { nothing } from 'lit';
import { settings } from './settings';
import { btn, select, textField, toggle } from './c';
import { refresh } from './load';
import { t, tf } from './i18n';
import { openModal, Modal } from './modal';
import { wordsStep } from './views/words-setting';
import { html } from './words';
import { setupPanel } from './setup';

export function startOnboarding(): void {
  let step = 0;
  const redraw = (m: Modal) => () => m.redraw();
  openModal((m) => {
    const s = settings.get();
    const update = redraw(m);
    const steps = [
      { title: t('ob.welcome'), body: html`<p>${t('ob.welcome.body')}</p>` },
      { title: t('ob.data'), body: html`${setupPanel(update)}
        ${textField(t('set.api'), s.apiBase, (v) => settings.set({ apiBase: v.trim() }), { supporting: t('ob.data.hint') })}
        ${toggle(t('set.demo'), s.demo, (v) => { settings.set({ demo: v }); update(); }, t('set.demo.help'))}` },
      { title: t('ob.look'), body: html`
        ${select(t('set.look'), s.look, [['modern', t('set.look.modern')], ['plain', t('set.look.plain')]], (v) => { settings.set({ look: v as any }); update(); })}
        ${select(t('set.language'), s.language, [['en', 'English'], ['yue', '廣東話'], ['both', 'Both · 雙語']], (v) => { settings.set({ language: v as any }); update(); })}` },
      { title: t('words.ob.title'), body: wordsStep(s.words, update), next: t(`words.ob.continue.${s.words}`) },
      { title: t('ob.done'), body: html`<p>${t('ob.done.body')}</p>` },
    ];
    const cur = steps[step];
    const last = step === steps.length - 1;
    return html`<p class="muted">${tf('ob.step', { step: step + 1, of: steps.length })}</p>
      <h2 class="md-typescale-headline-small">${cur.title}</h2>${cur.body}
      <div class="row">${step > 0 ? btn(t('ob.back'), () => { step--; update(); }, { kind: 'text' }) : nothing}
        ${last ? nothing : btn(t('ob.skip'), () => m.close(), { kind: 'text' })}
        ${btn(last ? t('ob.start') : ('next' in cur && cur.next) || t('ob.next'), () => { if (last) m.close(); else { step++; update(); } }, { important: true })}</div>`;
  }, { label: t('ob.welcome'), className: 'onboarding', onClose: () => { settings.set({ onboarded: true }); refresh(); } });
}
