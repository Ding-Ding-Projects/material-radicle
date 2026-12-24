// Placeholder. Replace this whole file with the real aws-container target (see deployer/README.md).
import { L } from '../../core/text.mjs';
import { StepError } from '../../core/errors.mjs';

export const id = 'aws-container';
export const title = L('AWS container', 'AWS 容器');
export const summary = L('Run the image on Amazon Web Services.', '喺 Amazon Web Services 執行映像。');
const notBuilt = () => { throw new StepError(L('This target is not built yet.', '呢個目標仲未做好。')); };
export async function detect() { return { available: false, unbuilt: true, why: L('Not built yet.', '仲未做好。'), facts: [], badge: { text: L('Not built yet', '仲未做好'), icon: 'construction' } }; }
export function fields() { return []; }
export async function plan() { notBuilt(); }
export async function deploy() { notBuilt(); }
export const actions = {};
