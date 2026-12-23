// Pure regular-expression work. It runs inside a worker, so a slow pattern can be stopped.
export interface RegexJob { pattern: string; flags: string; texts: string[] }
export interface TextMatch { ranges: [number, number][] }
export interface RegexAnswer { matches: (TextMatch | null)[]; error?: string }

export const FLAGS: [string, string][] = [
  ['i', 'regex.flag.i'], ['g', 'regex.flag.g'], ['m', 'regex.flag.m'], ['s', 'regex.flag.s'], ['u', 'regex.flag.u'],
];
export const MAX_PATTERN = 500;
const MAX_RANGES = 200;

export function cleanFlags(flags: string): string {
  return FLAGS.map(([f]) => f).filter((f) => flags.includes(f)).join('');
}

/** The reason a pattern cannot be used, or undefined when it can. */
export function patternError(pattern: string, flags: string): string | undefined {
  if (pattern.length > MAX_PATTERN) return `The pattern is longer than ${MAX_PATTERN} characters.`;
  try {
    new RegExp(pattern, cleanFlags(flags));
    return undefined;
  } catch (e) {
    return e instanceof Error ? e.message : 'Invalid pattern';
  }
}

export function runRegex(job: RegexJob): RegexAnswer {
  const error = patternError(job.pattern, job.flags);
  if (error) return { matches: job.texts.map(() => null), error };
  const flags = cleanFlags(job.flags);
  const re = new RegExp(job.pattern, flags.includes('g') ? flags : flags + 'g');
  const matches = job.texts.map((text) => {
    const ranges: [number, number][] = [];
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while (ranges.length < MAX_RANGES && (m = re.exec(text))) {
      ranges.push([m.index, m.index + m[0].length]);
      if (!m[0].length) re.lastIndex++;
      if (!flags.includes('g')) break;
    }
    return ranges.length ? { ranges } : null;
  });
  return { matches };
}
