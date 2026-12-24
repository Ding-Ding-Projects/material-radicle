// The password strength meter for storage disks. The score is a rough guess of how many tries a
// determined attacker needs, with the usual shortcuts (common words, runs, repeats) taken off. It
// never leaves the page and the password is not stored.

export interface Strength { score: 0 | 1 | 2 | 3 | 4; bits: number; seconds: number }

const COMMON = ['password', 'passw0rd', 'qwerty', 'azerty', 'letmein', 'welcome', 'admin', 'iloveyou', 'monkey', 'dragon', 'football', 'baseball', 'sunshine', 'princess', 'master', 'shadow', 'secret', 'trustno1', 'abc123', 'login', 'hello', 'freedom', 'whatever', 'starwars', 'radicle', 'material', 'storage'];
const RUNS = ['abcdefghijklmnopqrstuvwxyz', '01234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

/** Tries an attacker gets per second against this format: PBKDF2 with 600000 rounds is slow. */
export const GUESSES_PER_SECOND = 1e6;

export function strength(pw: string): Strength {
  if (!pw) return { score: 0, bits: 0, seconds: 0 };
  let pool = 0;
  if (/[a-z]/.test(pw)) pool += 26;
  if (/[A-Z]/.test(pw)) pool += 26;
  if (/[0-9]/.test(pw)) pool += 10;
  if (/[^A-Za-z0-9]/.test(pw)) pool += 33;
  const chars = [...pw];
  let length = chars.length;
  const lower = pw.toLowerCase();
  // A common word counts as a handful of characters, not one per letter.
  for (const w of COMMON) if (lower.includes(w)) length -= w.length - 2;
  for (const run of RUNS) for (let n = run.length; n >= 4; n--) for (let i = 0; i + n <= run.length; i++) if (lower.includes(run.slice(i, i + n))) { length -= n - 2; i = run.length; n = 0; }
  // Repeated characters ("aaaa") add little.
  length -= (pw.match(/(.)\1{2,}/gu) ?? []).reduce((s, m) => s + [...m].length - 2, 0);
  length = Math.max(1, Math.min(length, new Set(chars).size * 3));
  const bits = Math.round(Math.log2(Math.max(pool, 2)) * length);
  const seconds = 2 ** Math.max(0, bits - 1) / GUESSES_PER_SECOND;
  const score = (bits < 30 ? 1 : bits < 45 ? 2 : bits < 64 ? 3 : 4) as Strength['score'];
  return { score, bits, seconds };
}

const YEAR = 365.25 * 86_400;
const UNIVERSE = 13.8e9 * YEAR;

/** How long guessing would take, in plain words. */
export function guessTime(seconds: number, tp: (en: string, yue: string) => string): string {
  if (seconds < 1) return tp('Guessed in under a second', '一秒都唔使就估到');
  if (seconds >= UNIVERSE) return tp('Longer than the age of the universe to guess', '要估過宇宙年齡咁耐');
  const steps: [number, string, string][] = [[YEAR * 1e6, 'million years', '百萬年'], [YEAR, 'years', '年'], [86_400, 'days', '日'], [3600, 'hours', '個鐘'], [60, 'minutes', '分鐘'], [1, 'seconds', '秒']];
  for (const [unit, en, yue] of steps) if (seconds >= unit) {
    const n = Math.round(seconds / unit);
    return tp(`About ${n.toLocaleString('en')} ${en} to guess`, `大約要 ${n.toLocaleString('en')} ${yue}先估到`);
  }
  return tp('Guessed in seconds', '幾秒就估到');
}

export const FACES = ['🔒', '😱', '😬', '🙂', '🦾'] as const;
export const COLOURS = ['var(--md-sys-color-on-surface-variant)', '#c62828', '#ef6c00', '#2e7d32', '#6a1b9a'] as const;
/** The weakest score a disk can be made with. */
export const MIN_SCORE = 2;
export const MIN_LENGTH = 8;
