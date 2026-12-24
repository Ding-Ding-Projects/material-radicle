// The few big moments, and the mark that travels between nodes. They report something that really
// happened, take no clicks or focus, and leave on their own. Failure looks different from success.
import { play, timing } from './play';

export type Moment = 'merged' | 'published' | 'online' | 'account' | 'failed';

const NS = 'http://www.w3.org/2000/svg';
const ART: Record<Moment, string[]> = {
  merged: ['M14 10 C14 40 48 40 48 62 L48 90', 'M82 10 C82 40 48 40 48 62'],
  published: ['M48 78 L48 20', 'M24 44 L48 20 L72 44'],
  online: ['M28 68 A28 28 0 0 1 68 68', 'M14 54 A48 48 0 0 1 82 54', 'M47 82 L49 82'],
  account: ['M48 14 A18 18 0 1 0 48.1 14', 'M20 88 C20 58 76 58 76 88'],
  failed: ['M22 22 L74 74', 'M74 22 L52 44'],
};

export function moment(kind: Moment, words: string): void {
  if (typeof document === 'undefined') return;
  document.querySelector('.mr-moment')?.remove();
  const el = document.createElement('div');
  el.className = `mr-moment is-${kind}`;
  // The toast already says it aloud; this is the picture of it.
  el.setAttribute('aria-hidden', 'true');
  const card = el.appendChild(document.createElement('div'));
  const art = card.appendChild(document.createElementNS(NS, 'svg'));
  art.setAttribute('viewBox', '0 0 96 96');
  for (const d of ART[kind]) {
    const path = art.appendChild(document.createElementNS(NS, 'path'));
    path.setAttribute('d', d);
    path.setAttribute('pathLength', '1');
  }
  card.appendChild(document.createElement('strong')).textContent = words;
  document.body.append(el);
  const t = timing('result');
  if (t) {
    const enter = kind === 'failed'
      ? [{ transform: 'translateX(0)', opacity: 0 }, { transform: 'translateX(-14px)', opacity: 1, offset: 0.25 }, { transform: 'translateX(12px)', offset: 0.45 }, { transform: 'translateX(-6px)', offset: 0.65 }, { transform: 'none', opacity: 1 }]
      : [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }];
    play(card, 'result', enter, { duration: t.duration * 0.6, easing: kind === 'failed' ? 'ease-out' : t.easing });
    // Lines are drawn by their dash offset, the one thing here that is not a transform or opacity.
    art.querySelectorAll('path').forEach((p, i) => play(p, 'result', [{ strokeDasharray: '1', strokeDashoffset: '1' }, { strokeDasharray: '1', strokeDashoffset: '0' }], { delay: t.duration * 0.25 + i * 90, easing: 'ease-out' }));
  }
  setTimeout(() => el.remove(), 2600);
}

/** A sync, fetch or push that worked: a dot goes from one end to the other. */
export function travelMark(direction: 'out' | 'in', here: string, there: string): void {
  if (typeof document === 'undefined') return;
  const t = timing('travel');
  if (!t) return;
  document.querySelector('.mr-travel')?.remove();
  const el = document.createElement('div');
  el.className = 'mr-travel';
  el.setAttribute('aria-hidden', 'true');
  const [a, wire, b] = ['span', 'i', 'span'].map((tag) => el.appendChild(document.createElement(tag)));
  a.textContent = here;
  b.textContent = there;
  const dot = wire.appendChild(document.createElement('b'));
  document.body.append(el);
  const [start, end] = direction === 'out' ? ['0', '108px'] : ['108px', '0'];
  // The dot stays where it arrived until the mark leaves.
  dot.style.transform = `translateX(${end})`;
  play(dot, 'travel', [{ transform: `translateX(${start})` }, { transform: `translateX(${end})` }], { done: () => setTimeout(() => el.remove(), 500) });
}
