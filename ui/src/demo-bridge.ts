// Answers for host actions while demo data is on. Reading actions return sample output that is
// clearly sample data; anything that would change something says so and changes nothing.
import type { BridgeOp, BridgeResult } from './bridge';

type Answer = (op: any) => string;
const samples = new Map<string, Answer>();

/** Registers sample output for one reading action, for example registerDemo('git-status', () => '...'). */
export function registerDemo(op: string, answer: Answer): void { samples.set(op, answer); }

export const DEMO_NO_CHANGE = 'This is demo data, so nothing was changed. Connect your own node to do this for real.';

export function answerDemo(op: BridgeOp): BridgeResult {
  const s = samples.get(op.op);
  return s ? { ok: true, output: s(op) } : { ok: false, output: '', error: DEMO_NO_CHANGE };
}
