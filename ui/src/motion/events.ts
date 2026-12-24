// What to show when the host reports that something big really happened, or failed.
import { say } from '../words';
import { moment, Moment, travelMark } from './moment';

const BIG: Record<string, [Moment, string]> = { 'patch-merge': ['merged', 'Merged'], publish: ['published', 'Published'], 'node-start': ['online', 'Online now'] };
const BETWEEN: Record<string, 'in' | 'out'> = { sync: 'in', 'git-fetch': 'in', 'git-pull': 'in', clone: 'in', 'git-push': 'out', 'git-push-current': 'out', 'git-push-patch': 'out' };

/** changed is the host's word on whether anything happened; unknown shows no travel. */
export function reported(op: string, ok: boolean, changed?: boolean): void {
  const big = BIG[op];
  if (big) { if (!ok || changed !== false) moment(ok ? big[0] : 'failed', say(ok ? big[1] : 'That did not work')); }
  // A clone that worked has always brought something over.
  else if (ok && BETWEEN[op] && (changed || op === 'clone')) travelMark(BETWEEN[op], say('This computer'), say('Network'));
}
