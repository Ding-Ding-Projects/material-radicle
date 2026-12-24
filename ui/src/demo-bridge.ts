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

// --- Tools: sample answers, so the pages can be looked at with demo data ---
registerDemo('api-settings', () => JSON.stringify({ allowed: [], secrets: [] }));
registerDemo('ollama-downloads', () => JSON.stringify([{ name: 'demo-coder:7b', state: 'running', step: 'pulling', done: 1_900_000_000, total: 4_700_000_000, error: '' }]));
registerDemo('ollama-status', () => JSON.stringify({ running: true, installed: true, url: 'http://127.0.0.1:11434', version: 'sample', computer: { memory: 32 * 1024 ** 3, free: 19 * 1024 ** 3, threads: 16 }, models: [{ name: 'demo-writer:4b', size: 2_600_000_000, params: '4B' }, { name: 'demo-coder:7b', size: 4_700_000_000, params: '7B' }], loaded: [{ name: 'demo-writer:4b', size: 3_100_000_000 }] }));
