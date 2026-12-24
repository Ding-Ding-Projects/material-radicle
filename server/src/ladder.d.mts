export interface Challenge {
  level: 'dish' | 'sums' | 'mole' | 'clock';
  reason?: 'budget' | 'lost';
  nonce?: string;
  expires?: number;
  skipsLeft: number;
  picture?: string;
  choices?: { id: string; en: string; yue: string }[];
  sums?: string[];
  moles?: { cell: number; from: number; to: number }[];
  duration?: number;
  need?: number;
}
export interface Graded { ok: boolean; cleared: boolean; level?: string; error?: string; skipsLeft?: number }
export function createLadder(options?: { now?: () => number; random?: () => number }): {
  start(key: string, options?: { school?: boolean }): Challenge;
  answer(key: string, nonce: string, value: unknown): Graded;
  newLockout(key: string): void;
};
export const MAX_SKIPS: number;
export const MOLE_ROUND: number;
