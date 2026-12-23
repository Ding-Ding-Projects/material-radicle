// Every target module, in the order the home page shows them. A new target adds one line here.
import * as dockerLocal from './docker-local/index.mjs';
import * as dockerSsh from './docker-ssh/index.mjs';
import * as vmware from './vmware/index.mjs';
import * as virtualbox from './virtualbox/index.mjs';
import * as usb from './usb/index.mjs';
import * as raspberryPi from './raspberry-pi/index.mjs';
import * as awsContainer from './aws-container/index.mjs';
import * as awsAppliance from './aws-appliance/index.mjs';

export const targets = [dockerLocal, dockerSsh, vmware, virtualbox, usb, raspberryPi, awsContainer, awsAppliance].map((m) => m.default ?? m);
