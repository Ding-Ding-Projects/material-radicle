// The games that end a wait early, for both the sign-in wait (graded by the host) and a toy lock
// (graded here). Winning only ends the waiting.
import { html, nothing, TemplateResult } from 'lit';
import type { Challenge, Graded } from '../../../server/src/ladder.mjs';
import { tp } from '../i18n';
import { settings } from '../settings';

export interface GameClient { start(): Promise<Challenge | null>; answer(nonce: string, value: unknown): Promise<Graded | null> }

/** The sign-in wait on a web host, graded by the host. */
export const hostGameClient = (base: string): GameClient => {
  const post = async (body: unknown) => {
    try {
      const res = await fetch(`${base}/auth/game`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      return res.ok ? await res.json() : null;
    } catch { return null; }
  };
  return {
    start: async () => (await post({ school: settings.get().schoolMode }))?.challenge ?? null,
    answer: (nonce, answer) => post({ nonce, answer }),
  };
};

export function createGame(client: GameClient, redraw: () => void, onCleared: () => void) {
  let challenge: Challenge | null = null;
  let note = '';
  let sums: string[] = [];
  let hits: { cell: number; at: number }[] = [];
  let startedAt = 0, now = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  const stop = () => { clearInterval(timer); timer = undefined; };

  async function next() {
    stop();
    const c = await client.start();
    challenge = c;
    if (!c) note = tp('The games are not available here. Please wait for the clock.', '呢度玩唔到，請等時間過。');
    sums = []; hits = []; startedAt = 0;
    redraw();
  }
  async function send(value: unknown) {
    const nonce = challenge?.nonce;
    if (!nonce) return;
    stop();
    challenge = null;
    const r = await client.answer(nonce, value);
    if (!r) { note = tp('The host did not answer.', '主機冇回應。'); redraw(); return; }
    if (r.cleared) { note = tp('Right. The wait is over, so try signing in again. This did not sign you in.', '答啱。唔使再等，可以再試；但呢個唔會幫你登入。'); redraw(); onCleared(); return; }
    note = r.error ?? tp('Not quite. Here is another one.', '差少少，再嚟一條。');
    await next();
  }
  const round = () => {
    startedAt = performance.now(); now = 0;
    timer = setInterval(() => {
      now = performance.now() - startedAt;
      if (now >= challenge!.duration!) { const done = hits; setTimeout(() => void send(done), 100); stop(); }
      redraw();
    }, 100);
    redraw();
  };

  function view(): TemplateResult {
    const c = challenge;
    return html`<div class="game"><p role="status">${note}</p>
      ${!c ? html`<button class="plain-btn" @click=${() => { note = ''; void next(); }}>${tp('Play to skip the wait', '玩個遊戲唔使等')}</button>`
      : c.level === 'clock' ? html`<p>${c.reason === 'budget' ? tp('No more skips this hour. Please wait for the clock.', '今個鐘冇得再跳，請等時間過。') : tp('That was the last game. Please wait for the clock.', '最後一個遊戲玩完，請等時間過。')}</p>`
      : c.level === 'dish' ? html`<p>${tp('Which dish is this?', '呢碟係乜嘢點心？')} <span class="dish" role="img" aria-label=${tp('a picture of the dish', '點心圖')}>${c.picture}</span></p>
          <div class="row">${c.choices!.map((d) => html`<button class="plain-btn" @click=${() => void send(d.id)}>${tp(d.en, d.yue)}</button>`)}</div>`
      : c.level === 'sums' ? html`<p>${tp('Ten easy sums. All ten must be right.', '十條簡單數，要全部啱。')}</p>
          <form class="sums" @submit=${(e: Event) => { e.preventDefault(); void send(c.sums!.map((_, i) => sums[i] ?? '')); }}>${c.sums!.map((q, i) => html`<label>${q} = <input inputmode="numeric" size="4" .value=${sums[i] ?? ''} @input=${(e: Event) => { sums[i] = (e.target as HTMLInputElement).value; }}></label>`)}<button class="plain-btn" type="submit">${tp('Check', '對答案')}</button></form>`
      : html`<p>${tp(`Tap the mole each time it shows. Catch ${c.need}.`, `地鼠一出就撳，撳中 ${c.need} 隻。`)}</p>
          ${startedAt ? html`<div class="moles">${Array.from({ length: 9 }, (_, cell) => { const up = c.moles!.some((m) => m.cell === cell && now >= m.from && now < m.to); return html`<button aria-label=${up ? tp(`Mole in square ${cell + 1}`, `第 ${cell + 1} 格有地鼠`) : tp(`Square ${cell + 1}`, `第 ${cell + 1} 格`)} @click=${() => hits.push({ cell, at: Math.floor(performance.now() - startedAt) })}>${up ? '🐹' : ''}</button>`; })}</div>
            <progress max=${c.duration!} .value=${now}></progress>` : html`<button class="plain-btn" @click=${round}>${tp('Start the round', '開始')}</button>`}`}
      ${c && c.level !== 'clock' ? html`<p class="help">${tp(`Skips left this hour: ${c.skipsLeft}`, `今個鐘仲可以跳 ${c.skipsLeft} 次`)}</p>` : nothing}</div>`;
  }
  return { view, stop };
}
