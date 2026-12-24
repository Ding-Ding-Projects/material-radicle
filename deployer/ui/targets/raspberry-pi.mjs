import { drivePanel, findPanel, stopWarning } from './usb.mjs';

export default { mount: drivePanel, after: (element, api) => findPanel(element, api, true), stopWarning };
