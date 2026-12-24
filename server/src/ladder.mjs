// Small games that end a waiting period early. Winning clears the wait and nothing else: it never
// signs anyone in and never gives more attempts than waiting would. Every question is made and
// graded here, each with a one-use id that is spent before the answer is looked at.
export const MAX_SKIPS = 3;
export const SKIP_WINDOW = 3600_000;
export const CHALLENGE_LIFE = 120_000;
export const MOLE_ROUND = 12_000;
export const MOLES = 10;
export const MOLES_TO_WIN = 6;

export const DISHES = [
  { id: 'har-gow', icon: '🦐', en: 'Shrimp dumpling', yue: '蝦餃' },
  { id: 'siu-mai', icon: '🥟', en: 'Pork and shrimp open dumpling', yue: '燒賣' },
  { id: 'char-siu-bao', icon: '🍞', en: 'Barbecue pork bun', yue: '叉燒包' },
  { id: 'egg-tart', icon: '🥧', en: 'Egg tart', yue: '蛋撻' },
  { id: 'cheung-fun', icon: '🍜', en: 'Rice noodle roll', yue: '腸粉' },
  { id: 'lo-mai-gai', icon: '🍃', en: 'Sticky rice in lotus leaf', yue: '糯米雞' },
];

const randomBytes = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
const secureRandom = () => new DataView(randomBytes(4).buffer).getUint32(0) / 2 ** 32;
const newNonce = () => [...randomBytes(16)].map((b) => b.toString(16).padStart(2, '0')).join('');

export function createLadder({ now = Date.now, random = secureRandom } = {}) {
  const players = new Map();
  const int = (n) => Math.floor(random() * n);
  const shuffle = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function player(key, school) {
    let p = players.get(key);
    if (!p) {
      if (players.size > 2000) players.delete(players.keys().next().value);
      p = { level: school ? 'sums' : 'dish', wrong: 0, skips: [], open: null };
      players.set(key, p);
    }
    if (school && p.level === 'dish') p.level = 'sums';
    return p;
  }
  const recent = (p) => (p.skips = p.skips.filter((t) => now() - t < SKIP_WINDOW));

  function makeSums(count) {
    return Array.from({ length: count }, () => {
      const a = 2 + int(8), b = 2 + int(8), kind = int(3);
      return kind === 0 ? { text: `${a} + ${b}`, answer: a + b } : kind === 1 ? { text: `${a + b} - ${a}`, answer: b } : { text: `${a} × ${b}`, answer: a * b };
    });
  }

  /** The next challenge for this player, or why there is none. */
  function start(key, { school = false } = {}) {
    const p = player(key, school);
    if (recent(p).length >= MAX_SKIPS) return { level: 'clock', reason: 'budget', skipsLeft: 0 };
    if (p.level === 'clock') return { level: 'clock', reason: 'lost', skipsLeft: MAX_SKIPS - p.skips.length };
    const nonce = newNonce();
    const base = { level: p.level, nonce, expires: now() + CHALLENGE_LIFE, skipsLeft: MAX_SKIPS - p.skips.length };
    if (p.level === 'dish') {
      const choices = shuffle(DISHES).slice(0, 4);
      const answer = choices[int(4)];
      p.open = { nonce, expires: base.expires, grade: (a) => a === answer.id };
      return { ...base, picture: answer.icon, choices: shuffle(choices).map(({ id, en, yue }) => ({ id, en, yue })) };
    }
    if (p.level === 'sums') {
      const sums = makeSums(10);
      p.open = { nonce, expires: base.expires, grade: (a) => Array.isArray(a) && a.length === 10 && sums.every((s, i) => String(a[i]).trim() === String(s.answer)) };
      return { ...base, sums: sums.map((s) => s.text) };
    }
    const started = now();
    const slot = MOLE_ROUND / MOLES;
    const moles = Array.from({ length: MOLES }, (_, i) => ({ cell: int(9), from: Math.round(i * slot), to: Math.round(i * slot + slot) }));
    p.open = {
      nonce, expires: started + MOLE_ROUND + CHALLENGE_LIFE,
      earliest: started + MOLE_ROUND,
      grade: (hits) => {
        if (!Array.isArray(hits) || hits.length > 100) return false;
        const found = new Set();
        for (const h of hits) moles.forEach((m, i) => { if (h && h.cell === m.cell && h.at >= m.from && h.at < m.to) found.add(i); });
        return found.size >= MOLES_TO_WIN;
      },
    };
    return { ...base, expires: p.open.expires, moles, duration: MOLE_ROUND, need: MOLES_TO_WIN };
  }

  /** Grades one answer. The id is spent whatever the outcome. */
  function answer(key, nonce, value) {
    const p = players.get(key);
    const open = p?.open;
    if (!open || open.nonce !== nonce) return { ok: false, cleared: false, error: 'That question was already used. Take a new one.' };
    p.open = null;
    if (now() > open.expires) return { ok: false, cleared: false, error: 'That question ran out of time. Take a new one.' };
    if (open.earliest && now() < open.earliest) return { ok: false, cleared: false, error: 'The round was not over yet, so it does not count.' };
    if (recent(p).length >= MAX_SKIPS) return { ok: false, cleared: false, error: 'No more skips this hour. Please wait for the clock.' };
    if (open.grade(value)) {
      p.skips.push(now());
      p.level = 'dish';
      p.wrong = 0;
      return { ok: true, cleared: true, skipsLeft: MAX_SKIPS - p.skips.length };
    }
    p.wrong += 1;
    if (p.level === 'dish' && p.wrong >= 5) { p.level = 'sums'; p.wrong = 0; }
    else if (p.level === 'sums') { p.level = 'mole'; p.wrong = 0; }
    else if (p.level === 'mole') { p.level = 'clock'; }
    return { ok: true, cleared: false, level: p.level };
  }

  /** A new waiting period: the games are offered from the start again, the hourly limit stays. */
  function newLockout(key) { const p = players.get(key); if (p && p.level === 'clock') p.level = 'dish'; }

  return { start, answer, newLockout };
}
