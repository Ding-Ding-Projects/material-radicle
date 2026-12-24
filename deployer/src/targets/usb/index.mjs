// Placeholder. Replace this whole file with the real usb target (see deployer/README.md).
import { L } from '../../core/text.mjs';
import { StepError } from '../../core/errors.mjs';

export const id = 'usb';
export const title = L('USB drive', 'USB 手指');
export const summary = L('Write the appliance to a USB drive that boots another computer.', '將裝置映像寫入 USB 手指，用嚟啟動另一部電腦。');
const notBuilt = () => { throw new StepError(L('This target is not built yet.', '呢個目標仲未做好。')); };
export async function detect() { return { available: false, unbuilt: true, why: L('Not built yet.', '仲未做好。'), facts: [], badge: { text: L('Not built yet', '仲未做好'), icon: 'construction' } }; }
export function fields() { return []; }
export async function plan() { notBuilt(); }
export async function deploy() { notBuilt(); }
export const actions = {};
