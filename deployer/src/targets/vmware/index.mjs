// Placeholder. Replace this whole file with the real vmware target (see deployer/README.md).
import { L } from '../../core/text.mjs';
import { StepError } from '../../core/errors.mjs';

export const id = 'vmware';
export const title = L('VMware virtual machine', 'VMware 虛擬機');
export const summary = L('Run the appliance in VMware Workstation on this computer.', '喺呢部電腦嘅 VMware Workstation 執行裝置映像。');
const notBuilt = () => { throw new StepError(L('This target is not built yet.', '呢個目標仲未做好。')); };
export async function detect() { return { available: false, why: L('Not built yet.', '仲未做好。'), facts: [] }; }
export function fields() { return []; }
export async function plan() { notBuilt(); }
export async function deploy() { notBuilt(); }
export const actions = {};
