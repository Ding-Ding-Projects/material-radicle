// Placeholder. Replace this whole file with the real raspberry-pi target (see deployer/README.md).
import { L } from '../../core/text.mjs';
import { StepError } from '../../core/errors.mjs';

export const id = 'raspberry-pi';
export const title = L('Raspberry Pi', 'Raspberry Pi');
export const summary = L('Put Material Radicle on a Raspberry Pi card.', '將 Material Radicle 放入 Raspberry Pi 記憶卡。');
const notBuilt = () => { throw new StepError(L('This target is not built yet.', '呢個目標仲未做好。')); };
export async function detect() { return { available: false, unbuilt: true, why: L('Not built yet.', '仲未做好。'), facts: [], badge: { text: L('Not built yet', '仲未做好'), icon: 'construction' } }; }
export function fields() { return []; }
export async function plan() { notBuilt(); }
export async function deploy() { notBuilt(); }
export const actions = {};
