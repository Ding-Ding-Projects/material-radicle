// Which virtual machine program is used, and whether the drive has room.
import { mountVmOptions } from '../vm-options.mjs';

export default { top: true, mount: (element, api) => mountVmOptions(element, api, 'virtualbox') };
