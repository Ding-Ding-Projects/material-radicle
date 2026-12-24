// The switches some boards carry to show an empty, busy or failed screen without waiting for one.
import { boardOnly, chip } from './lib.mjs';

/** list: [key, label]. Reads and writes `st` in the board's state. */
export const states = (list) => ({
  chips: boardOnly(list.map(([k, l]) => chip(l, `is_${k}`, `to_${k}`)).join('')),
  vals: `...Object.fromEntries(${JSON.stringify(list.map(([k]) => k))}.flatMap((k) => [['is_' + k, s.st === k], ['not_' + k, s.st !== k], ['to_' + k, set({ st: k })]])),`,
});
