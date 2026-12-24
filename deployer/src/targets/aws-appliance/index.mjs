// Placeholder. Replace this whole file with the real aws-appliance target (see deployer/README.md).
import { L } from '../../core/text.mjs';
import { StepError } from '../../core/errors.mjs';

export const id = 'aws-appliance';
export const title = L('AWS virtual machine', 'AWS 虛擬機');
export const summary = L('Run the appliance as a virtual machine on Amazon Web Services.', '喺 Amazon Web Services 以虛擬機執行裝置映像。');
const notBuilt = () => { throw new StepError(L('This target is not built yet.', '呢個目標仲未做好。')); };
export async function detect() { return { available: false, unbuilt: true, why: L('Not built yet.', '仲未做好。'), facts: [], badge: { text: L('Not built yet', '仲未做好'), icon: 'construction' } }; }
export function fields() { return []; }
export async function plan() { notBuilt(); }
export async function deploy() { notBuilt(); }
export const actions = {};
