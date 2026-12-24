// The first screen: where should it run, grouped, with what the chosen one makes beside it.
// An unavailable choice opens a screen that says what was checked and how to fix it.
import { html, nothing } from 'lit';
import { GROUPS, lookOf, badgeOf } from '../format.mjs';
import { api, state, draw, go, tr, tx, icon, badge, button, facts, head, stepBar, screen, spacer, safely, toast, open, focusHeading } from '../common.mjs';

export function provenance() {
  const when = state.info.source?.committed;
  return `${tr('version')} ${state.info.version ?? '?'} · ${when ? `${tr('updated')} ${new Date(when).toLocaleString('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZoneName: 'short' })}` : tr('updatedUnknown')}`;
}

export const pickedTarget = () => {
  const list = state.targets ?? [];
  return list.find((t) => t.id === state.picked) ?? list.find((t) => t.available) ?? list[0];
};

function row(t, picked) {
  const [key, tone, name] = badgeOf(t);
  return html`<label class="opt target ${picked ? 'on' : ''}">
    <input type="radio" name="target" .checked=${picked} @change=${() => { state.picked = t.id; draw(); }}>
    <span class="ticon">${icon(lookOf(t).icon)}</span>
    <span class="opt-text"><span class="opt-title">${tx(t.title)}</span><span class="muted second">${tx(t.summary)}</span></span>
    ${badge(typeof key === 'string' ? tr(key) : tx(key), tone, name)}</label>`;
}

export function targetScreen(start) {
  const picked = pickedTarget();
  const list = state.targets;
  const groups = GROUPS.map((g) => [g, (list ?? []).filter((t) => lookOf(t).group === g)]).filter(([, items]) => items.length);
  const body = html`<p class="provenance muted narrow-only">${provenance()}</p>
    ${list === null ? html`<p role="status">${tr('checking')}</p><div class="progress busy" role="progressbar" aria-label=${tr('checking')}><i></i></div>` : groups.map(([g, items]) => html`
      <fieldset class="group"><legend>${tr(`group_${g}`)}</legend><div class="list">${items.map((t) => row(t, t.id === picked?.id))}</div></fieldset>`)}`;
  const side = picked ? html`<section><h2>${tx(picked.title)}</h2><p>${tx(picked.summary)}</p></section>
    <section><h2>${tr('beforeYou')}</h2><p>${tx(picked.why)}</p>${picked.facts?.length ? facts(picked.facts.map(([k, v]) => [tx(k), tx(v)])) : nothing}</section>` : nothing;
  const next = () => (picked.available ? start(picked.id) : go(`missing/${picked.id}`));
  return screen({
    top: html`${stepBar(0)}${head(tr('chooseTarget'))}`,
    body, side,
    foot: html`${button(tr('checkAgain'), { kind: 'text', icon: 'refresh', on: () => detect() })}${spacer()}
      ${picked ? button(picked.available ? tr('continueWith', picked.title) : tr('seeNeeded'), { kind: 'filled', on: next }) : nothing}`,
  });
}

export async function detect() {
  state.targets = null;
  draw();
  state.targets = (await safely(() => api.targets())) ?? [];
  draw();
}

export function missingScreen(t) {
  if (!t) return screen({ top: head(tr('chooseTarget')), body: html`<p role="status">${tr('checking')}</p>`, foot: button(tr('back'), { kind: 'text', icon: 'arrow_back', on: () => go('home') }) });
  const others = (state.targets ?? []).filter((o) => o.available && o.id !== t.id && lookOf(o).group === 'here');
  const fix = t.fix ? () => safely(async () => { const done = await api.call(t.id, t.fix.call, {}); toast(tx(done?.message)); }) : null;
  return screen({
    top: html`${stepBar(1)}${head(tr(t.available ? 'readyNow' : t.unbuilt ? 'unbuiltTitle' : 'notReadyTitle', t.title), tr('nothingChanged'))}`,
    body: html`<section><h2>${tr('whatChecked')}</h2><p>${tx(t.why)}</p>${t.facts?.length ? facts(t.facts.map(([k, v]) => [tx(k), tx(v)])) : nothing}</section>
      <section><h2>${tr('fixIt')}</h2><p>${tr(t.unbuilt ? 'fixUnbuilt' : t.fix ? 'fixWithButton' : t.link ? 'fixWithLink' : 'fixByHand')}</p></section>`,
    side: others.length ? html`<section><h2>${tr('otherWay')}</h2><div class="stack">${others.map((o) => button(tr('useInstead', o.title), { kind: 'outlined', on: () => { state.picked = o.id; go('home'); focusHeading(); } }))}</div></section>` : nothing,
    foot: html`${button(tr('back'), { kind: 'text', icon: 'arrow_back', on: () => go('home') })}${spacer()}
      ${t.link ? button(tr('learnMore'), { kind: 'outlined', icon: 'open_in_new', on: () => open(t.link) }) : nothing}
      ${t.unbuilt ? nothing : button(tr('checkAgain'), { kind: fix ? 'outlined' : 'filled', icon: 'refresh', on: detect })}
      ${fix ? button(tx(t.fix.label), { kind: 'filled', icon: 'play_arrow', on: fix }) : nothing}`,
  });
}
