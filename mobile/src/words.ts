// "This computer" in the shared app means two things. On a phone it is the phone where something
// stays or is chosen, and the host where the work is done.
const PHONE: RegExp[] = [
  /(files from|one from|chosen from|signed in on|stays on|kept on|outside|opened on|language on|missing on|only on|follow|anyone with) (this computer)/gi,
  /(this computer)(?=['’]s (?:time|clock|operating system))/gi,
];
const FIXED: [string, string][] = [
  ['Where your node actions run: this computer, or another Material Radicle host.', 'The Material Radicle hosts this phone can use. Your node actions run on the one in use.'],
  ['你啲節點動作喺邊度行：呢部電腦，定另一部 Material Radicle 主機。', '呢部電話用得嘅 Material Radicle 主機。節點動作喺用緊嗰部度行。'],
  ['so the name you typed stays on this computer', 'so the name you typed stays on your host'],
  ['由呢部電腦加檔', '由呢部電話加檔'], ['呢部電腦', '你部主機'], ['喺呢部機加密', '喺你部主機加密'], ['只會留喺呢部機', '只會留喺你部主機'], ['喺呢部機嘅名', '喺主機嘅名'], ['呢部機冇呢個名', '主機冇呢個名'], ['由呢部機移除', '由主機移除'], ['呢部機讀唔到', '主機讀唔到'],
];
/** The phone has a Storage of its own, so the disks on the host are called what they are. */
const TITLES: Record<string, string> = {
  'You opened this page from another address. If the host runs on a different computer than this one, you can switch this one off at any time: the answer below is about the host.': 'This answer is about your host. Your phone can be off at any time.',
  '你係用另一個地址開呢版。如果主機行喺第二部電腦，呢部機幾時熄都得；下面個答案講嘅係主機。': '下面個答案講嘅係你部主機。電話幾時熄都得。',
  'Encrypted storage': 'Encrypted disks on the host', '加密儲存': '主機上嘅加密磁碟' };
const like = (was: string, now: string) => (was[0] === 'T' ? now[0].toUpperCase() + now.slice(1) : now);
export function phoneWording(text: string): string {
  let out = TITLES[text] ?? text;
  if (!/this computer|呢部/i.test(out)) return out;
  for (const [a, b] of FIXED) out = out.split(a).join(b);
  for (const re of PHONE) out = out.replace(re, (all: string) => all.replace(/this computer/i, (m) => like(m, 'this phone')));
  return out.replace(/\bthis computer\b/gi, (m) => like(m, 'your host'));
}
