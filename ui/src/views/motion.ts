// The animation and transition editor: every kind of movement the app has, each with its own
// switch, length, delay, stagger, curve and strength, plus profiles that can be saved and shared.
import { html, nothing, svg } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { settings } from '../settings';
import { t, tf } from '../i18n';
import { btn, toggle, plain } from '../c';
import { toast, record, sound, confirm } from '../ui';
import { download } from '../exports';
import { reducedMotion } from '../theme';
import { pageHeader } from './parts';
import { KINDS, Kind, KindPrefs, MotionPrefs, CURVES, PROFILES, Profile, Curve, kindPrefs, shipped, profileKinds, exportMotion, parseMotion, DEFAULT_MOTION } from '../motion-model';

let kind: Kind = 'page';
let playing = 0;
let newName = '';

export function saveMotion(patch: Partial<MotionPrefs>, what: string): void {
  settings.set({ motion: { ...settings.get().motion, ...patch } });
  record('setting', what);
}

/** A hand change to one kind; the profile is then the person's own. */
export function tune(k: Kind, patch: Partial<KindPrefs>): void {
  const m = settings.get().motion;
  saveMotion({ profile: 'custom', kinds: { ...m.kinds, [k]: { ...kindPrefs(m, k), ...patch } } }, `motion ${k}`);
}

export function useProfile(name: string): void {
  const m = settings.get().motion;
  const mine = m.saved.find((s) => s.name === name);
  if ((PROFILES as readonly string[]).includes(name)) saveMotion({ profile: name, kinds: profileKinds(name as Profile) }, `motion profile ${name}`);
  else if (mine) saveMotion({ profile: name, kinds: structuredClone(mine.kinds) }, `motion profile ${name}`);
}

export function saveOwnProfile(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 40 || trimmed === 'custom' || (PROFILES as readonly string[]).includes(trimmed)) return false;
  const m = settings.get().motion;
  const kinds = Object.fromEntries(KINDS.map((k) => [k, kindPrefs(m, k)]));
  saveMotion({ profile: trimmed, saved: [...m.saved.filter((s) => s.name !== trimmed), { name: trimmed, kinds }].slice(-20) }, 'motion profile saved');
  return true;
}

/** Why nothing moves right now, if something other than this page is stopping it. */
export function stoppedBy(): string | undefined {
  const s = settings.effective();
  if (s.adhd.lowStimulation) return 'motion.stop.low';
  if (s.reducedMotion === 'on') return 'motion.stop.app';
  if (s.motion.on && reducedMotion(s)) return 'motion.stop.os';
  return undefined;
}

function curveGraph([x1, y1, x2, y2]: Curve) {
  const x = (v: number) => 10 + v * 100;
  const y = (v: number) => 110 - v * 60;
  return html`<svg class="curve" viewBox="0 0 120 180" role="img" aria-label=${tf('motion.curve.graph', { x1, y1, x2, y2 })}>
    ${svg`<path class="guide" d="M10 110 L${x(x1)} ${y(y1)} M110 50 L${x(x2)} ${y(y2)}"></path><path class="line" d="M10 110 C ${x(x1)} ${y(y1)}, ${x(x2)} ${y(y2)}, 110 50"></path>`}</svg>`;
}

function number(label: string, value: number, min: number, max: number, step: number, unit: string, onChange: (v: number) => void) {
  return html`<label class="motion-num"><span>${label}</span><input type="range" min=${min} max=${max} step=${step} .value=${String(value)} @change=${(e: Event) => onChange(Number((e.target as HTMLInputElement).value))}><output>${value}${unit}</output></label>`;
}

export function motionView(update: () => void) {
  const s = settings.get();
  const m = s.motion;
  const p = kindPrefs(m, kind);
  const stop = stoppedBy();
  const change = (patch: Partial<KindPrefs>) => { tune(kind, patch); playing++; update(); };
  const names = [...PROFILES.map((n) => [n, t(`motion.profile.${n}`)]), ...m.saved.map((x) => [x.name, x.name])];
  return html`<div class="motion-page">${pageHeader(t('motion.title'), t('motion.about'), html`
      <label class="file-btn">${t('motion.import')}<input type="file" accept="application/json,.json" @change=${async (e: Event) => {
        const input = e.target as HTMLInputElement;
        const f = input.files?.[0];
        if (!f) return;
        const read = parseMotion(await f.text());
        input.value = '';
        if (!read) { sound('invalid'); toast(t('motion.import.failed'), { tone: 'error' }); return; }
        saveMotion(read, 'motion imported');
        toast(t('motion.import.done'));
      }}></label>
      ${btn(t('motion.export'), () => download('material-radicle-motion.json', exportMotion(settings.get().motion), 'application/json'), { kind: 'outlined', icon: 'download' })}
      ${btn(t('motion.resetAll'), async () => { if (await confirm(t('motion.resetAll'), t('motion.resetAll.lost'), t('motion.resetAll'))) { saveMotion({ ...DEFAULT_MOTION }, 'motion reset'); update(); } }, { kind: 'text', icon: 'undo' })}
      <a class="pill" href="#/settings/appearance">${t('motion.back')}</a>`)}
    ${stop ? html`<p class="motion-stop" role="status">${t(stop)}</p>` : nothing}
    <section class="settings-panel motion-global">
      ${toggle(t('motion.all'), m.on, (on) => { saveMotion({ on }, 'motion all'); update(); }, t('motion.all.help'))}
      <label class="motion-num"><span>${t('set.motionSpeed')}</span><input type="range" min="0.5" max="2" step="0.1" .value=${String(s.motionSpeed)} @change=${(e: Event) => settings.set({ motionSpeed: Number((e.target as HTMLInputElement).value) })}><output>${s.motionSpeed}x</output></label>
      <div class="chip-row" role="group" aria-label=${t('motion.profiles')}>${names.map(([id, label]) => html`<button type="button" class="pill" aria-pressed=${String(m.profile === id)} @click=${() => { useProfile(id); playing++; update(); }}>${label}</button>`)}${m.profile === 'custom' ? html`<span class="pill is-on">${t('motion.profile.custom')}</span>` : nothing}</div>
    </section>
    <div class="motion-layout">
      <ul class="settings-panel motion-kinds" aria-label=${t('motion.kinds')}>${KINDS.map((k) => {
        const kp = kindPrefs(m, k);
        return html`<li><button type="button" data-kind=${k} aria-pressed=${String(k === kind)} @click=${() => { kind = k; playing++; update(); }}><span>${t(`motion.kind.${k}`)}</span><span class="muted">${kp.on ? `${kp.duration} ms` : t('value.off')}</span></button></li>`;
      })}</ul>
      <section class="settings-panel motion-edit" aria-label=${t(`motion.kind.${kind}`)}>
        <header><h2>${t(`motion.kind.${kind}`)}</h2>${btn(t('motion.resetKind'), () => { const { [kind]: _gone, ...rest } = settings.get().motion.kinds; saveMotion({ kinds: rest }, `motion reset ${kind}`); playing++; update(); }, { kind: 'text', icon: 'undo' })}</header>
        <p class="help">${t(`motion.kind.${kind}.help`)}</p>
        ${toggle(t('motion.enabled'), p.on, (on) => change({ on }))}
        <div class="motion-stage">${keyed(`${kind}-${playing}`, html`<div class="motion-demo demo-${kind}"><span></span><span></span><span></span></div>`)}</div>
        <div class="row">${btn(t('motion.play'), () => { playing++; update(); }, { kind: 'tonal', icon: 'replay' })}</div>
        ${number(t('motion.duration'), p.duration, 50, kind === 'shine' || kind === 'pulses' || kind === 'progress' ? 6000 : 1500, 10, ' ms', (duration) => change({ duration }))}
        ${number(t('motion.delay'), p.delay, 0, 1000, 10, ' ms', (delay) => change({ delay }))}
        ${number(t('motion.stagger'), p.stagger, 0, 200, 5, ' ms', (stagger) => change({ stagger }))}
        ${number(t('motion.amount'), p.amount, 0, 2, 0.1, 'x', (amount) => change({ amount }))}
        <div class="chip-row" role="group" aria-label=${t('motion.curve')}>${(Object.keys(CURVES) as (keyof typeof CURVES)[]).map((c) => html`<button type="button" class="pill" aria-pressed=${String(CURVES[c].join() === p.curve.join())} @click=${() => change({ curve: [...CURVES[c]] as Curve })}>${t(`motion.curve.${c}`)}</button>`)}</div>
        <div class="curve-edit">${plain() ? nothing : curveGraph(p.curve)}<div class="curve-points">${(['x1', 'y1', 'x2', 'y2'] as const).map((name, n) => html`<label><span>${name}</span><input class="field" type="number" step="0.05" min=${n % 2 ? -1 : 0} max=${n % 2 ? 2 : 1} .value=${String(p.curve[n])} @change=${(e: Event) => { const curve = [...p.curve] as Curve; curve[n] = Number((e.target as HTMLInputElement).value); change({ curve }); }}></label>`)}</div></div>
        <p class="help">${JSON.stringify(p) === JSON.stringify(shipped(kind)) ? t('motion.isShipped') : t('motion.isYours')}</p>
        <div class="row"><input class="field" type="text" maxlength="40" aria-label=${t('motion.name')} placeholder=${t('motion.name')} data-no-draft .value=${newName} @input=${(e: Event) => { newName = (e.target as HTMLInputElement).value; }}>
          ${btn(t('motion.save'), () => { if (saveOwnProfile(newName)) { newName = ''; toast(t('motion.saved')); update(); } else toast(t('motion.name.bad'), { tone: 'error' }); }, { kind: 'tonal', icon: 'save' })}</div>
      </section>
    </div></div>`;
}
