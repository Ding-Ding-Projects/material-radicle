import { describe, it, expect } from 'vitest';
import { parseStatus, parseLog, lanes, parseBlame } from '../src/views/git';

describe('git view parsers', () => {
  it('reads porcelain v2 status', () => {
    const s = parseStatus('# branch.oid abc\n# branch.head main\n# branch.upstream rad/main\n# branch.ab +2 -1\n1 M. N... 100644 100644 100644 a b src/a.rs\n? notes.txt\n');
    expect(s.branch).toBe('main');
    expect(s.ahead).toBe(2);
    expect(s.behind).toBe(1);
    expect(s.files.map((f) => f.path)).toEqual(['src/a.rs', 'notes.txt']);
    expect(s.files[1].untracked).toBe(true);
  });
  it('puts a side branch in its own lane', () => {
    const log = parseLog(['m\x1fa b\x1fA\x1fa@x\x1f3\x1fHEAD -> main\x1fMerge', 'b\x1fc\x1fB\x1fb@x\x1f2\x1f\x1fside', 'a\x1fc\x1fA\x1fa@x\x1f2\x1f\x1fmain work', 'c\x1f\x1fC\x1fc@x\x1f1\x1f\x1froot'].join('\n'));
    const l = lanes(log);
    expect(l[0].lane).toBe(0);
    expect(new Set(l.slice(1, 3).map((x) => x.lane)).size).toBe(2);
  });
  it('reads blame', () => {
    const rows = parseBlame('0123456789012345678901234567890123456789 1 1 1\nauthor Ann\n\thello\n');
    expect(rows[0]).toEqual({ oid: '0123456789012345678901234567890123456789', author: 'Ann', line: 'hello' });
  });
});
